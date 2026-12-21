import {makeDemoSnapshot} from './demo-publication.mjs';
import {makeDb,sessionHash} from '../server/access.mjs';
import {validateWebp,MAX_WEBP} from './webp.mjs';
import {randomBytes,randomUUID} from 'node:crypto';
import {seedWorkspace,validateWorkspace,importedMedia,attachImportedPhotos,attachImportedDetailImages,copyWorkspace} from './test-workspace.mjs';
const origin='https://barloss94.github.io';
const email='info@nvo.academy';
const sourceCommit='8ff8017032bb87e7d355a8888376f8714855d0c8';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type,x-nvo-test-session','Vary':'Origin'};
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const readBytes=async(req,max)=>{
 const reader=req.body?.getReader();if(!reader)throw new Error('Empty request');
 let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Error('Too large');}chunks.push(value);}
 return new Uint8Array(await new Blob(chunks).arrayBuffer());
};
const read=async(req,max)=>{if(!req.headers.get('content-type')?.startsWith('application/json'))throw Error('Invalid request');return JSON.parse(new TextDecoder().decode(await readBytes(req,max)));};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// Only the server can start the fixed, read-only build workflow. Never reflect credentials or provider error bodies.
export async function dispatchDemo(env,fetcher=fetch){
 const token=env.NVO_GITHUB_PUBLISH_TOKEN;
 if(!token)return {dispatch:'not-configured'};
 try{
  const response=await fetcher('https://api.github.com/repos/Barloss94/NVO/actions/workflows/nvo-demo-publication.yml/dispatches',{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10','Content-Type':'application/json'},body:JSON.stringify({ref:'main'}),redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)return {dispatch:'failed'};
  return {dispatch:'started'};
 }catch{return {dispatch:'failed'};}
}
export function makeTestLogin({env,fetcher=fetch,database=null,clock=Date.now}){
 return async req=>{
  const operation=new URL(req.url).pathname.split('/').at(-1);
  // Public read exposes ONLY a detached, explicitly published demonstration snapshot.
  if(operation==='published'&&req.method==='GET'){
   if(env.NVO_CMS_ENABLED==='true'||env.NVO_CMS_TEST_DISABLED==='true')return reply(503,{error:'Proef gesloten.'});
   try{const db=database||makeDb({url:env.SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY,fetcher});const [live]=await db('nvo_cms_demo_live?select=release_id');if(!live)return reply(200,{id:null,snapshot:{version:1,mode:'demo',entries:[]}});const [row]=await db('nvo_cms_demo_releases?id=eq.'+live.release_id+'&select=id,snapshot');return row?reply(200,row):reply(503,{error:'Niet beschikbaar.'});}catch{return reply(503,{error:'Niet beschikbaar.'});}
  }
  if(req.headers.get('origin')!==origin)return reply(403,{error:'Niet toegestaan.'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST'||!['login','session-status','resume','save','logout','media','upload','remove-media','demo-releases','demo-publish','demo-restore','demo-reset','demo-retry'].includes(operation))return reply(404,{error:'Niet gevonden.'});
  if(env.NVO_CMS_ENABLED==='true'||env.NVO_CMS_TEST_DISABLED==='true')return reply(503,{error:'Testlogin gesloten.'});
  try{
   const db=database||makeDb({url:env.SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY,fetcher});
   const isTestUser=async(id)=>{const members=await db('nvo_cms_members?user_id=eq.'+encodeURIComponent(id)+'&select=user_id');return Array.isArray(members)&&members.length===0;};
   const workspace=async(id)=>(await db('nvo_cms_test_workspaces?user_id=eq.'+id+'&select=version,drafts'))?.[0];
   const media=async(id)=>{const source=importedMedia(await db('nvo_cms_import_staging?source_commit=eq.'+sourceCommit+'&kind=eq.media-reference&select=kind,payload')).map(f=>({...f,bucket:'nvo-cms-import-media'}));
    const uploads=await db('nvo_cms_test_media?user_id=eq.'+id+'&select=id,storage_path,bytes,name&order=created_at.desc&limit=100');
    return [...source,...uploads.filter(f=>uuid.test(f.id)&&f.storage_path==='test/'+id+'/'+f.id+'.webp').map(f=>({id:f.id,name:f.name,bytes:f.bytes,mime:'image/webp',bucket:'nvo-cms-test-media',storagePath:f.storage_path,path:'Oefenfoto'}))];};
   const publicMedia=({storagePath,bucket,...f})=>f;
   const deleteTestObject=async(path)=>fetcher(new URL('/storage/v1/object/nvo-cms-test-media',env.SUPABASE_URL),{method:'DELETE',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[path]}),signal:AbortSignal.timeout(15000)});
   if(operation==='login'){
    const data=await read(req,4096);
    if(typeof data.email!=='string'||data.email.trim().toLowerCase()!==email||typeof data.password!=='string'||data.password.length<1||data.password.length>256)return reply(401,{error:'E-mailadres of wachtwoord onjuist.'});
    const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-cms-test-login',p_limit:5,p_seconds:900})});
    if(allowed!==true)return reply(429,{error:'Te veel pogingen. Probeer het later opnieuw.'});
    const response=await fetcher(new URL('/auth/v1/token?grant_type=password',env.SUPABASE_URL),{method:'POST',headers:{apikey:env.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password:data.password}),signal:AbortSignal.timeout(15000)});
    if(!response.ok)return reply(401,{error:'E-mailadres of wachtwoord onjuist.'});
    const result=await response.json(),user=result.user;
    if(!user?.id||user.email?.toLowerCase()!==email||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(user.id))return reply(401,{error:'E-mailadres of wachtwoord onjuist.'});
    if(!await isTestUser(user.id))return reply(403,{error:'Testlogin gesloten.'});
    const files=await media(user.id);
    let w=await workspace(user.id);
    if(!w){
     const rows=await db('nvo_cms_import_staging?source_commit=eq.'+sourceCommit+'&kind=in.(news,vacancy,project,album,photo,company)&select=kind,key,payload,demo&order=kind,key');
     const drafts=[...attachImportedDetailImages(attachImportedPhotos(seedWorkspace(rows),rows.filter(x=>x.kind==='photo'),files),files),...copyWorkspace()];
     if(!drafts.length)throw Error('Missing test seed');
     await db('nvo_cms_test_workspaces?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates'},body:JSON.stringify({user_id:user.id,drafts})});
     w=await workspace(user.id);
    }
    if(!w)throw Error('Workspace unavailable');
    await db('nvo_cms_test_sessions?user_id=eq.'+user.id+'&expires_at=lt.'+encodeURIComponent(new Date(clock()).toISOString()),{method:'DELETE'});
    const token=randomBytes(32).toString('hex'),now=clock();
    await db('nvo_cms_test_sessions',{method:'POST',body:JSON.stringify({token_hash:sessionHash(token),user_id:user.id,last_seen:new Date(now).toISOString(),expires_at:new Date(now+8*60*60*1000).toISOString()})});
    // Auth tokens are discarded; this opaque token can access only the isolated test workspace.
    return reply(200,{ok:true,role:'demo-admin',testToken:token,...w,media:files.map(publicMedia)});
   }
   const token=req.headers.get('x-nvo-test-session')||'';
   if(!/^[a-f0-9]{64}$/.test(token))return reply(401,{error:'Log opnieuw in.'});
   const hash=sessionHash(token);
   const [session]=await db('nvo_cms_test_sessions?token_hash=eq.'+hash+'&select=user_id,expires_at,last_seen');
   const now=clock(), seen=Date.parse(session?.last_seen), expires=Date.parse(session?.expires_at);
   if(!session||!Number.isFinite(seen)||!Number.isFinite(expires)||seen>now||expires<=now||now-seen>=15*60*1000||!await isTestUser(session.user_id))return reply(401,{error:'Log opnieuw in.'});
   // The update is conditional so a concurrent logout or expired session cannot be revived.
   const [active]=await db('nvo_cms_test_sessions?token_hash=eq.'+hash+'&expires_at=gt.'+encodeURIComponent(new Date(now).toISOString())+'&last_seen=gt.'+encodeURIComponent(new Date(now-15*60*1000).toISOString())+'&select=user_id',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({last_seen:new Date(now).toISOString()})});
   if(!active)return reply(401,{error:'Log opnieuw in.'});
   if(operation==='session-status')return reply(200,{ok:true,role:'demo-admin',expiresAt:session.expires_at});
   if(operation==='resume'){
    const w=await workspace(session.user_id);if(!w)return reply(409,{error:'Testomgeving niet beschikbaar.'});
    return reply(200,{ok:true,role:'demo-admin',...w,media:(await media(session.user_id)).map(publicMedia)});
   }
   if(operation==='demo-releases'){
    const [live]=await db('nvo_cms_demo_live?select=release_id');const rows=await db('nvo_cms_demo_releases?user_id=eq.'+session.user_id+'&select=id,created_at,entry_count&order=created_at.desc&limit=20');return reply(200,{current:live?.release_id||null,releases:rows});
   }
   const publicationAction=['demo-publish','demo-reset','demo-restore','demo-retry'].includes(operation);
   if(publicationAction){
    const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-cms-demo-publish:'+session.user_id,p_limit:10,p_seconds:3600})});if(allowed!==true)return reply(429,{error:'Probeer later opnieuw.'});
   }
   if(operation==='demo-retry'){
    const [live]=await db('nvo_cms_demo_live?select=release_id');if(!live)return reply(409,{error:'Er is geen vrijgegeven proefversie.'});
    const [row]=await db('nvo_cms_demo_releases?id=eq.'+live.release_id+'&user_id=eq.'+session.user_id+'&select=id');
    if(!row)return reply(403,{error:'Niet toegestaan.'});
    return reply(200,{ok:true,id:row.id,...await dispatchDemo(env,fetcher)});
   }
   if(operation==='demo-publish'){
    const data=await read(req,4096);if(data.confirmPublic!==true)return reply(400,{error:'Bevestig openbare proefpublicatie.'});
    const w=await workspace(session.user_id);if(!w||data.version!==w.version)return reply(409,{error:'Vernieuw de oefeninhoud.'});
    const [live]=await db('nvo_cms_demo_live?select=release_id');const previous=live?(await db('nvo_cms_demo_releases?id=eq.'+live.release_id+'&user_id=eq.'+session.user_id+'&select=snapshot'))[0]?.snapshot?.entries:[];
    const snapshot=await makeDemoSnapshot({drafts:w.drafts,previous:previous||[],files:await media(session.user_id),env,fetcher});
    const id=randomUUID();await db('nvo_cms_demo_releases',{method:'POST',body:JSON.stringify({id,user_id:session.user_id,snapshot,entry_count:snapshot.entries.length})});
    const ok=await db('rpc/nvo_cms_demo_activate',{method:'POST',body:JSON.stringify({p_user:session.user_id,p_release:id,p_version:w.version})});if(ok!==true)return reply(409,{error:'De oefeninhoud is gewijzigd; probeer opnieuw.'});return reply(200,{ok:true,id,...await dispatchDemo(env,fetcher)});
   }
   if(operation==='demo-reset'){
    const d=await read(req,4096);if(d.confirmPublic!==true)return reply(400,{error:'Bevestig terugzetten.'});
    const id=randomUUID();await db('nvo_cms_demo_releases',{method:'POST',body:JSON.stringify({id,user_id:session.user_id,snapshot:{version:1,mode:'demo',entries:[]},entry_count:0})});const ok=await db('rpc/nvo_cms_demo_activate',{method:'POST',body:JSON.stringify({p_user:session.user_id,p_release:id})});return ok===true?reply(200,{ok:true,id,...await dispatchDemo(env,fetcher)}):reply(409,{error:'Terugzetten mislukt.'});
   }
   if(operation==='demo-restore'){
    const d=await read(req,4096);if(!uuid.test(d.id||'')||d.confirmPublic!==true)return reply(400,{error:'Bevestig welke openbare proefversie u wilt herstellen.'});
    const ok=await db('rpc/nvo_cms_demo_activate',{method:'POST',body:JSON.stringify({p_user:session.user_id,p_release:d.id})});return ok===true?reply(200,{ok:true,id:d.id,...await dispatchDemo(env,fetcher)}):reply(409,{error:'Terugzetten mislukt.'});
   }
   if(operation==='upload'){
    if(req.headers.get('content-type')!=='image/webp')return reply(415,{error:'Kies een geldige foto.'});
    const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-cms-test-upload:'+session.user_id,p_limit:20,p_seconds:3600})});
    if(allowed!==true)return reply(429,{error:'Te veel uploads. Probeer het later opnieuw.'});
    const uploads=(await media(session.user_id)).filter(f=>f.bucket==='nvo-cms-test-media');
    if(uploads.length>=25)return reply(409,{error:'Maximaal 25 oefenfoto’s.'});
    const bytes=await readBytes(req,MAX_WEBP);validateWebp(bytes);
    const id=randomUUID(),storagePath='test/'+session.user_id+'/'+id+'.webp',url=new URL('/storage/v1/object/nvo-cms-test-media/'+storagePath,env.SUPABASE_URL);
    const headers={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY};
    const stored=await fetcher(url,{method:'POST',headers:{...headers,'Content-Type':'image/webp','x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(15000)});
    if(!stored.ok)return reply(502,{error:'Foto opslaan mislukt.'});
    const name='Nieuwe oefenfoto '+(uploads.length+1);
    try{await db('nvo_cms_test_media',{method:'POST',body:JSON.stringify({id,user_id:session.user_id,storage_path:storagePath,bytes:bytes.length,name})});}
    catch(e){await deleteTestObject(storagePath).catch(()=>{});throw e;}
    return reply(201,{id,name,bytes:bytes.length,mime:'image/webp',path:'Oefenfoto'});
   }
   if(operation==='remove-media'){
    const data=await read(req,4096);const f=(await media(session.user_id)).find(x=>x.id===data.id&&x.bucket==='nvo-cms-test-media');
    if(!f)return reply(404,{error:'Alleen eigen oefenfoto’s kunnen worden verwijderd.'});
    const w=await workspace(session.user_id);
    const used=await db('nvo_cms_demo_releases?user_id=eq.'+session.user_id+'&snapshot=cs.'+encodeURIComponent(JSON.stringify({entries:[{asset:{id:f.id}}]}))+'&select=id&limit=1');
    if(!w||w.drafts.some(d=>d.payload.asset===f.id)||used.length)return reply(409,{error:'Maak de foto eerst los van alle opgeslagen concepten.'});
    const response=await deleteTestObject(f.storagePath);if(!response.ok)return reply(502,{error:'Verwijderen mislukt.'});
    await db('nvo_cms_test_media?id=eq.'+f.id+'&user_id=eq.'+session.user_id,{method:'DELETE'});
    return reply(200,{ok:true});
   }
   if(operation==='media'){
    const data=await read(req,4096);const f=(await media(session.user_id)).find(x=>x.id===data.id);
    if(!f)return reply(404,{error:'Bestand niet gevonden.'});
    const url=new URL('/storage/v1/object/authenticated/'+f.bucket+'/'+f.storagePath.split('/').map(encodeURIComponent).join('/'),env.SUPABASE_URL);
    const response=await fetcher(url,{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(15000)});
    if(!response.ok||!response.body)return reply(404,{error:'Bestand niet beschikbaar.'});
    return new Response(response.body,{headers:{...cors,'Content-Type':f.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   }
   if(operation==='logout'){await db('nvo_cms_test_sessions?token_hash=eq.'+hash,{method:'DELETE'});return reply(200,{ok:true});}
   const data=await read(req,524288),w=await workspace(session.user_id);
   if(!w||!Number.isInteger(data.version)||data.version!==w.version)return reply(409,{error:'De testinhoud is inmiddels gewijzigd. Log opnieuw in.'});
   const drafts=validateWorkspace(data.drafts,w.drafts);
   const assetIds=new Set((await media(session.user_id)).map(f=>f.id));if(drafts.some(d=>d.payload.asset&&!assetIds.has(d.payload.asset)))return reply(400,{error:'Een geselecteerde foto bestaat niet meer.'});
   const [updated]=await db('nvo_cms_test_workspaces?user_id=eq.'+session.user_id+'&version=eq.'+w.version+'&select=version,drafts',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({version:w.version+1,drafts,updated_at:new Date(clock()).toISOString()})});
   if(!updated)return reply(409,{error:'De testinhoud is inmiddels gewijzigd. Log opnieuw in.'});
   return reply(200,updated);
  }catch{return reply(400,{error:'De aanvraag is niet uitgevoerd. Probeer het later opnieuw.'});}
 };
}
