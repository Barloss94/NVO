// Build a deterministic, code-only Edge Function upload payload. No network,
// environment configuration, secret handling or deployment is performed here.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {basename,dirname,join,relative,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const allowedDirs=['portal/edge','src/lib/portal'].map(p=>resolve(root,p));
const entry='index.ts';
const digest=s=>createHash('sha256').update(s).digest('hex');
export async function packagePortalEdge({maintenance=false}={}){
 const files=new Map();
 async function visit(path){
  const name=basename(path);
  if(!allowedDirs.includes(dirname(path))||!/^[-\w]+\.(?:mjs|ts)$/.test(name)||name.endsWith('.test.mjs'))throw Error('Unexpected Edge dependency: '+relative(root,path));
  if(files.has(name)){if(files.get(name).path!==path)throw Error('Duplicate basename: '+name);return;}
  const source=await readFile(path,'utf8'),record={name,path,content:source};files.set(name,record);
  // The audited source uses static relative imports, except the pinned npm
  // runtime import in index.ts. Flatten to the same layout as deployed v12.
  for(const match of source.matchAll(/\bfrom\s+(['"])(\.[^'"\n]+)\1/g)){
   const dependency=resolve(dirname(path),match[2]);await visit(dependency);
   record.content=record.content.replace(match[0],`from ${match[1]}./${basename(dependency)}${match[1]}`);
  }
  if(/\bfrom\s+['"](?!\.\/)[^'"]+['"]/.test(record.content))throw Error('Unexpected external import in '+name);
  for(const match of source.matchAll(/\bimport\s*\(\s*(['"])([^'"\n]+)\1/g))if(name!==entry||match[2]!=='npm:web-push@4.0.0')throw Error('Unexpected dynamic import in '+name);
 }
 await visit(resolve(root,'portal/edge',entry));
 if(maintenance){
  const record=files.get(entry),literal='demoReleaseEnvironment(Deno.env.toObject(),false)';
  if(record.content.split(literal).length!==2)throw Error('Maintenance switch absent or ambiguous');
  record.content=record.content.replace(literal,'demoReleaseEnvironment(Deno.env.toObject(),true)');
 }
 const payload={entrypoint_path:entry,files:[...files.values()].map(({name,content})=>({name,content})).sort((a,b)=>a.name.localeCompare(b.name,'en'))};
 const manifest={entrypoint:entry,maintenance,files:payload.files.map(f=>({name:f.name,sha256:digest(f.content),bytes:Buffer.byteLength(f.content)})),payloadSha256:digest(JSON.stringify(payload))};
 return {payload,manifest};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const output=process.argv[2];if(!output)throw Error('Provide an output directory for the candidate (no deployment).');
 const option=process.argv[3];if(option&&option!=='--maintenance')throw Error('Unsupported option');
 const {payload,manifest}=await packagePortalEdge({maintenance:option==='--maintenance'});await mkdir(output,{recursive:true});
 await writeFile(join(output,'portal-edge-payload.json'),JSON.stringify(payload,null,2)+'\n');
 await writeFile(join(output,'portal-edge-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log('Prepared',payload.files.length,'Edge source files; SHA256',manifest.payloadSha256);
}
