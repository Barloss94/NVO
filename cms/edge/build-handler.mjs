import {makeDb} from '../server/access.mjs';
import {boundedBytes,makeReleaseMedia,releaseAssets} from './release-media.mjs';
import {artifactBytes,makeArtifactStore,isHash,validParts} from './release-artifact.mjs';
import {verifyGithub} from './github-oidc.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function makeBuildHandler({env,verify=verifyGithub,database=null,fetcher=fetch}){
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 return async req=>{
  const path=new URL(req.url).pathname.split('/nvo-cms-build/').at(-1);
  try{
   if(req.method!=='POST'&&req.method!=='GET')return reply(405,{error:'Not allowed'});
   const claims=await verify(req.headers.get('x-nvo-oidc'),{probe:path==='probe',repositoryId:env.NVO_GITHUB_REPOSITORY_ID});
   if(path==='probe'&&req.method==='GET')return reply(200,{ok:true,ref:claims.ref,buildEnabled:env.NVO_CMS_BUILD_ENABLED==='true',activationEnabled:env.NVO_CMS_ACTIVATE_ENABLED==='true'&&env.NVO_CMS_MEDIA_PUBLISH_ENABLED==='true'});
   if(env.NVO_CMS_BUILD_ENABLED!=='true')return reply(503,{error:'Build disabled'});
   const db=database||makeDb({url:env.SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY,fetcher});
   const patch=(path,body)=>db(path,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});
   const runner=typeof claims.run_id==='string'&&/^[0-9]{1,30}$/.test(claims.run_id)?claims.run_id:null;
   const activationEnabled=env.NVO_CMS_ACTIVATE_ENABLED==='true'&&env.NVO_CMS_MEDIA_PUBLISH_ENABLED==='true';
   const artifact=makeArtifactStore({env,fetcher});
   // The runner never receives a database key or drafts.
   if(path==='claim-activation'&&req.method==='POST'){
    if(!runner||!activationEnabled)return reply(403,{error:'Activation disabled'});
    const [q]=await db('nvo_cms_releases?state=eq.activation_queued&order=created_at.asc&limit=1&select=id');
    if(!q)return reply(200,{job:null});
    const [job]=await patch('nvo_cms_releases?id=eq.'+q.id+'&state=eq.activation_queued',{state:'activating',runner_id:runner,runner_started_at:new Date().toISOString()});
    return reply(200,{job:job?{id:job.id,artifact_parts:job.artifact_parts,artifact_digest:job.artifact_digest}:null});
   }
   if(path==='claim'&&req.method==='POST'){
    if(!runner)return reply(403,{error:'Missing runner identity'});
    // Recover only interrupted private builds; unknown deployment outcomes must be reconciled, never guessed.
    await patch('nvo_cms_releases?state=eq.building&runner_started_at=lt.'+encodeURIComponent(new Date(Date.now()-60*60000).toISOString()),{state:'failed'});
    const [q]=await db('nvo_cms_releases?state=eq.queued&order=created_at.asc&limit=1&select=id');
    if(!q)return reply(200,{job:null});
    const [job]=await patch('nvo_cms_releases?id=eq.'+q.id+'&state=eq.queued',{state:'building',runner_id:runner,runner_started_at:new Date().toISOString()});
    return reply(200,{job:job?{id:job.id,manifest:job.manifest,created_at:job.created_at}:null});
   }
   const [action,id,assetId,width,...extra]=path.split('/');if(extra.length)return reply(404,{error:'Not found'});
   if(!uuid.test(id||''))return reply(404,{error:'Not found'});
   if(['restore','promote','confirm','abort-activation'].includes(action)){
    if(!runner||!activationEnabled)return reply(403,{error:'Activation disabled'});
    const [job]=await db('nvo_cms_releases?id=eq.'+id+'&state=eq.activating&runner_id=eq.'+runner+'&select=id,manifest,state,created_at,artifact_parts,artifact_digest,deployed_at');
    if(!job)return reply(404,{error:'Not found'});
    if(action==='restore'&&req.method==='GET'&&isHash(assetId)&&validParts(job.artifact_parts)&&job.artifact_parts.includes(assetId))return new Response(await artifact.get(assetId),{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store'}});
    if(action==='promote'&&req.method==='POST'){
     const d=await req.json();if(d.digest!==job.artifact_digest)return reply(409,{error:'Digest mismatch'});
     await makeReleaseMedia({env,db,fetcher}).promote(job);return reply(200,{ok:true});
    }
    if(action==='confirm'&&req.method==='POST'){
     const d=await req.json();if(d.digest!==job.artifact_digest)return reply(409,{error:'Digest mismatch'});
     const ok=await db('rpc/nvo_cms_record_deployment',{method:'POST',body:JSON.stringify({p_release:id,p_runner:runner})});return reply(ok===true?200:409,{ok:ok===true});
    }
    if(action==='abort-activation'&&req.method==='POST'){
     // Called only before the Pages deployment step has been attempted.
     const changed=await patch('nvo_cms_releases?id=eq.'+id+'&state=eq.activating&runner_id=eq.'+runner,{state:job.deployed_at?'deployed':'staged'});return reply(changed.length===1?200:409,{ok:changed.length===1});
    }
    return reply(404,{error:'Not found'});
   }
   const [job]=await db('nvo_cms_releases?id=eq.'+id+'&state=eq.building&select=id,manifest,state,created_at,runner_id');
   if(!job||!runner||job.runner_id!==runner)return reply(404,{error:'Not found'});
   if(action==='chunk'&&req.method==='POST'&&isHash(assetId)&&!width){
    if(req.headers.get('content-type')!=='application/octet-stream')return reply(415,{error:'Invalid chunk'});
    await artifact.put(assetId,await artifactBytes(req));return reply(201,{ok:true});
   }
   if(action==='asset'&&req.method==='GET'&&uuid.test(assetId||'')){
    const asset=releaseAssets(job).get(assetId);
    if(!asset)return reply(404,{error:'Not found'});
    const [current]=await db('nvo_cms_assets?id=eq.'+assetId+'&select=publication_cleared,alt_text,storage_path');
    if(!current?.publication_cleared||current.alt_text!==asset.alt||current.storage_path!=='assets/'+assetId+'/1920.webp')return reply(409,{error:'Image no longer cleared'});
    const r=await fetcher(new URL('/storage/v1/object/authenticated/nvo-cms-private/'+current.storage_path,env.SUPABASE_URL),{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(15000)});
    if(!r.ok)return reply(404,{error:'Not found'});
    return new Response(r.body,{headers:{'Content-Type':'image/webp','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   }
   if(action==='stage'&&req.method==='POST'&&uuid.test(assetId||'')&&/^(480|768|1200|1920)$/.test(width||'')){
    if(req.headers.get('content-type')!=='image/webp')return reply(415,{error:'Invalid image'});
    if(!releaseAssets(job).has(assetId))return reply(404,{error:'Not found'});
    await makeReleaseMedia({env,db,fetcher}).stage(job,assetId,Number(width),await boundedBytes(req));
    return reply(201,{ok:true});
   }
   if(action==='finish'&&req.method==='POST'){
    const d=await req.json();if(!['staged','failed'].includes(d.state)||d.state==='staged'&&!/^[a-f0-9]{64}$/.test(d.digest||''))return reply(400,{error:'Invalid status'});
    if(d.state==='staged'){if(!validParts(d.parts)||await db('rpc/nvo_cms_artifact_exists',{method:'POST',body:JSON.stringify({p_parts:d.parts})})!==true)return reply(409,{error:'Artifact incomplete'});await makeReleaseMedia({env,db,fetcher}).verify(job);}
    const changed=await patch('nvo_cms_releases?id=eq.'+id+'&state=eq.building',{state:d.state,artifact_digest:d.state==='staged'?d.digest:null,artifact_parts:d.state==='staged'?d.parts:null});return reply(changed.length===1?200:409,{ok:changed.length===1});
   }
   return reply(404,{error:'Not found'});
  }catch{return reply(403,{error:'Not authorized or unavailable'});}
 };
}
