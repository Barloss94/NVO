import {validateWebp,MAX_WEBP} from './webp.mjs';
import {RELEASE_WIDTHS,releaseMediaPath,MEDIA_BUCKET,validMediaId} from '../../src/lib/cms/public-media.mjs';
export const STAGE_BUCKET='nvo-cms-release-media';
const dateInAmsterdam=date=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(date));
export function releaseAssets(job){
 const day=dateInAmsterdam(job.created_at);
 const assets=new Map();
 for(const e of job.manifest.entries){
  if(e.kind==='news'&&e.payload.date>day)continue;
  if(!e.payload?.asset)continue;
  if(!['approved','released'].includes(e.status)||e.asset?.cleared!==true||e.asset.id!==e.payload.asset||!validMediaId(e.asset.id)||typeof e.asset.alt!=='string'||!e.asset.alt.trim())throw Error('Asset not approved');
  if(assets.has(e.asset.id)&&assets.get(e.asset.id).alt!==e.asset.alt)throw Error('Inconsistent asset');
  assets.set(e.asset.id,e.asset);
 }
 return assets;
}
export async function boundedBytes(response,max=MAX_WEBP){
 const advertised=Number(response.headers.get('content-length')||0);if(advertised>max||!response.body)throw Error('Invalid size');
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw Error('Too large');}chunks.push(value);}}finally{reader.releaseLock();}
 if(total<30)throw Error('Invalid size');
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}return bytes;
}
export function validateVariant(bytes,width){const info=validateWebp(bytes);if(!RELEASE_WIDTHS.includes(width)||info.width>width)throw Error('Invalid variant width');return info;}
export function makeReleaseMedia({env,db,fetcher=fetch}){
 const auth={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY};
 const url=(bucket,path,read=false)=>new URL('/storage/v1/object/'+(read?'authenticated/':'')+bucket+'/'+path,env.SUPABASE_URL);
 const get=async(bucket,path,width)=>{const r=await fetcher(url(bucket,path,true),{headers:auth,signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)throw Error('Derivative unavailable');const bytes=await boundedBytes(r);validateVariant(bytes,width);return bytes;};
 const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 const put=async(bucket,path,bytes,width)=>{
  validateVariant(bytes,width);
  const r=await fetcher(url(bucket,path),{method:'POST',headers:{...auth,'Content-Type':'image/webp','x-upsert':'false','Cache-Control':'max-age=60'},body:bytes,signal:AbortSignal.timeout(15000),redirect:'error'});
  if(r.ok)return;
  // Idempotent retry is safe only when the immutable existing bytes match exactly.
  if([400,409].includes(r.status)&&await hash(await get(bucket,path,width))===await hash(bytes))return;
  throw Error('Derivative storage refused');
 };
 const current=async(asset)=>{const [a]=await db('nvo_cms_assets?id=eq.'+asset.id+'&select=publication_cleared,alt_text,storage_path');if(!a?.publication_cleared||a.alt_text!==asset.alt||a.storage_path!=='assets/'+asset.id+'/1920.webp')throw Error('Image no longer cleared');};
 return {
  async stage(job,assetId,width,bytes){
   if(job.state!=='building')throw Error('Release not building');
   const asset=releaseAssets(job).get(assetId);if(!asset)throw Error('Not approved');
   await current(asset);
   await put(STAGE_BUCKET,releaseMediaPath(job.id,assetId,width),bytes,width);
  },
  async verify(job){
   if(job.state!=='building')throw Error('Release not building');
   for(const asset of releaseAssets(job).values()){
    await current(asset);
    for(const width of RELEASE_WIDTHS)await get(STAGE_BUCKET,releaseMediaPath(job.id,asset.id,width),width);
   }
  },
  // Deliberately not connected to a public endpoint: only the future deployment
  // worker may call this after obtaining the activation lock and final approval.
  async promote(job){
   if(env.NVO_CMS_MEDIA_PUBLISH_ENABLED!=='true'||job.state!=='activating')throw Error('Public media delivery disabled');
   const assets=releaseAssets(job);
   // All variants and approvals must be present before the first public write.
   for(const asset of assets.values()){await current(asset);for(const width of RELEASE_WIDTHS)await get(STAGE_BUCKET,releaseMediaPath(job.id,asset.id,width),width);}
   for(const asset of assets.values()){
    await current(asset);
    for(const width of RELEASE_WIDTHS){
     const path=releaseMediaPath(job.id,asset.id,width);
     await put(MEDIA_BUCKET,path,await get(STAGE_BUCKET,path,width),width);
    }
   }
  }
 };
}
