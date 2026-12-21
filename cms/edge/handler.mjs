import {createHash} from 'node:crypto';
import {makeDb} from '../server/access.mjs';
import {authService} from '../server/auth.mjs';
import {validEmail,validPassword} from '../server/invites.mjs';
import {sections,kinds,validate,slug} from '../../src/lib/cms/model.ts';
import {validateWebp,MAX_WEBP} from './webp.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const bearer=req=>{const t=req.headers.get('x-nvo-session');return /^[a-f0-9]{64}$/.test(t||'')?t:null;};
export async function readBytes(req,max){const n=Number(req.headers.get('content-length')||0);if(n>max)throw new Error('too large');const reader=req.body?.getReader();if(!reader)throw new Error('missing body');const blocks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new Error('too large');}blocks.push(value);}}finally{reader.releaseLock();}const all=new Uint8Array(total);let offset=0;for(const b of blocks){all.set(b,offset);offset+=b.length;}return all;}
async function read(req){if(!req.headers.get('content-type')?.startsWith('application/json'))throw new Error('bad content type');return JSON.parse(new TextDecoder().decode(await readBytes(req,300000)));}
const fresh=s=>s.method==='passkey'&&Date.now()-Date.parse(s.created_at)<300000;
const safePayload=(kind,input)=>{if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('invalid payload');const clean={};for(const f of sections[kind].fields){const v=input[f.key];if(v===undefined)continue;if(f.type==='checkbox'?typeof v!=='boolean':typeof v!=='string')throw new Error('invalid field');if(typeof v==='string'&&v.length>(f.type==='textarea'?25000:500))throw new Error('invalid length');clean[f.key]=v;}return clean;};

export function makeHandler({env,fetcher=fetch,database=null,authOverride=null}){
 const origin=env.CMS_ORIGIN||'https://beheer.nederlandseverkeersondersteuning.nl';
 const rpID=new URL(origin).hostname;
 // GitHub Pages is deliberately never allowed to authenticate real employees.
 if(!['https://nederlandseverkeersondersteuning.nl','https://www.nederlandseverkeersondersteuning.nl','https://beheer.nederlandseverkeersondersteuning.nl'].includes(origin))throw new Error('Invalid CMS origin');
 const enabled=env.NVO_CMS_ENABLED==='true';
 const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type, x-nvo-session, apikey','Vary':'Origin'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}});
 if(!enabled)return async req=>reply(503,{error:'Beheer is nog niet geactiveerd.'});
 const db=database||makeDb({url:env.SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY,fetcher});
 const post=(path,data)=>db(path,{method:'POST',body:JSON.stringify(data)});
 const authRequest=async(path,{method='POST',data,admin=false,accessToken}={})=>{
  const key=admin?env.SUPABASE_SERVICE_ROLE_KEY:env.SUPABASE_ANON_KEY;
  const r=await fetcher(new URL('/auth/v1/'+path,env.SUPABASE_URL),{method,headers:{apikey:key,...(admin||accessToken?{Authorization:'Bearer '+(accessToken||key)}:{}),'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error('Authentication failed');return await r.json();
 };
 const emailOtp={start:email=>authRequest('otp',{data:{email,create_user:false}}),verify:async(email,token)=>(await authRequest('verify',{data:{email,token,type:'email'}})).user?.id};
 const auth=authOverride||authService({db,origin,rpID,supabaseUrl:env.SUPABASE_URL,publishableKey:env.SUPABASE_ANON_KEY,emailOtp});
 const storage=(path,options={})=>fetcher(new URL('/storage/v1'+path,env.SUPABASE_URL),{...options,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,...options.headers},signal:AbortSignal.timeout(15000)});
 const limited=async(key,limit,seconds=60)=>!(await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:createHash('sha256').update(key).digest('hex'),p_limit:limit,p_seconds:seconds})}));
 const invite=async(s,email,role)=>{
  if(!fresh(s)||s.member.role!=='admin'||!validEmail(email)||!['editor','reviewer'].includes(role))throw new Error('Invalid invitation');
  email=email.toLowerCase();const user=await authRequest('invite?redirect_to='+encodeURIComponent(origin+'/beheer/'),{admin:true,data:{email}});
  if(!uuid.test(user.id||''))throw new Error('Invalid Auth user');
  await post('nvo_cms_members',{user_id:user.id,role,active:false,display_email:email,enroll_until:new Date(Date.now()+48*3600000).toISOString()});
  await post('nvo_cms_audit',{actor:s.user_id,action:'invite_sent',target:user.id});return {ok:true};
 };
 return async req=>{
  if(req.headers.get('origin')!==origin)return reply(403,{error:'Niet toegestaan'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(!['GET','POST'].includes(req.method))return reply(405,{error:'Niet toegestaan'});
  const path='/api/cms/'+new URL(req.url).pathname.split('/nvo-cms/').at(-1);
  try{
   if(await limited('edge:global',500))return reply(429,{error:'Probeer het later opnieuw.'});
   if(path==='/api/cms/invite/accept'&&req.method==='POST'){
    const d=await read(req);if(!validPassword(d.password)||typeof d.token!=='string'||d.token.length>4096)throw new Error('Invalid invite');
    const user=await authRequest('user',{method:'GET',accessToken:d.token});
    if(!uuid.test(user.id||'')||!user.email_confirmed_at)throw new Error('Invalid invite');
    const [m]=await db('nvo_cms_members?user_id=eq.'+user.id+'&active=eq.false&enroll_until=gt.'+encodeURIComponent(new Date().toISOString()));
    if(!m||m.display_email!==user.email)throw new Error('Invalid invite');
    await authRequest('user',{method:'PUT',accessToken:d.token,data:{password:d.password}});
    const rows=await db('nvo_cms_members?user_id=eq.'+user.id+'&active=eq.false&enroll_until=gt.'+encodeURIComponent(new Date().toISOString()),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({active:true})});
    if(rows.length!==1)throw new Error('Invite no longer available');await post('nvo_cms_audit',{actor:user.id,action:'invite_accepted'});return reply(200,{ok:true});
   }
   if(path.startsWith('/api/cms/auth/')){
    if(req.method!=='POST'||await limited('edge:auth',45))return reply(429,{error:'Probeer het later opnieuw.'});const d=await read(req);
    if(path==='/api/cms/auth/email/start'){if(await limited('account:'+String(d.email||'').trim().toLowerCase(),5,900))return reply(429,{error:'Probeer het later opnieuw.'});return reply(200,await auth.emailStart(d.email,d.password));}
    if(path==='/api/cms/auth/email/verify')return reply(200,{sessionToken:await auth.emailVerify(d.id,d.code)});
    if(path==='/api/cms/auth/passkey/start')return reply(200,await auth.passkeyStart());
    if(path==='/api/cms/auth/passkey/verify')return reply(200,{sessionToken:await auth.passkeyVerify(d.id,d.response)});
    return reply(404,{error:'Niet gevonden'});
   }
 const s=await auth.session(bearer(req));if(!s)return reply(401,{error:'Log opnieuw in.'});
 if(path==='/api/cms/me'&&req.method==='GET')return reply(200,{role:s.member.role,method:s.method,freshPasskey:fresh(s),activationEnabled:env.NVO_CMS_ACTIVATE_ENABLED==='true'&&env.NVO_CMS_MEDIA_PUBLISH_ENABLED==='true'});
 if(path==='/api/cms/members'&&req.method==='GET'){if(s.member.role!=='admin')return reply(403,{error:'Niet toegestaan'});return reply(200,await db('nvo_cms_members?select=user_id,display_email,role,active&order=created_at.desc&limit=100'));}
 if(path==='/api/cms/invite'&&req.method==='POST'){if(s.member.role!=='admin'||!fresh(s))return reply(403,{error:'Log opnieuw in met een passkey.'});const d=await read(req);return reply(200,await invite(s,d.email,d.role));}
 if(path==='/api/cms/member/disable'&&req.method==='POST'){if(s.member.role!=='admin'||!fresh(s))return reply(403,{error:'Log opnieuw in met een passkey.'});const d=await read(req);if(!/^[a-f0-9-]{36}$/i.test(d.id||''))return reply(400,{error:'Ongeldig account.'});await post('rpc/nvo_cms_disable_member',{p_actor:s.user_id,p_session:s.token_hash,p_target:d.id});return reply(200,{ok:true});}
 if(path==='/api/cms/logout'&&req.method==='POST'){await auth.logout(bearer(req));return reply(200,{ok:true});}
 if(path==='/api/cms/passkey/register/start'&&req.method==='POST')return reply(200,await auth.registrationStart(s));
 if(path==='/api/cms/passkey/register/verify'&&req.method==='POST'){const d=await read(req);return reply(200,await auth.registrationVerify(s,d.id,d.response));}
 if(path==='/api/cms/media/upload'&&req.method==='POST'){
  if(await limited('upload:'+s.user_id,20))return reply(429,{error:'Probeer het later opnieuw.'});
  const input=await readBytes(req,MAX_WEBP);validateWebp(input);
  const id=crypto.randomUUID(),path='assets/'+id+'/1920.webp';
  const r=await storage('/object/nvo-cms-private/'+path,{method:'POST',headers:{'Content-Type':'image/webp','x-upsert':'false'},body:input});
  if(!r.ok)throw new Error('Upload failed');
  try{await post('nvo_cms_assets',{id,storage_path:path,mime_type:'image/webp',bytes:input.length,created_by:s.user_id});}catch(e){await storage('/object/nvo-cms-private',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:[path]})}).catch(()=>{});throw e;}
  return reply(200,{id});
 }
 if(path.startsWith('/api/cms/media/image/')&&req.method==='GET'){
  const id=path.split('/').at(-1);if(!uuid.test(id))return reply(404,{error:'Niet gevonden'});
  const [a]=await db('nvo_cms_assets?id=eq.'+id+'&select=storage_path');if(!a||a.storage_path!=='assets/'+id+'/1920.webp')return reply(404,{error:'Niet gevonden'});
  const r=await storage('/object/authenticated/nvo-cms-private/'+a.storage_path);if(!r.ok)return reply(404,{error:'Niet gevonden'});
  return new Response(r.body,{headers:{...cors,'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }
 if(path==='/api/cms/media/describe'&&req.method==='POST'){const d=await read(req);if(!/^[a-f0-9-]{36}$/i.test(d.id||'')||typeof d.alt!=='string'||!d.alt.trim()||d.alt.length>500||typeof d.cleared!=='boolean')return reply(400,{error:'Vul de beschrijving in.'});if(!uuid.test(d.id))return reply(400,{error:'Ongeldige foto.'});
  if(await post('rpc/nvo_cms_set_media_clearance',{p_actor:s.user_id,p_asset:d.id,p_alt:d.alt.trim(),p_cleared:d.cleared})!==true)return reply(404,{error:'Foto niet gevonden'});
  if(!d.cleared){
   // Enumerate all releases referencing this asset, not just the current release.
   const filter=encodeURIComponent(JSON.stringify({entries:[{asset:{id:d.id}}]}));
   for(let offset=0;;offset+=100){const releases=await db('nvo_cms_releases?select=id&manifest=cs.'+filter+'&order=id&limit=100&offset='+offset);const prefixes=releases.flatMap(r=>[480,768,1200,1920].map(w=>'releases/'+r.id+'/'+d.id+'/'+w+'.webp'));
    if(prefixes.length){const res=await storage('/object/nvo-cms-public-media',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes})});if(!res.ok)return reply(502,{error:'Vrijgave ingetrokken, maar niet alle openbare bestanden konden worden verwijderd. Probeer opnieuw.'});}
    if(releases.length<100)break;
   }
  }return reply(200,{ok:true});}
 if(path==='/api/cms/media'&&req.method==='GET')return reply(200,await db('nvo_cms_assets?select=id,alt_text,publication_cleared,created_at&order=created_at.desc&limit=100'));
 if(path==='/api/cms/entries'&&req.method==='GET'){
  const allowed=s.member.role==='admin'?kinds:kinds.filter(k=>!['company','legal'].includes(k));
  const rows=[];for(let offset=0;offset<10000;offset+=100){const part=await db('nvo_cms_entries?kind=in.('+allowed.join(',')+')&select=id,kind,slug,nvo_cms_revisions(id,version,payload,status,created_at)&order=id&limit=100&offset='+offset);rows.push(...part);if(part.length<100)break;}return reply(200,rows);
 }
 if(path==='/api/cms/save'&&req.method==='POST'){
  const d=await read(req);if(!kinds.includes(d.kind)||!Number.isInteger(d.expected)||d.expected<0)return reply(400,{error:'Ongeldige invoer'});
  if(['company','legal'].includes(d.kind)&&(s.member.role!=='admin'||!fresh(s)))return reply(403,{error:'Bevestig opnieuw met een passkey.'});const payload=safePayload(d.kind,d.payload);const key=d.slug||(d.kind==='page'&&payload.block?String(payload.block):null)||(d.kind==='company'?'bedrijfsgegevens':['page','legal'].includes(d.kind)?slug(String(payload.page||'')):null)||slug(String(payload.title||payload.name||payload.page||''));if(d.kind==='page'&&payload.block&&(key!==payload.block||validate('page',{...payload,title:payload.title||'Tekst',body:payload.body||'Tekst'}).some(e=>e.includes('tekstonderdeel'))))return reply(400,{error:'Onbekend tekstonderdeel.'});if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)||key.length>100)return reply(400,{error:'Vul een geldige titel in.'});
  const result=await post('rpc/nvo_cms_save',{p_actor:s.user_id,p_kind:d.kind,p_slug:key,p_payload:payload,p_expected:d.expected});return reply(200,result);
 }
 if(path==='/api/cms/review'&&req.method==='POST'){
  const d=await read(req);if(!/^[0-9a-f-]{36}$/i.test(d.id||'')||!['submit','approve','reject'].includes(d.action))return reply(400,{error:'Ongeldige aanvraag'});
  const [r]=await db('nvo_cms_revisions?id=eq.'+encodeURIComponent(d.id)+'&select=payload,nvo_cms_entries(kind)');if(!r)return reply(404,{error:'Niet gevonden'});const kind=r.nvo_cms_entries.kind;
  if(['company','legal'].includes(kind)&&(s.member.role!=='admin'||!fresh(s)))return reply(403,{error:'Bevestig opnieuw met een passkey.'});
  if(d.action!=='reject'){if(r.payload.asset){const [a]=await db('nvo_cms_assets?id=eq.'+encodeURIComponent(r.payload.asset)+'&select=id,publication_cleared,alt_text');if(!a?.publication_cleared||!a.alt_text.trim())return reply(400,{error:'Geef de gekozen foto eerst vrij.'});}const errors=validate(kind,r.payload);if(errors.length)return reply(400,{error:errors.join(' ')});}
  return reply(200,await post('rpc/nvo_cms_review',{p_actor:s.user_id,p_revision:d.id,p_action:d.action}));
 }
 if(path==='/api/cms/releases'&&req.method==='GET'){if(s.member.role!=='admin')return reply(403,{error:'Niet toegestaan'});const rows=await db('nvo_cms_releases?select=id,state,created_at,deployed_at&order=created_at.desc&limit=20');const [live]=await db('nvo_cms_live_release?select=release_id');return reply(200,rows.map(r=>({...r,current:r.id===live?.release_id}))); }
 if(path==='/api/cms/activate'&&req.method==='POST'){
  if(env.NVO_CMS_ACTIVATE_ENABLED!=='true'||env.NVO_CMS_MEDIA_PUBLISH_ENABLED!=='true'||s.member.role!=='admin'||!fresh(s))return reply(403,{error:'Livepublicatie vereist een recente passkey en technische vrijgave.'});
  const d=await read(req);if(!uuid.test(d.id||''))return reply(400,{error:'Ongeldige release.'});
  const [r]=await db('nvo_cms_releases?id=eq.'+d.id+'&select=artifact_parts');if(!r?.artifact_parts?.length)return reply(409,{error:'Deze versie is niet veilig opgeslagen.'});
  return reply(200,{id:await post('rpc/nvo_cms_request_activation',{p_actor:s.user_id,p_session:s.token_hash,p_release:d.id})});
 }
 if(path==='/api/cms/release'&&req.method==='POST'){if(s.member.role!=='admin'||!fresh(s))return reply(403,{error:'Log opnieuw in met een passkey.'});return reply(200,{id:await post('rpc/nvo_cms_queue_release',{p_actor:s.user_id,p_session:s.token_hash})});}

 return reply(404,{error:'Niet gevonden'});

  }catch{return reply(400,{error:'De aanvraag is niet uitgevoerd. Controleer de invoer of probeer later opnieuw.'});}
 };
}
