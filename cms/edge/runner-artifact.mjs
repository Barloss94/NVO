import {spawn} from 'node:child_process';
import {open,mkdir,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {CHUNK_SIZE,MAX_PARTS,validParts} from './release-artifact.mjs';
import {digestTree} from '../server/release.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function tar(args){await new Promise((ok,fail)=>{const p=spawn('tar',args,{stdio:'ignore'});p.on('error',fail);p.on('exit',c=>c===0?ok():fail(Error('Archive operation failed')));});}
async function safeTree(dir){for(const e of await readdir(dir,{withFileTypes:true})){if(e.isDirectory())await safeTree(join(dir,e.name));else if(!e.isFile())throw Error('Non-regular release file');}}
export async function archiveTree(dir,archive,put){
 await safeTree(dir);await tar(['--sort=name','--mtime=@0','--owner=0','--group=0','--numeric-owner','-czf',archive,'-C',dir,'.']);
 const f=await open(archive,'r');const parts=[];try{for(let pos=0;;){const b=Buffer.alloc(CHUNK_SIZE);const {bytesRead}=await f.read(b,0,b.length,pos);if(!bytesRead)break;if(parts.length>=MAX_PARTS)throw Error('Release archive exceeds 256 MiB');const data=b.subarray(0,bytesRead);const key=hash(data);await put(key,data);parts.push(key);pos+=bytesRead;}}finally{await f.close();await rm(archive,{force:true});}
 if(!validParts(parts))throw Error('Empty release archive');return parts;
}
export async function restoreTree({parts,digest,archive,dir,get}){
 if(!validParts(parts)||!/^[a-f0-9]{64}$/.test(digest||''))throw Error('Invalid release manifest');
 const f=await open(archive,'wx',0o600);try{for(const key of parts){const bytes=Buffer.from(await get(key));if(bytes.length<1||bytes.length>CHUNK_SIZE||hash(bytes)!==key)throw Error('Corrupt release chunk');await f.writeFile(bytes);}}finally{await f.close();}
 await mkdir(dir,{recursive:false});try{await tar(['--extract','--gzip','--file',archive,'--directory',dir,'--no-same-owner','--no-same-permissions']);await safeTree(dir);if(await digestTree(dir)!==digest)throw Error('Release digest mismatch');}catch(e){await rm(dir,{recursive:true,force:true});throw e;}finally{await rm(archive,{force:true});}
}
