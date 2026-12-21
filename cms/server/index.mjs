import {createServer} from 'node:http';
import {isIP} from 'node:net';
import {randomUUID,createHash} from 'node:crypto';
import {optimizeImage} from './media.mjs';
import nodemailer from 'nodemailer';
import {makeDb} from './access.mjs';
import {invitationService} from './invites.mjs';
import {authService} from './auth.mjs';
import {sections,kinds,validate,slug} from '../../src/lib/cms/model.ts';
const env=process.env;
if(env.NVO_CMS_ENABLED!=='true')throw new Error('CMS disabled until deployment and authentication acceptance.');
for(const key of ['CMS_ORIGIN','CMS_RP_ID','CMS_OTP_SECRET','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_PUBLISHABLE_KEY','SMTP_HOST','SMTP_USER','SMTP_PASSWORD','SMTP_FROM'])if(!env[key])throw new Error('Missing '+key);
const db=makeDb({url:env.SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY});
const transporter=nodemailer.createTransport({host:env.SMTP_HOST,port:Number(env.SMTP_PORT||587),secure:env.SMTP_PORT==='465',requireTLS:env.SMTP_PORT!=='465',auth:{user:env.SMTP_USER,pass:env.SMTP_PASSWORD}});
const auth=authService({db,origin:env.CMS_ORIGIN,rpID:env.CMS_RP_ID,otpSecret:env.CMS_OTP_SECRET,supabaseUrl:env.SUPABASE_URL,publishableKey:env.SUPABASE_PUBLISHABLE_KEY,mail:(to,code)=>transporter.sendMail({from:env.SMTP_FROM,to,subject:'NVO – verificatiecode',text:`Uw verificatiecode is ${code}. Deze verloopt na vijf minuten en kan eenmaal worden gebruikt. Deel de code niet.`})});
const authAdmin=async(method,path,body)=>{const r=await fetch(new URL('/auth/v1/admin/users'+path,env.SUPABASE_URL),{method,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error('Account operation failed');return r.json();};
const invites=invitationService({db,origin:env.CMS_ORIGIN,send:(to,link)=>transporter.sendMail({from:env.SMTP_FROM,to,subject:'NVO – uitnodiging websitebeheer',text:'Je bent uitgenodigd voor het NVO-websitebeheer. Open binnen 48 uur: '+link+' . Deel deze uitnodiging niet.'}),createUser:async(email,password)=>await authAdmin('POST','',{email,password,email_confirm:true}),removeUser:id=>authAdmin('DELETE','/'+id)});
const sessionCookie='__Host-nvo-cms';
const token=req=>req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(sessionCookie+'='))?.slice(sessionCookie.length+1);
function cookie(res,t){res.setHeader('Set-Cookie',`${sessionCookie}=${t}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${t?28800:0}`);}
function reply(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"});res.end(JSON.stringify(data));}
async function read(req){if(!String(req.headers['content-type']).startsWith('application/json'))throw new Error('bad content type');const chunks=[];let total=0;for await(const chunk of req){total+=chunk.length;if(total>300000)throw new Error('too large');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString());}
async function readImage(req){const length=Number(req.headers['content-length']||0);if(length>26214400)throw new Error('Bestand te groot');const chunks=[];let total=0;for await(const chunk of req){total+=chunk.length;if(total>26214400)throw new Error('Bestand te groot');chunks.push(chunk);}return Buffer.concat(chunks);}
const limited=async(key,limit,seconds=60)=>!(await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:createHash('sha256').update(key).digest('hex'),p_limit:limit,p_seconds:seconds})}));
setInterval(()=>{db('nvo_cms_invites?expires_at=lt.'+encodeURIComponent(new Date().toISOString()),{method:'DELETE'}).catch(()=>{});db('nvo_cms_rate_limits?window_start=lt.'+encodeURIComponent(new Date(Date.now()-86400000).toISOString()),{method:'DELETE'}).catch(()=>{});db('nvo_cms_challenges?expires_at=lt.'+encodeURIComponent(new Date().toISOString()),{method:'DELETE'}).catch(()=>{});},60000).unref();
const fresh=s=>s.method==='passkey'&&Date.now()-Date.parse(s.created_at)<300000;
const post=(path,data)=>db(path,{method:'POST',body:JSON.stringify(data)});
const safePayload=(kind,input)=>{if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('invalid payload');const clean={};for(const f of sections[kind].fields){const v=input[f.key];if(v===undefined)continue;if(f.type==='checkbox'?typeof v!=='boolean':typeof v!=='string')throw new Error('invalid field');if(typeof v==='string'&&v.length>(f.type==='textarea'?25000:500))throw new Error('invalid length');clean[f.key]=v;}return clean;};
const server=createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 const ip=isIP(String(req.headers['x-nvo-client-ip']||''))?req.headers['x-nvo-client-ip']:req.socket.remoteAddress;
 if(!path.startsWith('/api/cms/'))return reply(res,404,{error:'Niet gevonden'});
 if(req.method!=='GET'&&req.method!=='POST')return reply(res,405,{error:'Niet toegestaan'});
 if(req.method==='POST'&&req.headers.origin!==env.CMS_ORIGIN)return reply(res,403,{error:'Niet toegestaan'});
 if(await limited('global',500)||await limited('ip:'+ip,100))return reply(res,429,{error:'Probeer het later opnieuw.'});
 if(path==='/api/cms/invite/accept'&&req.method==='POST'){if(await limited('invite:'+ip,10,900))return reply(res,429,{error:'Probeer het later opnieuw.'});const d=await read(req);return reply(res,200,await invites.accept(d.token,d.password));}
 const publicAuth=path.startsWith('/api/cms/auth/')&&['email/start','email/verify','passkey/start','passkey/verify'].includes(path.slice(14));
 if(publicAuth){if(req.method!=='POST'||await limited('auth:'+ip,15))return reply(res,429,{error:'Probeer het later opnieuw.'});const data=await read(req);if(path.endsWith('/email/start')&&await limited('account:'+String(data.email||'').toLowerCase().trim(),5,900))return reply(res,429,{error:'Probeer het later opnieuw.'});let result;
  if(path.endsWith('/email/start'))result=await auth.emailStart(data.email,data.password);
  else if(path.endsWith('/email/verify')){const t=await auth.emailVerify(data.id,data.code);cookie(res,t);result={ok:true};}
  else if(path.endsWith('/passkey/start'))result=await auth.passkeyStart();
  else {const t=await auth.passkeyVerify(data.id,data.response);cookie(res,t);result={ok:true};}return reply(res,200,result);
 }
 const s=await auth.session(token(req));if(!s)return reply(res,401,{error:'Log opnieuw in.'});
 if(path==='/api/cms/me'&&req.method==='GET')return reply(res,200,{role:s.member.role,method:s.method,freshPasskey:fresh(s),activationEnabled:env.NVO_CMS_ACTIVATE_ENABLED==='true'});
 if(path==='/api/cms/members'&&req.method==='GET'){if(s.member.role!=='admin')return reply(res,403,{error:'Niet toegestaan'});return reply(res,200,await db('nvo_cms_members?select=user_id,display_email,role,active&order=created_at.desc&limit=100'));}
 if(path==='/api/cms/invite'&&req.method==='POST'){if(s.member.role!=='admin'||!fresh(s))return reply(res,403,{error:'Log opnieuw in met een passkey.'});const d=await read(req);return reply(res,200,await invites.invite(s,d.email,d.role));}
 if(path==='/api/cms/member/disable'&&req.method==='POST'){if(s.member.role!=='admin'||!fresh(s))return reply(res,403,{error:'Log opnieuw in met een passkey.'});const d=await read(req);if(!/^[a-f0-9-]{36}$/i.test(d.id||''))return reply(res,400,{error:'Ongeldig account.'});await post('rpc/nvo_cms_disable_member',{p_actor:s.user_id,p_session:s.token_hash,p_target:d.id});return reply(res,200,{ok:true});}
 if(path==='/api/cms/logout'&&req.method==='POST'){await auth.logout(token(req));cookie(res,'');return reply(res,200,{ok:true});}
 if(path==='/api/cms/passkey/register/start'&&req.method==='POST')return reply(res,200,await auth.registrationStart(s));
 if(path==='/api/cms/passkey/register/verify'&&req.method==='POST'){const d=await read(req);return reply(res,200,await auth.registrationVerify(s,d.id,d.response));}
 if(path==='/api/cms/media/upload'&&req.method==='POST'){
  if(await limited('upload:'+s.user_id,20))return reply(res,429,{error:'Probeer het later opnieuw.'});
  const input=await readImage(req);const variants=await optimizeImage(input);const id=randomUUID();const uploaded=[];const headers={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`};
  try{for(const v of variants){const path=`assets/${id}/${v.requestedWidth}.webp`;const r=await fetch(new URL('/storage/v1/object/nvo-cms-private/'+path,env.SUPABASE_URL),{method:'POST',headers:{...headers,'Content-Type':'image/webp','x-upsert':'false'},body:v.data});if(!r.ok)throw new Error('Upload mislukt');uploaded.push(path);}
  const largest=variants.at(-1);await post('nvo_cms_assets',{id,storage_path:uploaded.at(-1),mime_type:'image/webp',bytes:largest.data.length,created_by:s.user_id});return reply(res,200,{id});
  }catch(e){if(uploaded.length)await fetch(new URL('/storage/v1/object/nvo-cms-private',env.SUPABASE_URL),{method:'DELETE',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prefixes:uploaded})}).catch(()=>{});throw e;}
 }
 if(path.startsWith('/api/cms/media/image/')&&req.method==='GET'){
  const id=path.split('/').at(-1);if(!/^[a-f0-9-]{36}$/i.test(id))return reply(res,404,{error:'Niet gevonden'});
  const [a]=await db('nvo_cms_assets?id=eq.'+encodeURIComponent(id)+'&select=id');if(!a)return reply(res,404,{error:'Niet gevonden'});
  const r=await fetch(new URL('/storage/v1/object/authenticated/nvo-cms-private/assets/'+id+'/480.webp',env.SUPABASE_URL),{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(15000)});
  if(!r.ok)return reply(res,404,{error:'Niet gevonden'});res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});return res.end(Buffer.from(await r.arrayBuffer()));
 }
 if(path==='/api/cms/media/describe'&&req.method==='POST'){const d=await read(req);if(!/^[a-f0-9-]{36}$/i.test(d.id||'')||typeof d.alt!=='string'||!d.alt.trim()||d.alt.length>500||typeof d.cleared!=='boolean')return reply(res,400,{error:'Vul de beschrijving in.'});const rows=await db('nvo_cms_assets?id=eq.'+encodeURIComponent(d.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({alt_text:d.alt.trim(),publication_cleared:d.cleared})});if(rows.length!==1)return reply(res,404,{error:'Foto niet gevonden'});await post('nvo_cms_audit',{actor:s.user_id,action:'media_describe',target:d.id});return reply(res,200,{ok:true});}
 if(path==='/api/cms/media'&&req.method==='GET')return reply(res,200,await db('nvo_cms_assets?select=id,alt_text,publication_cleared,created_at&order=created_at.desc&limit=100'));
 if(path==='/api/cms/entries'&&req.method==='GET'){
  const allowed=s.member.role==='admin'?kinds:kinds.filter(k=>!['company','legal'].includes(k));
  const rows=await db('nvo_cms_entries?kind=in.('+allowed.join(',')+')&select=id,kind,slug,nvo_cms_revisions(id,version,payload,status,created_at)&order=created_at.desc&limit=100');return reply(res,200,rows);
 }
 if(path==='/api/cms/save'&&req.method==='POST'){
  const d=await read(req);if(!kinds.includes(d.kind)||!Number.isInteger(d.expected)||d.expected<0)return reply(res,400,{error:'Ongeldige invoer'});
  if(['company','legal'].includes(d.kind)&&(s.member.role!=='admin'||!fresh(s)))return reply(res,403,{error:'Bevestig opnieuw met een passkey.'});const payload=safePayload(d.kind,d.payload);const key=d.slug||(d.kind==='page'&&payload.block?String(payload.block):null)||(d.kind==='company'?'bedrijfsgegevens':['page','legal'].includes(d.kind)?slug(String(payload.page||'')):null)||slug(String(payload.title||payload.name||payload.page||''));if(d.kind==='page'&&payload.block&&(key!==payload.block||validate('page',{...payload,title:payload.title||'Tekst',body:payload.body||'Tekst'}).some(e=>e.includes('tekstonderdeel'))))return reply(res,400,{error:'Onbekend tekstonderdeel.'});if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)||key.length>100)return reply(res,400,{error:'Vul een geldige titel in.'});
  const result=await post('rpc/nvo_cms_save',{p_actor:s.user_id,p_kind:d.kind,p_slug:key,p_payload:payload,p_expected:d.expected});return reply(res,200,result);
 }
 if(path==='/api/cms/review'&&req.method==='POST'){
  const d=await read(req);if(!/^[0-9a-f-]{36}$/i.test(d.id||'')||!['submit','approve','reject'].includes(d.action))return reply(res,400,{error:'Ongeldige aanvraag'});
  const [r]=await db('nvo_cms_revisions?id=eq.'+encodeURIComponent(d.id)+'&select=payload,nvo_cms_entries(kind)');if(!r)return reply(res,404,{error:'Niet gevonden'});const kind=r.nvo_cms_entries.kind;
  if(['company','legal'].includes(kind)&&(s.member.role!=='admin'||!fresh(s)))return reply(res,403,{error:'Bevestig opnieuw met een passkey.'});
  if(d.action!=='reject'){if(r.payload.asset){const [a]=await db('nvo_cms_assets?id=eq.'+encodeURIComponent(r.payload.asset)+'&select=id,publication_cleared,alt_text');if(!a?.publication_cleared||!a.alt_text.trim())return reply(res,400,{error:'Geef de gekozen foto eerst vrij.'});}const errors=validate(kind,r.payload);if(errors.length)return reply(res,400,{error:errors.join(' ')});}
  return reply(res,200,await post('rpc/nvo_cms_review',{p_actor:s.user_id,p_revision:d.id,p_action:d.action}));
 }
 if(path==='/api/cms/releases'&&req.method==='GET'){if(s.member.role!=='admin')return reply(res,403,{error:'Niet toegestaan'});return reply(res,200,await db('nvo_cms_releases?select=id,state,created_at,deployed_at&order=created_at.desc&limit=20'));}
 if(path==='/api/cms/activate'&&req.method==='POST'){if(env.NVO_CMS_ACTIVATE_ENABLED!=='true')return reply(res,403,{error:'Livepublicatie wacht op technische acceptatie.'});if(s.member.role!=='admin'||!fresh(s))return reply(res,403,{error:'Log opnieuw in met een passkey.'});const d=await read(req);if(!/^[a-f0-9-]{36}$/i.test(d.id||''))return reply(res,400,{error:'Ongeldige release.'});return reply(res,200,{id:await post('rpc/nvo_cms_request_activation',{p_actor:s.user_id,p_session:s.token_hash,p_release:d.id})});}
 if(path==='/api/cms/release'&&req.method==='POST'){if(s.member.role!=='admin'||!fresh(s))return reply(res,403,{error:'Log opnieuw in met een passkey.'});return reply(res,200,{id:await post('rpc/nvo_cms_queue_release',{p_actor:s.user_id,p_session:s.token_hash})});}

 return reply(res,404,{error:'Niet gevonden'});
 }catch{if(!res.headersSent)reply(res,400,{error:'De aanvraag is niet uitgevoerd. Controleer de invoer of probeer later opnieuw.'});}
});
server.requestTimeout=30000;server.headersTimeout=10000;server.maxRequestsPerSocket=100;
server.listen(Number(env.CMS_PORT||8788),'127.0.0.1');
