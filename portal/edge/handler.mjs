import {onboardingEnvironment,onboardingEnabled,onboardingOperations,onboardingOperation,onboardingJob} from './demo-onboarding.mjs';
import {organizationEnabled,fetchOrganizationContext,organizationActions} from './demo-organization.mjs';
import {securityEnabled} from './demo-profile-details.mjs';
import {profileEnabled,profileOperations,profileOperation} from './demo-profile.mjs';
import {dashboardEnabled,dashboardOperation} from './demo-dashboard.mjs';
import {makeDemoPush} from './demo-push.mjs';
import {notificationsEnabled,NOTIFICATIONS_VERSION,normalizeNotifications,notifyPlanningTransition,notificationView,markNotificationsRead} from '../../src/lib/portal/notifications.mjs';
import {demoPlanningView} from './demo-planning-view.mjs';
import {bindDemoPlanningCommand} from './demo-planning-authority.mjs';
import {registeredDemoIdentity,demoIdentitiesEnabled} from './demo-identities.mjs';
import {issueDemoIdentity,verifyDemoIdentity,validSessionId} from './demo-identity-session.mjs';
import {initialPlanning,applyPlanning,normalizePlanning,instructionExport} from '../../src/lib/portal/planning.mjs';
import {initialWorkforce,normalizeWorkforce,workforceCommands,applyWorkforceCommand,enforceWorkforceTransition} from '../../src/lib/portal/workforce-workflow.mjs';
import {initialDeployment,normalizeDeployment,deploymentCommands,applyDeploymentCommand,enforceDeploymentTransition} from '../../src/lib/portal/deployment-functions.mjs';
import {initialOpenServices,normalizeOpenServices,openServiceCommands,applyOpenServiceCommand} from '../../src/lib/portal/open-services.mjs';
import {personnelCommands,initialPersonnelRequests,normalizePersonnelRequests,applyPersonnelCommand} from '../../src/lib/portal/personnel-requests.mjs';
import {hoursCommands,initialHours,applyHoursCommand,enforceHoursIntegrity} from '../../src/lib/portal/work-hours.mjs';
import {enforceWorkTimeTransition} from '../../src/lib/portal/work-time-rules.mjs';
import {uploadContext} from '../../src/lib/portal/model.mjs';
const origin='https://barloss94.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type,x-nvo-test-session,x-nvo-demo-identity','Vary':'Origin'};
const json=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const MAX_UPLOAD_BYTES=25*1024*1024;
const max=MAX_UPLOAD_BYTES, bucket='nvo-portal-demo-quarantine';
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
export async function boundedBytes(req,limit=max){
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)>limit))throw Error('Bestand te groot');
 const reader=req.body?.getReader();if(!reader)throw Error('Geen bestand');
 const parts=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('Bestand te groot');}parts.push(value);}
 if(!size)throw Error('Leeg bestand');
 if(declared!==null&&Number(declared)!==size)throw Error('Onvolledig bestand');
 const bytes=new Uint8Array(size);let offset=0;
 for(const part of parts){bytes.set(part,offset);offset+=part.length;}
 return bytes;
}
export function validFile(name,b){
 if(!b.length||b.length>max)return false;
 const ext=name.split('.').at(-1)?.toLowerCase();
 const txt=new TextDecoder().decode(b.slice(0,8));
 if(ext==='pdf')return txt.startsWith('%PDF-');
 if(ext==='png')return [137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
 if(['jpg','jpeg'].includes(ext))return b[0]===255&&b[1]===216&&b[2]===255;
 if(ext==='txt'){try{const decoder=new TextDecoder('utf-8',{fatal:true});for(let i=0;i<b.length;i+=65536){if(decoder.decode(b.subarray(i,i+65536),{stream:true}).includes('\0'))return false;}return !decoder.decode().includes('\0');}catch{return false;}}
 return false;
}
export async function scanBytes(env,bytes,digest,fetcher=fetch){
 if(!bytes.length||bytes.length>max)return 'error';
 if(env.NVO_PORTAL_SCAN_MODE!=='scanner')return 'waiting';
 try{
  const url=new URL(env.NVO_PORTAL_SCANNER_URL);
  if(url.protocol!=='https:'||url.username||url.password||typeof env.NVO_PORTAL_SCANNER_TOKEN!=='string'||env.NVO_PORTAL_SCANNER_TOKEN.length<32)return 'error';
  const r=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+env.NVO_PORTAL_SCANNER_TOKEN,'Content-Type':'application/octet-stream','X-NVO-SHA256':digest},body:bytes,redirect:'error',signal:AbortSignal.timeout(65000)});
  if(!r.ok)return 'error';const d=await r.json();
  return d.sha256===digest&&['clean','blocked'].includes(d.status)?d.status:'error';
 }catch{return 'error';}
}
// Avoid buffering a 25 MiB Storage response twice in an Edge isolate. The VPS
// verifies the actual streamed bytes against the original SHA-256 before scanning.
export async function scanStoredObject(env,object,expected,digest,fetcher=fetch){
 if(!object.ok||!object.body||!Number.isInteger(expected)||expected<1||expected>max||typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest)||env.NVO_PORTAL_SCAN_MODE!=='scanner')return 'error';
 const declared=object.headers.get('content-length'),encoding=object.headers.get('content-encoding');
 if((declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)!==expected))||(encoding&&encoding.toLowerCase()!=='identity')){await object.body.cancel().catch(()=>{});return 'error';}
 try{
  const url=new URL(env.NVO_PORTAL_SCANNER_URL);
  if(url.protocol!=='https:'||url.username||url.password||typeof env.NVO_PORTAL_SCANNER_TOKEN!=='string'||env.NVO_PORTAL_SCANNER_TOKEN.length<32)return 'error';
  let count=0,complete=false;
  const body=object.body.pipeThrough(new TransformStream({
   transform(chunk,controller){count+=chunk.byteLength;if(count>expected)throw Error('Storage size mismatch');controller.enqueue(chunk);},
   flush(){if(count!==expected)throw Error('Storage size mismatch');complete=true;}
  }));
  const r=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+env.NVO_PORTAL_SCANNER_TOKEN,'Content-Type':'application/octet-stream','Content-Length':String(expected),'X-NVO-SHA256':digest},body,duplex:'half',redirect:'error',signal:AbortSignal.timeout(65000)});
  if(!r.ok||!complete)return 'error';const d=await r.json();
  return d.sha256===digest&&['clean','blocked'].includes(d.status)?d.status:'error';
 }catch{return 'error';}
}
export function makeHandler(env,fetcher=fetch,push){
 const api=env.SUPABASE_URL,key=env.SUPABASE_SERVICE_ROLE_KEY;
 const auth={apikey:key,Authorization:'Bearer '+key};
 const db=async(path,options={})=>{
  const r=await fetcher(api+'/rest/v1/'+path,{...options,headers:{...auth,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!r.ok)throw Error('Database niet beschikbaar');return r.status===204?null:await r.json().catch(()=>null);
 };
 const pathFor=(user,id)=>user+'/'+id;
 const store=(path,options={})=>fetcher(api+'/storage/v1/object/'+(options.method==='GET'?'authenticated/':'')+bucket+'/'+path,{...options,headers:{...auth,...options.headers},redirect:'error',signal:AbortSignal.timeout(40000)});
 const pushService=makeDemoPush(env,db,push);
 return async req=>{
  const operationPath=new URL(req.url).pathname.split('/').at(-1);
  if(operationPath==='onboarding-scan-job'){
   const jobEnv=env.NVO_PORTAL_SCAN_MODE==='scanner'&&req.method==='POST'&&/^[a-f0-9]{64}$/.test(req.headers.get('x-nvo-onboarding-job')||'')?await onboardingEnvironment(env,db):env;
   const r=await onboardingJob({env:jobEnv,req,db,store,hash,scanStoredObject:(e,o,n,d)=>scanStoredObject(e,o,n,d,fetcher)});return json(r.status,r.body);
  }
  if(operationPath==='reminder-job'){
   if(req.method!=='POST'||!demoIdentitiesEnabled(env))return json(403,{error:'Niet toegestaan.'});
   try{const result=await pushService.job(req.headers.get('x-nvo-reminder-job'));return json(result.status,result);}catch{return json(503,{error:'Herinneringstaak niet beschikbaar.'});}
  }
  if(req.headers.get('origin')!==origin)return json(403,{error:'Niet toegestaan.'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST')return json(405,{error:'Niet toegestaan.'});
  if(env.NVO_CMS_ENABLED==='true'||env.NVO_CMS_TEST_DISABLED==='true'||env.NVO_PORTAL_DEMO_DISABLED==='true')return json(503,{error:'Proefportaal gesloten.'});
  try{
   const token=req.headers.get('x-nvo-test-session')||'';
   if(!/^[a-f0-9]{64}$/.test(token))return json(401,{error:'Log opnieuw in.'});
   const digest=await hash(new TextEncoder().encode(token));
   const now=new Date(),cutoff=new Date(+now-900000).toISOString();
   const query='nvo_cms_test_sessions?token_hash=eq.'+digest+'&expires_at=gt.'+encodeURIComponent(now.toISOString())+'&last_seen=gt.'+encodeURIComponent(cutoff)+'&select=user_id,last_seen';
   const [session]=await db(query);
   if(!session||Date.parse(session.last_seen)>+now)return json(401,{error:'Log opnieuw in.'});
   const user=session.user_id;
   const members=await db('nvo_cms_members?user_id=eq.'+user+'&select=user_id');
   if(members.length)return json(403,{error:'Geen toegang tot proefportaal.'});
   // A visible inbox poll is passive: it must neither renew the parent session nor take a write lock.
   if(!['notifications','profile','organization-view','identity-sessions','onboarding-list'].includes(operationPath)){
    const [active]=await db(query,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({last_seen:now.toISOString()})});
    if(!active)return json(401,{error:'Log opnieuw in.'});
   }
   const url=new URL(req.url),operation=url.pathname.split('/').at(-1);
   const scoped=demoIdentitiesEnabled(env);
   const secured=securityEnabled(env);
   const sessionPath='nvo_portal_demo_identity_sessions?user_id=eq.'+encodeURIComponent(user);
   const activeSessions=id=>sessionPath+'&identity_id=eq.'+encodeURIComponent(id)+'&revoked_at=is.null&expires_at=gt.'+encodeURIComponent(now.toISOString());
   const verify=async value=>{
    const i=await verifyDemoIdentity(env,digest,value,+now);
    if(!i)return null;
    if(!secured)return i.sessionId?null:i;
    if(!i.sessionId)return null;
    const rows=await db(activeSessions(i.id)+'&id=eq.'+i.sessionId+'&select=id');
    return rows?.length===1?i:null;
   };
   const identityEnabled=async id=>{if(!/^(admin|planner|coordinator-[12]|employee-[1-6])$/.test(id||''))return false;const rows=await db('nvo_portal_demo_identities?id=eq.'+id+'&enabled=eq.true&select=id,role,employee_id,enabled');return rows.length===1&&!!registeredDemoIdentity(env,rows[0]);};
   if(['demo-identities','demo-identity-switch','demo-identity-verify'].includes(operation)){
    if(!scoped)return json(404,{error:'Niet gevonden.'});
    if(operation==='demo-identities'){const rows=await db('nvo_portal_demo_identities?enabled=eq.true&select=id,role,employee_id,enabled');return json(200,{identities:rows.map(r=>registeredDemoIdentity(env,r)).filter(Boolean)});}
    let input;try{input=JSON.parse(new TextDecoder().decode(await boundedBytes(req,2048)));}catch{return json(400,{error:'Ongeldige aanvraag.'});}
    if(operation==='demo-identity-verify'){
     const identity=await verify(input?.token);
     return identity&&await identityEnabled(identity.id)?json(200,{identity:{id:identity.id,label:identity.label,role:identity.role,employeeId:identity.employeeId}}):json(403,{error:'Ongeldige identiteitssessie.'});
    }
    const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-demo-identity:'+user,p_limit:120,p_seconds:3600})});
    if(allowed!==true)return json(429,{error:'Te veel aanvragen.'});
    if(!await identityEnabled(input?.id))return json(403,{error:'Identiteit niet actief.'});
    if(secured&&input?.renewalToken!==undefined){
     const old=await verify(input.renewalToken);
     if(!old||old.id!==input.id)return json(403,{error:'Testsessie verlopen of ingetrokken. Selecteer de testidentiteit opnieuw.'});
     // Renew the same session instead of duplicating a browser session.
     const nextExpiry=new Date(+now+900000).toISOString();
     const rows=await db(activeSessions(old.id)+'&id=eq.'+old.sessionId,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({expires_at:nextExpiry})});
     if(rows?.length!==1)return json(403,{error:'Testsessie ingetrokken.'});
     return json(200,{token:await issueDemoIdentity(env,digest,old.id,+now,old.sessionId),expiresAt:+now+900000,revocable:true});
    }
    try{
     if(!secured)return json(200,{token:await issueDemoIdentity(env,digest,input.id,+now),expiresAt:+now+900000});
     const id=crypto.randomUUID(),signed=await issueDemoIdentity(env,digest,input.id,+now,id);
     // Keep only currently relevant short-lived metadata, never actual account tokens.
     await db(sessionPath+'&expires_at=lte.'+encodeURIComponent(now.toISOString()),{method:'DELETE',headers:{Prefer:'return=minimal'}});
     await db('nvo_portal_demo_identity_sessions',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id,user_id:user,identity_id:input.id,created_at:now.toISOString(),expires_at:new Date(+now+900000).toISOString()})});
     return json(200,{token:signed,expiresAt:+now+900000,revocable:true});
    }catch{return json(503,{error:'Identiteit niet beschikbaar.'});}
   }
   const identity=scoped?await verify(req.headers.get('x-nvo-demo-identity')):null;
   if(scoped&&(!identity||!await identityEnabled(identity.id)))return json(403,{error:'Selecteer een geldige testidentiteit.'});
   if(['identity-sessions','identity-session-revoke'].includes(operation)){
    if(!scoped||!secured)return json(404,{error:'Sessiebeheer niet beschikbaar.'});
    const scope=activeSessions(identity.id);
    if(operation==='identity-session-revoke'){
     let input;try{input=JSON.parse(new TextDecoder().decode(await boundedBytes(req,2048)));}catch{return json(400,{error:'Ongeldige aanvraag.'});}
     if(!input||Object.keys(input).join(',')!=='id'||!validSessionId(input.id)||input.id===identity.sessionId)return json(400,{error:'Selecteer een andere actieve testsessie.'});
     const changed=await db(scope+'&id=eq.'+input.id,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({revoked_at:now.toISOString()})});
     if(changed?.length!==1)return json(404,{error:'Testsessie niet beschikbaar.'});
    }
    const rows=await db(scope+'&select=id,created_at,expires_at&order=created_at.desc');
    return json(200,{sessions:rows.map(r=>({id:r.id,createdAt:r.created_at,expiresAt:r.expires_at,current:r.id===identity.sessionId}))});
   }
   if(onboardingOperations.includes(operation)){
    const onboardingEnv=identity?.role==='admin'?await onboardingEnvironment(env,db):env;
    const r=await onboardingOperation({env:onboardingEnv,identity,user,operation,req,db,store,boundedBytes,validFile,hash});return json(r.status,r.body);
   }
   if(profileOperations.includes(operation)){
    if(!scoped||!profileEnabled(env))return json(404,{error:'Profiel niet beschikbaar.'});
    let input;
    if(!['profile','organization-view'].includes(operation)){try{input=JSON.parse(new TextDecoder().decode(await boundedBytes(req,operation==='personal-photo-save'?48000:32000)));}catch{return json(400,{error:'Ongeldige aanvraag.'});}}
    const result=await profileOperation({db,env,user,identity,operation,input,now});return json(result.status,identity?.role==='admin'&&['organization-view','organization-change'].includes(operation)&&onboardingEnabled(await onboardingEnvironment(env,db))?{...result,onboardingEnabled:true}:result);
   }
   if(operation==='dashboard'||operation==='dashboard-save'){
    if(!scoped||!dashboardEnabled(env))return json(404,{error:'Dashboard niet beschikbaar.'});
    let input;
    if(operation==='dashboard-save'){try{input=JSON.parse(new TextDecoder().decode(await boundedBytes(req,4096)));}catch{return json(400,{error:'Ongeldige dashboardwijziging.'});}}
    const result=await dashboardOperation({db,env,user,identity,operation,input,now});
    return json(result.status,result);
   }
   if(['push-key','push-status','push-subscribe','push-unsubscribe','push-test'].includes(operation)){
    if(!scoped)return json(404,{error:'Niet gevonden.'});
    let input={};if(operation!=='push-key'){try{input=JSON.parse(new TextDecoder().decode(await boundedBytes(req,4096)));}catch{return json(400,{error:'Ongeldige aanvraag.'});}}
    const result=await pushService.operation(operation,user,identity,input,now);
    return json(result.status,result);
   }
   if(['planning','planning-change','planning-export','notifications','notifications-read'].includes(operation)){
    if(operation.startsWith('notifications')&&(!scoped||!notificationsEnabled(env)))return json(404,{error:'Meldingencentrum niet beschikbaar.'});
    const path='nvo_portal_demo_planning?user_id=eq.'+user;
    const [row]=await db(path+'&select=version,state');
    const seed=initialPlanning();
    if(scoped)seed.shifts[0].coordinator='m7';
    const version=row?.version??0,state=normalizePlanning(row?.state??seed);
    const workforceEnabled=scoped&&env.NVO_PORTAL_WORKFORCE_TEST==='true';
    // Never let an unscoped or disabled deployment bypass a previously active gate.
    if(state.workforce&&!workforceEnabled)return json(503,{error:'Deze proefplanning is tijdelijk niet beschikbaar.'});
    if(workforceEnabled){state.workforce??=initialWorkforce();if(notificationsEnabled(env))state.workforce.notificationsVersion=NOTIFICATIONS_VERSION;normalizeWorkforce(state,now);}
    const functionsEnabled=workforceEnabled&&env.NVO_PORTAL_FUNCTIONS_TEST==='true';
    if(state.deployment&&!functionsEnabled)return json(503,{error:'Deze proefplanning is tijdelijk niet beschikbaar.'});
    if(functionsEnabled){state.deployment??=initialDeployment();normalizeDeployment(state);}
    const openServicesEnabled=functionsEnabled&&env.NVO_PORTAL_OPEN_SERVICES_TEST==='true';
    if(state.openServices&&!openServicesEnabled)return json(503,{error:'Deze proefplanning is tijdelijk niet beschikbaar.'});
    if(openServicesEnabled){state.openServices??=initialOpenServices();normalizeOpenServices(state,now);}
    const personnelEnabled=openServicesEnabled&&env.NVO_PORTAL_PERSONNEL_REQUESTS_TEST==='true';
    if(state.personnelRequests&&!personnelEnabled)return json(503,{error:'Deze proefplanning is tijdelijk niet beschikbaar.'});
    if(personnelEnabled){state.personnelRequests??=initialPersonnelRequests();normalizePersonnelRequests(state,now);}
    const hoursEnabled=personnelEnabled&&env.NVO_PORTAL_HOURS_TEST==='true';
    if(state.hours&&!hoursEnabled)return json(503,{error:'Deze proefplanning is tijdelijk niet beschikbaar.'});
    if(hoursEnabled)state.hours??=initialHours();
    const workTimeEnabled=hoursEnabled&&env.NVO_PORTAL_WORK_TIME_TEST==='true';
    if(state.hours?.complianceVersion&&!workTimeEnabled)return json(503,{error:'Deze proefplanning is tijdelijk niet beschikbaar.'});
    if(workTimeEnabled)state.hours.complianceVersion=1;
    const noticeEnabled=workTimeEnabled&&notificationsEnabled(env);
    if(state.workforce?.notificationsVersion&&!noticeEnabled)return json(503,{error:'Deze proefplanning is tijdelijk niet beschikbaar.'});
    if(noticeEnabled){state.workforce.notificationsVersion=NOTIFICATIONS_VERSION;normalizeNotifications(state,now);}
    const visible=s=>scoped?demoPlanningView(s,identity,now):s;
    const planningResponse=async(s,v)=>{
     const view=visible(s),org=scoped&&organizationEnabled(env);
     let actions;if(org){const context=await fetchOrganizationContext(db,env,user,identity,s,view,now);view.staffDirectory=context.directory;actions=context.actions;}
     return json(200,{version:v,state:view,...(dashboardEnabled(env)?{dashboardEnabled:true}:{}),...(profileEnabled(env)?{profileEnabled:true}:{}),...(org?{organizationEnabled:true,organizationActions:actions}:{})});
    };
    if(operation==='planning')return await planningResponse(state,version);
    if(operation==='notifications'){
     const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-demo-notices:'+user,p_limit:20,p_seconds:60})});
     if(allowed!==true)return json(429,{error:'Meldingen tijdelijk niet bijgewerkt.'});
     let orgActions;if(organizationEnabled(env)){const [p]=await db('nvo_portal_demo_profile?user_id=eq.'+encodeURIComponent(user)+'&select=state');orgActions=organizationActions(p?.state??{},state,identity,now);}
     return json(200,{version,notices:notificationView(state,identity),...(orgActions?{organizationActions:orgActions}:{})});
    }
    let input;try{input=JSON.parse(new TextDecoder().decode(await boundedBytes(req,32000)));}catch{return json(400,{error:'Ongeldige wijziging.'});}
    if(operation==='planning-export'){
     try{return json(200,{version,document:instructionExport(visible(state),scoped?bindDemoPlanningCommand(identity,input,state):input)});}catch(e){return json(403,{error:e.message});}
    }
    if(!scoped&&['staffing-permission','staffing-proposal','staffing-review','shift-post','external-partner','external'].includes(input?.command?.kind))return json(403,{error:'Selecteer een geldige testidentiteit.'});
    if(input?.version!==version)return json(409,{error:'Planning is gewijzigd. Vernieuw de planning.'});
    const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-demo-planning:'+user,p_limit:120,p_seconds:3600})});
    if(allowed!==true)return json(429,{error:'Te veel wijzigingen; probeer later.'});
    let next;try{
     const readOnly=operation==='notifications-read';
     const command=readOnly?{kind:'notifications-read'}:scoped?bindDemoPlanningCommand(identity,input.command,state):input.command;
     if(readOnly){next=markNotificationsRead(state,identity,input.ids,now);}
     else if(hoursCommands.includes(command.kind)){
      if(!hoursEnabled)return json(403,{error:'Deze proefmodule is niet actief.'});
      next=applyHoursCommand(state,command,now);
     }else if(personnelCommands.includes(command.kind)){
      if(!personnelEnabled)return json(403,{error:'Deze proefmodule is niet actief.'});
      next=applyPersonnelCommand(state,command,now);
     }else if(openServiceCommands.includes(command.kind)){
      if(!openServicesEnabled)return json(403,{error:'Deze proefmodule is niet actief.'});
      next=applyOpenServiceCommand(state,command,now);
     }else if(deploymentCommands.includes(command.kind)){
      if(!functionsEnabled)return json(403,{error:'Deze proefmodule is niet actief.'});
      next=applyDeploymentCommand(state,command,now);
     }else if(workforceCommands.includes(command.kind)){
      if(!workforceEnabled)return json(403,{error:'Deze proefmodule is niet actief.'});
      next=applyWorkforceCommand(state,command,now);
     }else{
      if(personnelEnabled&&command.kind==='staffing-proposal')throw Error('Gebruik het personeelsverzoek voor deze dienst.');
      next=applyPlanning(state,command,now);
      if(workforceEnabled)enforceWorkforceTransition(state,next,command,now);
      if(functionsEnabled)enforceDeploymentTransition(state,next,command,now);
     }
     if(openServicesEnabled)normalizeOpenServices(next,now);
     if(personnelEnabled)normalizePersonnelRequests(next,now);
     if(hoursEnabled)enforceHoursIntegrity(state,next);
     if(workTimeEnabled)enforceWorkTimeTransition(state,next,command,now);
     if(noticeEnabled)notifyPlanningTransition(state,next,now,version+1);
     if(openServicesEnabled&&new TextEncoder().encode(JSON.stringify(next)).length>475000)throw Error('De oefenplanning is vol.');
    }catch(e){return json(400,{error:e.message});}
    const data={version:version+1,state:next,updated_at:now.toISOString()};
    if(row){
     const rows=await db(path+'&version=eq.'+version,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(data)});
     if(!rows.length)return json(409,{error:'Planning is gewijzigd. Vernieuw de planning.'});
    }else{
     try{await db('nvo_portal_demo_planning',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({...data,user_id:user})});}catch{return json(409,{error:'Planning kon niet worden opgeslagen. Vernieuw de planning.'});}
    }
    if(operation==='notifications-read'){
     const withoutInbox=value=>{const copy=structuredClone(value);if(copy?.workforce){delete copy.workforce.notices;delete copy.workforce.notificationsVersion;}return JSON.stringify(copy);};
     return json(200,{previousVersion:version,version:version+1,notices:notificationView(next,identity),planningChanged:withoutInbox(row?.state)!==withoutInbox(next)});
    }
    return await planningResponse(next,version+1);
   }
   if(scoped&&identity.role!=='admin')return json(403,{error:'Geen toegang tot proefuploads.'});
   const fields='id,created_at,route,plan,post,name,bytes,context,scan_status,reviewed';
   const queryUploads='nvo_portal_demo_uploads?user_id=eq.'+user;
   if(operation==='list')return json(200,{items:await db(queryUploads+'&select='+fields+'&order=created_at.desc&limit=100'),scanner:env.NVO_PORTAL_SCAN_MODE==='scanner'});
   if(operation!=='upload')return json(404,{error:'Niet gevonden.'});
   const route=url.searchParams.get('route'),plan=url.searchParams.get('plan'),post=url.searchParams.get('post')||'';
   const context=uploadContext(route,plan,post);
   const name=(url.searchParams.get('name')||'').trim();
   if(!name||name.length>120||/[\x00-\x1f\/\\]/.test(name))return json(400,{error:'Ongeldige bestandsnaam.'});
   if(req.headers.get('content-type')!=='application/octet-stream')return json(415,{error:'Ongeldig bestand.'});
   const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-demo-upload:'+user,p_limit:10,p_seconds:3600})});
   if(allowed!==true)return json(429,{error:'Te veel uploads; probeer later.'});
   const list=await db(queryUploads+'&select=id&limit=25');
   if(list.length>=25)return json(409,{error:'Maximaal 25 proefbestanden.'});
   const bytes=await boundedBytes(req);
   if(!validFile(name,bytes))return json(415,{error:'Kies een geldige PDF, PNG, JPG of TXT.'});
   const id=crypto.randomUUID(),fileHash=await hash(bytes),path=pathFor(user,id);
   const stored=await store(path,{method:'POST',headers:{'Content-Type':'application/octet-stream','x-upsert':'false'},body:bytes});
   if(!stored.ok)return json(502,{error:'Opslaan mislukt.'});
   try{
    await db('nvo_portal_demo_uploads',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id,user_id:user,route,plan,post,name,bytes:bytes.length,sha256:fileHash,context})});
   }catch(e){await store(path,{method:'DELETE'}).catch(()=>{});throw e;}
   const scan=await scanBytes(env,bytes,fileHash,fetcher);
   if(scan!=='waiting')await db(queryUploads+'&id=eq.'+id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({scan_status:scan})});
   return json(201,{id,scan_status:scan,releaseEligible:false});
  }catch{return json(400,{error:'De aanvraag is niet uitgevoerd. Controleer het bestand en probeer opnieuw.'});}
 };
}
