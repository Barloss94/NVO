// Content-addressed private chunks: repeated builds reuse identical chunks.
export const ARTIFACT_BUCKET='nvo-cms-release-artifacts';
export const CHUNK_SIZE=4*1024*1024;
export const MAX_PARTS=64;
export const isHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export const validParts=v=>Array.isArray(v)&&v.length>=1&&v.length<=MAX_PARTS&&v.every(isHash);
export async function hashBytes(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
export async function artifactBytes(response){
 const size=Number(response.headers.get('content-length')||0);if(size>CHUNK_SIZE||!response.body)throw Error('Invalid artifact size');
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>CHUNK_SIZE){await reader.cancel();throw Error('Artifact too large');}chunks.push(value);}}finally{reader.releaseLock();}
 if(!total)throw Error('Empty artifact');const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}return bytes;
}
export function makeArtifactStore({env,fetcher=fetch}){
 const headers={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY};
 const url=(hash,read=false)=>{if(!isHash(hash))throw Error('Invalid chunk');return new URL('/storage/v1/object/'+(read?'authenticated/':'')+ARTIFACT_BUCKET+'/sha256/'+hash,env.SUPABASE_URL);};
 const get=async hash=>{const r=await fetcher(url(hash,true),{headers,signal:AbortSignal.timeout(20000),redirect:'error'});if(!r.ok)throw Error('Artifact unavailable');const bytes=await artifactBytes(r);if(await hashBytes(bytes)!==hash)throw Error('Artifact checksum mismatch');return bytes;};
 return {get,async put(hash,bytes){if(!bytes.length||bytes.length>CHUNK_SIZE||await hashBytes(bytes)!==hash)throw Error('Artifact checksum mismatch');const r=await fetcher(url(hash),{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream','x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(20000),redirect:'error'});if(r.ok)return;if([400,409].includes(r.status)){await get(hash);return;}throw Error('Artifact upload failed');},async verify(parts){if(!validParts(parts))throw Error('Invalid artifact manifest');for(const hash of new Set(parts))await get(hash);}};
}
