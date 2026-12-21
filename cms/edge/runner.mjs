import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {publicSnapshot,runBuild,digestTree} from '../server/release.mjs';
import {optimizeImage} from '../server/media.mjs';
const endpoint='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms-build/';
const audience='nvo-cms-release-v1';
async function identity(){
 const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);url.searchParams.set('audience',audience);
 const r=await fetch(url,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});if(!r.ok)throw new Error('OIDC unavailable');return (await r.json()).value;
}
async function request(path,method='GET',body){const r=await fetch(endpoint+path,{method,headers:{'X-NVO-OIDC':await identity(),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error'});if(!r.ok)throw new Error('Release request failed: '+r.status);return r;}
const probe=await (await request('probe')).json();
if(!probe.ok)throw new Error('OIDC probe failed');
console.log('GitHub identity verified by NVO Edge Function.');
if(process.argv.includes('--probe')||!probe.buildEnabled){console.log('No real release processed.');process.exit(0);}
const {job}=await (await request('claim','POST')).json();
if(!job){console.log('No queued release.');process.exit(0);}
const dir=await mkdtemp(join(tmpdir(),'nvo-release-'));const artifact=join(dir,'site');
try{
 const snapshot=publicSnapshot(job.manifest,new Date(job.created_at),job.id),file=join(dir,'snapshot.json');await writeFile(file,JSON.stringify(snapshot),{mode:0o600});await runBuild(file,artifact);
 for(const id of new Set(snapshot.entries.filter(e=>e.asset).map(e=>e.asset.id))){
  const r=await request('asset/'+job.id+'/'+id);const data=Buffer.from(await r.arrayBuffer());
  const variants=await optimizeImage(data);
  for(const image of variants){
   const response=await fetch(endpoint+'stage/'+job.id+'/'+id+'/'+image.requestedWidth,{method:'POST',headers:{'X-NVO-OIDC':await identity(),'Content-Type':'image/webp'},body:image.data,redirect:'error'});
   if(!response.ok)throw Error('Private derivative staging failed');
  }
 }
 await rm(join(artifact,'beheer'),{recursive:true,force:true});await rm(join(artifact,'design-system'),{recursive:true,force:true});await rm(join(artifact,'design-system.html'),{force:true});
 const digest=await digestTree(artifact);
 await request('finish/'+job.id,'POST',{state:'staged',digest});
 // Never upload a staged build or private manifest as a public repository artifact.
 console.log('Release validation completed. Live website unchanged.');
}catch{await request('finish/'+job.id,'POST',{state:'failed'}).catch(()=>{});console.error('Release validation failed. Live website unchanged.');process.exitCode=1;}
finally{await rm(dir,{recursive:true,force:true});}
