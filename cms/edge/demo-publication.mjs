import {validate} from '../../src/lib/cms/model.ts';
import {siteMediaUrl,SITE_MEDIA_ORIGIN} from '../../src/lib/cms/site-media.mjs';
import {validateWebp,MAX_WEBP} from './webp.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const origin='https://vihbxfezjfzjlklwpdtl.supabase.co/storage/v1/object/public/nvo-demo-public-media/';
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
export const demoSlug=d=>d.kind==='company'?'bedrijfsgegevens':d.kind==='page'?String(d.payload.block):d.kind==='legal'?(d.payload.page==='Privacyverklaring'?'privacyverklaring':'algemene-voorwaarden'):d.id.replace(new RegExp('^'+d.kind+':'),'');
export async function makeDemoSnapshot({drafts,previous=[],files,env,fetcher=fetch}){
 const approved=drafts.filter(d=>d.status==='Goedgekeurd');if(!approved.length)throw Error('Geen goedgekeurde wijzigingen.');
 const merged=new Map(previous.map(e=>[e.kind+':'+e.slug,e]));const approvedKeys=new Set();
 const headers={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY};
 const cache=new Map();
 const publishPhoto=async id=>{
  if(cache.has(id))return cache.get(id);const f=files.find(f=>f.id===id);if(!f||!uuid.test(id)||!f.mime.startsWith('image/'))throw Error('Ongeldige foto.');
  if(f.bucket==='nvo-cms-import-media'){
   const src=siteMediaUrl(f.path.replace(/\.(png|jpe?g)$/i,'.webp'));if(!src||!src.startsWith(SITE_MEDIA_ORIGIN))throw Error('Voorbeeldfoto niet beschikbaar.');cache.set(id,src);return src;
  }
  if(f.bucket!=='nvo-cms-test-media'||!/^test\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/.test(f.storagePath))throw Error('Ongeldige foto.');
  const r=await fetcher(new URL('/storage/v1/object/authenticated/'+f.bucket+'/'+f.storagePath,env.SUPABASE_URL),{headers,signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok||Number(r.headers.get('content-length')||0)>MAX_WEBP)throw Error('Foto niet beschikbaar.');
  const bytes=new Uint8Array(await r.arrayBuffer());validateWebp(bytes);const sha=await digest(bytes),path='sha256/'+sha+'/'+id+'.webp';
  const stored=await fetcher(new URL('/storage/v1/object/nvo-demo-public-media/'+path,env.SUPABASE_URL),{method:'POST',headers:{...headers,'Content-Type':'image/webp','x-upsert':'false','Cache-Control':'max-age=60'},body:bytes,signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!stored.ok){if(![400,409].includes(stored.status))throw Error('Foto opslaan mislukt.');const old=await fetcher(new URL('/storage/v1/object/authenticated/nvo-demo-public-media/'+path,env.SUPABASE_URL),{headers,signal:AbortSignal.timeout(15000)});if(!old.ok||await digest(await old.arrayBuffer())!==sha)throw Error('Foto opslaan mislukt.');}
  const src=origin+path;cache.set(id,src);return src;
 };
 // Validate every pending record before releasing any media bytes.
 for(const d of approved){const key=demoSlug(d);if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)||key.length>100||validate(d.kind,d.payload).length)throw Error('Een goedgekeurd onderdeel is onvolledig.');const k=d.kind+':'+key;if(approvedKeys.has(k))throw Error('Dubbel onderdeel.');approvedKeys.add(k);if(d.payload.asset&&!files.some(f=>f.id===d.payload.asset&&f.mime.startsWith('image/')))throw Error('Foto ontbreekt.');}
 // An album selected by a new photo must have an approved or previously released parent.
 for(const d of approved.filter(d=>d.kind==='photo'))if(!merged.has('album:'+d.payload.album)&&!approvedKeys.has('album:'+d.payload.album))throw Error('Keur ook het bijbehorende album goed.');
 for(const d of approved){const key=demoSlug(d),p={...d.payload};if(d.kind==='project'&&p.precision==='Indicatief'){p.latitude=String(Number(p.latitude).toFixed(2));p.longitude=String(Number(p.longitude).toFixed(2));}
  const entry={kind:d.kind,slug:key,status:'approved',payload:p};if(p.asset){const f=files.find(f=>f.id===p.asset);entry.asset={id:p.asset,alt:String(p.alt||f.name||p.title).slice(0,500),cleared:true,demoSrc:await publishPhoto(p.asset)};}merged.set(d.kind+':'+key,entry);
 }
 return {version:1,mode:'demo',entries:[...merged.values()]};
}
