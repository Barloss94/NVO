import {mkdtemp,writeFile,rm,appendFile,readdir,rename} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {publicSnapshot,runBuild,digestTree} from '../server/release.mjs';
import {optimizeImage} from '../server/media.mjs';
import {archiveTree,restoreTree} from './runner-artifact.mjs';
const endpoint='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms-build/';
const audience='nvo-cms-release-v1';
async function identity(){
 const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);url.searchParams.set('audience',audience);
 const r=await fetch(url,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});if(!r.ok)throw new Error('OIDC unavailable');return (await r.json()).value;
}
async function request(path,method='GET',body,type='application/json'){const r=await fetch(endpoint+path,{method,headers:{'X-NVO-OIDC':await identity(),...(body?{'Content-Type':type}:{})},body:body?(type==='application/json'?JSON.stringify(body):body):undefined,redirect:'error',signal:AbortSignal.timeout(120000)});if(!r.ok)throw new Error('Release request failed: '+r.status);return r;}
const mode=process.argv[2];
if(['--confirm','--abort'].includes(mode)){
 const id=process.env.NVO_RELEASE_ID,digest=process.env.NVO_RELEASE_DIGEST;
 if(!/^[a-f0-9-]{36}$/.test(id||'')||!/^[a-f0-9]{64}$/.test(digest||''))throw Error('Missing release receipt');
 await request((mode==='--confirm'?'confirm/':'abort-activation/')+id,'POST',{digest});console.log('Release status recorded.');process.exit(0);
}
const probe=await (await request('probe')).json();
if(!probe.ok)throw new Error('OIDC probe failed');
console.log('GitHub identity verified by NVO Edge Function.');
if(mode==='--probe'||!probe.buildEnabled){console.log('No real release processed.');process.exit(0);}
if(probe.activationEnabled&&process.env.NVO_DESTINATION_VERIFIED==='true'){
 const {job}=await (await request('claim-activation','POST')).json();
 if(job){
  const dir=await mkdtemp(join(process.cwd(),'.nvo-restore-'));const artifact=join(dir,'site');
  try{
   await restoreTree({parts:job.artifact_parts,digest:job.artifact_digest,archive:join(dir,'site.tgz'),dir:artifact,get:async hash=>(await request('restore/'+job.id+'/'+hash)).arrayBuffer()});
   await request('promote/'+job.id,'POST',{digest:job.artifact_digest});
   const target=resolve('nvo-pages-release');await rm(target,{recursive:true,force:true});await rename(artifact,target);
   await appendFile(process.env.GITHUB_OUTPUT,`release_id=${job.id}\nrelease_digest=${job.artifact_digest}\n`);
   console.log('Approved release restored and verified for Pages deployment.');
  }catch{await request('abort-activation/'+job.id,'POST',{}).catch(()=>{});console.error('Release restoration failed before deployment.');process.exitCode=1;}
  finally{await rm(dir,{recursive:true,force:true});}
  process.exit(process.exitCode||0);
 }
}
const {job}=await (await request('claim','POST')).json();
if(!job){console.log('No queued release.');process.exit(0);}
const dir=await mkdtemp(join(process.cwd(),'.nvo-release-'));const artifact=join(dir,'site');
async function stripSources(path){for(const e of await readdir(path,{withFileTypes:true})){const p=join(path,e.name);if(e.isDirectory())await stripSources(p);else if(/\.(png|jpe?g)$/i.test(e.name))await rm(p);}}
try{
 const snapshot=publicSnapshot(job.manifest,new Date(job.created_at),job.id),file=join(dir,'snapshot.json');await writeFile(file,JSON.stringify(snapshot),{mode:0o600});await runBuild(file,artifact,{admin:true});
 for(const id of new Set(snapshot.entries.filter(e=>e.asset).map(e=>e.asset.id))){
  const r=await request('asset/'+job.id+'/'+id);const data=Buffer.from(await r.arrayBuffer());
  const variants=await optimizeImage(data);
  for(const image of variants)await request('stage/'+job.id+'/'+id+'/'+image.requestedWidth,'POST',image.data,'image/webp');
 }
 await rm(join(artifact,'design-system'),{recursive:true,force:true});await rm(join(artifact,'design-system.html'),{force:true});await stripSources(join(artifact,'images'));
 const digest=await digestTree(artifact);
 const parts=await archiveTree(artifact,join(dir,'site.tgz'),(hash,bytes)=>request('chunk/'+job.id+'/'+hash,'POST',bytes,'application/octet-stream'));
 await request('finish/'+job.id,'POST',{state:'staged',digest,parts});
 console.log('Release validated and stored privately. Live website unchanged.');
}catch{await request('finish/'+job.id,'POST',{state:'failed'}).catch(()=>{});console.error('Release validation failed. Live website unchanged.');process.exitCode=1;}
finally{await rm(dir,{recursive:true,force:true});}
