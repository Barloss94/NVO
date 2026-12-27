import {notificationsEnabled} from '../../src/lib/portal/notifications.mjs';
import {initialDeployment,functionLabels} from '../../src/lib/portal/deployment-functions.mjs';
import {contractOn} from '../../src/lib/portal/work-hours.mjs';
// Test-only personnel records, not an Auth identity or source for permissions.
export const birthdayFixtures=Object.freeze({m1:'01-15',m2:'02-04',m3:'03-18',m4:'05-09',m5:'07-21',m6:'09-13',m7:'11-07',m8:'12-27'});
export const detailsEnabled=env=>notificationsEnabled(env)&&env.NVO_PORTAL_DASHBOARD_TEST==='true'&&env.NVO_PORTAL_PROFILE_TEST==='true'&&env.NVO_PORTAL_PROFILE_DETAILS_TEST==='true';
export const securityEnabled=env=>detailsEnabled(env)&&env.NVO_PORTAL_PROFILE_SECURITY_TEST==='true';
export const validPhoto=p=>typeof p==='string'&&p.length===36864&&/^[A-Za-z0-9+/]+$/.test(p);
export const detailsOperations=['personal-photo-save','personal-save','personal-email-start','personal-email-confirm','personal-email-remove','personal-request','personal-withdraw','personal-review'];
const own=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.split(',').sort().join(',');
const clean=(s,max,required=false)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s)&&(!required||!!s.trim());
const result=(status,error)=>({status,error});
const admin=i=>i.id==='admin'&&i.role==='admin',staff=i=>!!i.employeeId;
const dayAt=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const defaultPersonal=i=>({firstName:i.role==='coordinator'?'Oefencoördinator':'Oefenmedewerker',lastName:String(Number(i.employeeId.slice(1))-(i.role==='coordinator'?6:0)).padStart(2,'0'),birthDate:'1990-'+birthdayFixtures[i.employeeId],address:{street:'',number:'',postalCode:'',city:'',country:''},preferredName:'',phone:'',email:'',emailTestVerifiedAt:null});
const person=(data,i)=>({...defaultPersonal(i),...(data?.personal?.[i.id]??{})});
export const birthdayFor=(data,i)=>staff(i)?person(data,i).birthDate.slice(5):null;
const fields=['name','birthDate','address'];
const equalValue=(a,b)=>a===b||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&JSON.stringify(Object.entries(a).sort())===JSON.stringify(Object.entries(b).sort());
const currentValue=(p,field)=>field==='name'?{firstName:p.firstName,lastName:p.lastName}:field==='birthDate'?p.birthDate:p.address;
function validatedChange(field,v,now){
 if(field==='name'&&own(v,'firstName,lastName')&&clean(v.firstName,80,true)&&clean(v.lastName,80,true))return {firstName:v.firstName.trim(),lastName:v.lastName.trim()};
 if(field==='birthDate'&&typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1900-01-01'&&v<=dayAt(now)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)return v;
 if(field==='address'&&own(v,'street,number,postalCode,city,country')&&Object.entries(v).every(([k,s])=>clean(s,k==='street'?100:60,true)))return Object.fromEntries(Object.entries(v).map(([k,s])=>[k,s.trim()]));
 return null;
}
const pubRequest=(r,roster)=>({id:r.id,employee:roster.find(i=>i.id===r.identity)?.label??r.identity,field:r.field,previous:r.previous,proposed:r.proposed,status:r.status,createdAt:r.createdAt,decidedAt:r.decidedAt??null,note:r.note??'',reason:r.reason??'',reviewedBy:r.reviewedBy?(roster.find(i=>i.id===r.reviewedBy)?.label??r.reviewedBy):null});
export function detailsView(data,planning,identity,roster,now,photoEnabled=false){
 const p=staff(identity)?person(data,identity):null,contract=p?contractOn(planning,identity.employeeId,dayAt(now)):null;
 const employment=p?{personnelNumber:'NVO-TEST-'+identity.employeeId.slice(1).padStart(2,'0'),employedSince:'2026-01-01',functions:(planning.deployment??initialDeployment()).profiles[identity.employeeId]?.functions.map(f=>functionLabels[f]??f)??[],contract:contract?{minutes:contract.minutes,unit:contract.unit}:null}:null;
 const pending=data?.emailChecks?.[identity.id];
 const {photoPixels,...personal}=p??{};
 return {own:p?{...personal,...(photoEnabled?{photoPixels:validPhoto(photoPixels)?photoPixels:null}:{}),employment,pendingEmail:pending&&Date.parse(pending.expiresAt)>+now?{email:pending.email,expiresAt:pending.expiresAt}:null}:null,requests:(data?.personalRequests??[]).filter(r=>r.identity===identity.id||admin(identity)).map(r=>pubRequest(r,roster)),canReview:admin(identity)};
}
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export async function detailsOperation({data,identity,operation,input,now,version,commit,view,db,user,roster,photoEnabled=false}){
 if(!staff(identity)&&!(admin(identity)&&operation==='personal-review'))return result(403,'Geen bevoegdheid.');
 if(!input||input.version!==version)return result(409,'Gegevens gewijzigd. Vernieuw eerst.');
 data.personal??={};data.personalRequests??=[];data.emailChecks??={};
 const at=now.toISOString(),p=staff(identity)?person(data,identity):null;
 const save=async(extra={})=>await commit()?{...view(),...extra}:result(409,'Gegevens gewijzigd. Vernieuw eerst.');
 const rate=async()=>await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-personal:'+user+':'+identity.id,p_limit:40,p_seconds:3600})})===true;
 if(operation==='personal-photo-save'){
  if(!photoEnabled)return result(404,'Profielfoto niet beschikbaar.');
  if(!own(input,'version,pixels')||input.pixels!==null&&!validPhoto(input.pixels))return result(400,'Ongeldige profielfoto.');
  if(!await rate())return result(429,'Te veel aanvragen.');
  data.personal[identity.id]={...p};
  if(input.pixels===null)delete data.personal[identity.id].photoPixels;else data.personal[identity.id].photoPixels=input.pixels;
  return save();
 }
 if(operation==='personal-save'){
  if(!own(input,'version,preferredName,phone')||!clean(input.preferredName,80)||!clean(input.phone,32))return result(400,'Ongeldige contactgegevens.');
  const phone=input.phone.replace(/[ ()-]/g,'');if(phone&&!/^\+?[0-9]{7,15}$/.test(phone))return result(400,'Ongeldig telefoonnummer.');
  data.personal[identity.id]={...p,preferredName:input.preferredName.trim(),phone};return save();
 }
 if(operation==='personal-email-start'){
  if(!own(input,'version,email')||!clean(input.email,150))return result(400,'Ongeldig e-mailadres.');
  // The .invalid suffix guarantees this exercise never addresses a real recipient.
  const email=input.email.trim().toLowerCase();
  if(!/^[a-z0-9][a-z0-9._+-]{0,80}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.invalid$/.test(email))return result(400,'Gebruik uitsluitend een fictief adres op .invalid.');
  if(!await rate())return result(429,'Te veel aanvragen.');
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0'),salt=crypto.randomUUID();
  data.emailChecks[identity.id]={email,salt,hash:await digest(salt+':'+code),expiresAt:new Date(+now+600000).toISOString(),attempts:0};
  return save({testCode:code}); // Explicit simulation, never used for login or real ownership.
 }
 if(operation==='personal-email-confirm'){
  if(!own(input,'version,code')||typeof input.code!=='string'||!/^\d{6}$/.test(input.code))return result(400,'Vul de zescijferige oefencode in.');
  const check=data.emailChecks[identity.id];
  if(!check||Date.parse(check.expiresAt)<=+now||check.attempts>=5)return result(400,'Geen actieve oefencode. Vraag een nieuwe aan.');
  if(!await rate())return result(429,'Te veel aanvragen.');
  if(await digest(check.salt+':'+input.code)!==check.hash){
   check.attempts++;if(check.attempts>=5)delete data.emailChecks[identity.id];
   if(!await commit())return result(409,'Gegevens gewijzigd. Vernieuw eerst.');
   return {...view(),verificationFailed:true};
  }
  data.personal[identity.id]={...p,email:check.email,emailTestVerifiedAt:at};delete data.emailChecks[identity.id];return save();
 }
 if(operation==='personal-email-remove'){
  if(!own(input,'version'))return result(400,'Ongeldige aanvraag.');
  data.personal[identity.id]={...p,email:'',emailTestVerifiedAt:null};delete data.emailChecks[identity.id];return save();
 }
 if(operation==='personal-request'){
  if(!own(input,'version,field,proposed,reason')||!fields.includes(input.field)||!clean(input.reason,500))return result(400,'Ongeldig wijzigingsverzoek.');
  const proposed=validatedChange(input.field,input.proposed,now),previous=currentValue(p,input.field);
  if(proposed===null||equalValue(previous,proposed))return result(400,'Kies geldige, gewijzigde gegevens.');
  if(data.personalRequests.some(r=>r.identity===identity.id&&r.field===input.field&&r.status==='pending'))return result(409,'Voor dit veld staat al een verzoek open.');
  if(data.personalRequests.length>=300)return result(409,'Het proefregister is vol.');
  data.personalRequests.push({id:crypto.randomUUID(),identity:identity.id,field:input.field,previous,proposed,reason:input.reason.trim(),status:'pending',createdAt:at});return save();
 }
 if(operation==='personal-withdraw'){
  if(!own(input,'version,id'))return result(400,'Ongeldig verzoek.');
  const r=data.personalRequests.find(r=>r.id===input.id&&r.identity===identity.id&&r.status==='pending');
  if(!r)return result(403,'Verzoek niet beschikbaar.');r.status='withdrawn';r.decidedAt=at;return save();
 }
 if(operation==='personal-review'){
  if(!admin(identity)||!own(input,'version,id,decision,note')||!['approved','rejected'].includes(input.decision)||!clean(input.note,500))return result(403,'Geen bevoegdheid of ongeldige beoordeling.');
  const r=data.personalRequests.find(r=>r.id===input.id&&r.status==='pending'),target=roster.find(i=>i.id===r?.identity&&staff(i));
  if(!r||!target)return result(403,'Verzoek niet beschikbaar.');
  if(input.decision==='approved'){
   const old=person(data,target),value=validatedChange(r.field,r.proposed,now);
   if(value===null||!equalValue(currentValue(old,r.field),r.previous))return result(409,'De oorspronkelijke gegevens zijn gewijzigd.');
   data.personal[target.id]={...old,...(r.field==='name'?value:{[r.field]:value})};
  }
  r.status=input.decision;r.decidedAt=at;r.reviewedBy=identity.id;r.note=input.note.trim();return save();
 }
 return result(404,'Niet gevonden.');
}

// Use the existing approved profile; never create a second source of identity.
export function staffName(data,i){
 const p=person(data,i);
 return [(p.preferredName||p.firstName),p.lastName].filter(Boolean).join(' ');
}
