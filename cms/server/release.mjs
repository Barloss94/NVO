import {mkdtemp,writeFile,mkdir,readFile,rm,rename,symlink,stat,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {parseSnapshot,amsterdamDate} from '../../src/lib/cms/publication.mjs';
import {validMediaId} from '../../src/lib/cms/public-media.mjs';
import {makeDb} from './access.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function publicSnapshot(manifest,now=new Date(),mediaRelease){
 const parsed=parseSnapshot(manifest);const today=amsterdamDate(now);
 const visible=parsed.filter(e=>e.kind!=='news'||e.payload.date<=today);
 if(mediaRelease!==undefined&&!validMediaId(mediaRelease))throw Error('Invalid media release');
 return {version:1,...(mediaRelease?{mediaRelease}:{}),entries:visible.map(e=>({kind:e.kind,slug:e.slug,status:'approved',payload:e.payload,...(e.asset?{asset:{...e.asset,cleared:true}}:{})}))};
}
export async function activate(root,id){
 if(!uuid.test(id))throw new Error('Invalid release ID');
 const target=join(root,'releases',id);
 if(!(await stat(join(target,'index.html'))).isFile())throw new Error('Release incomplete');
 const temp=join(root,'.current-'+randomUUID());
 await symlink(target,temp);try{await rename(temp,join(root,'current'));}finally{await rm(temp,{force:true});}
}
export async function runBuild(snapshot,dir,{admin=false}={}){
 // Child does not inherit database, SMTP, session or deployment secrets.
 const env={PATH:process.env.PATH,HOME:process.env.HOME,LANG:'C.UTF-8',NODE_ENV:'production',ASTRO_TELEMETRY_DISABLED:'1',NVO_CONTENT_SNAPSHOT:snapshot,NVO_PAGES_DEMO:'false',...(admin?{NVO_CMS_ADMIN_BUILD:'true',NVO_SITE_MEDIA_REMOTE:'true'}:{})};
 const execute=(args,e=env)=>new Promise((ok,fail)=>{const child=spawn('node',args,{cwd:root,env:e,stdio:'ignore'});const timer=setTimeout(()=>child.kill('SIGKILL'),240000);child.on('error',e=>{clearTimeout(timer);fail(e)});child.on('exit',code=>{clearTimeout(timer);code===0?ok():fail(new Error('Build failed'));});});
 if(admin)await execute(['scripts/optimize-media.mjs']);
 await execute(['node_modules/astro/bin/astro.mjs','build','--outDir',dir]);
 if(admin){const {NVO_CONTENT_SNAPSHOT,...safe}=env;await execute(['scripts/build-cms-previews.mjs'],{...safe,NVO_CMS_PREVIEW_OUTPUT:dir});await execute(['scripts/rewrite-site-media.mjs',dir],safe);}
}
export async function digestTree(dir){
 const h=createHash('sha256');async function walk(path,prefix=''){for(const name of (await readdir(path)).sort()){const child=join(path,name),rel=prefix+name;const info=await stat(child);if(info.isDirectory())await walk(child,rel+'/');else{h.update(rel+'\0');h.update(createHash('sha256').update(await readFile(child)).digest());}}}await walk(dir);return h.digest('hex');
}
async function main(){
 if(process.env.NVO_CMS_RELEASE_ENABLED!=='true')throw new Error('Release worker disabled');
 const output=process.env.CMS_RELEASE_ROOT;if(!output||!output.startsWith('/')||resolve(output)===resolve(root))throw new Error('Use separate absolute release directory');
 const db=makeDb({url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY});
 await mkdir(join(output,'releases'),{recursive:true,mode:0o750});const patch=(path,body)=>db(path,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});
 if(process.env.NVO_CMS_ACTIVATE_ENABLED==='true'){
  const [pending]=await db('nvo_cms_releases?state=eq.activation_queued&limit=1&select=id,manifest,artifact_digest');
  if(pending){
   const [job]=await patch('nvo_cms_releases?id=eq.'+pending.id+'&state=eq.activation_queued',{state:'activating'});if(!job)return;
   let activated=false;
   try{
    if(await digestTree(join(output,'releases',job.id))!==job.artifact_digest)throw new Error('Artifact digest mismatch');
    for(const entry of parseSnapshot(job.manifest)){if(!entry.asset)continue;const [asset]=await db('nvo_cms_assets?id=eq.'+entry.asset.id+'&select=publication_cleared,alt_text');if(!asset?.publication_cleared||asset.alt_text!==entry.asset.alt)throw new Error('Image clearance changed');}
    await activate(output,job.id);activated=true;
    await patch('nvo_cms_releases?id=eq.'+job.id+'&state=eq.activating',{state:'deployed',deployed_at:new Date().toISOString()});
   }catch{if(!activated)await patch('nvo_cms_releases?id=eq.'+job.id+'&state=eq.activating',{state:'failed'});process.exitCode=1;console.error(activated?'Activation needs status reconciliation.':'Activation refused. Public website unchanged.');}
   return;
  }
 }
 const [queued]=await db('nvo_cms_releases?state=eq.queued&order=created_at.asc&limit=1&select=id,manifest');
 if(!queued)return;
 const [job]=await patch('nvo_cms_releases?id=eq.'+queued.id+'&state=eq.queued',{state:'building'});if(!job)return;
 const dir=await mkdtemp(join(output,'.build-'));const artifact=join(dir,'site');
 try{
  const snapshot=publicSnapshot(job.manifest);const file=join(dir,'snapshot.json');await writeFile(file,JSON.stringify(snapshot),{mode:0o600});
  await runBuild(file,artifact);
  const assets=new Map(snapshot.entries.filter(e=>e.asset).map(e=>[e.asset.id,e.asset]));
  for(const [id] of assets){
   const [current]=await db('nvo_cms_assets?id=eq.'+id+'&select=publication_cleared,alt_text');
   if(!current?.publication_cleared||current.alt_text!==assets.get(id).alt)throw new Error('Image clearance changed');
   const dest=join(artifact,'cms-media',id);await mkdir(dest,{recursive:true});
   for(const width of [480,768,1200,1920]){const r=await fetch(new URL('/storage/v1/object/authenticated/nvo-cms-private/assets/'+id+'/'+width+'.webp',process.env.SUPABASE_URL),{headers:{apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+process.env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(15000)});if(!r.ok||!r.headers.get('content-type')?.startsWith('image/webp'))throw new Error('Asset fetch failed');const data=Buffer.from(await r.arrayBuffer());if(data.length>25*1024*1024||data.toString('ascii',8,12)!=='WEBP')throw new Error('Invalid image');await writeFile(join(dest,width+'.webp'),data);}
  }
  await rm(join(artifact,'beheer'),{recursive:true,force:true});await rm(join(artifact,'design-system'),{recursive:true,force:true});await rm(join(artifact,'design-system.html'),{force:true});
  await stat(join(artifact,'index.html'));const digest=await digestTree(artifact);
  await rename(artifact,join(output,'releases',job.id));
  // Deliberate activation gate: staged artefacts are never served before a separate deployment acceptance.
  await patch('nvo_cms_releases?id=eq.'+job.id+'&state=eq.building',{state:'staged',artifact_digest:digest});
 }catch{await patch('nvo_cms_releases?id=eq.'+job.id+'&state=eq.building',{state:'failed'});process.exitCode=1;console.error('NVO release build failed. Public website unchanged.');}
 finally{await rm(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
