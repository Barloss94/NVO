import {organizationEnabled,organizationOperations,organizationOperation} from './demo-organization.mjs';
import {detailsEnabled,securityEnabled,detailsOperations,detailsView,detailsOperation} from './demo-profile-details.mjs';
import {dashboardEnabled} from './demo-dashboard.mjs';
import {registeredDemoIdentity} from './demo-identities.mjs';
import {initialPlanning,attendanceFor,employees} from '../../src/lib/portal/planning.mjs';
import {shiftInterval} from '../../src/lib/portal/work-hours.mjs';
export const profileEnabled=env=>dashboardEnabled(env)&&env.NVO_PORTAL_PROFILE_TEST==='true';
export const profileOperations=['profile','profile-save','emergency-reveal','emergency-close',...detailsOperations,...organizationOperations];
const empty=()=>({profiles:{},audit:[],closures:[]});
const blank=()=>({name:'',phone:'',relation:'',planner:false,coordinator:false});
const admin=i=>i.id==='admin'&&i.role==='admin',planner=i=>i.id==='planner'&&i.role==='planner';
const staff=i=>!!i.employeeId;
const own=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.split(',').sort().join(',');
const clean=(s,max,required=false)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s)&&(!required||!!s.trim());
const result=(status,error)=>({status,error});
const nameOf=e=>employees.find(x=>x.id===e)?.name??'Onbekend';
const bounds=s=>{try{return shiftInterval(s);}catch{return [NaN,NaN];}};
function activeDuty(planning,s,actor,now){
 const [a,b]=bounds(s);
 return s.status==='published'&&s.coordinator===actor.employeeId&&a<=+now&&+now<b&&!attendanceFor(planning,s.id,actor.employeeId)?.checkOut;
}
function canClose(planning,s,actor,now){
 const [,end]=bounds(s);
 return s.status==='published'&&(Date.parse(attendanceFor(planning,s.id,actor.employeeId)?.checkOut??'')<=+now||end<=+now);
}
function validatedContact(c){
 if(!own(c,'name,phone,relation,planner,coordinator')||!clean(c.name,100)||!clean(c.phone,32)||!clean(c.relation,60)||typeof c.planner!=='boolean'||typeof c.coordinator!=='boolean')return null;
 const name=c.name.trim(),phone=c.phone.replace(/[ ()-]/g,''),relation=c.relation.trim();
 if(!name&&!phone&&!relation)return blank();
 if(!name||!/^\+?[0-9]{7,15}$/.test(phone)||/^(112|911)$/.test(phone))return null;
 return {name,phone,relation,planner:c.planner,coordinator:c.coordinator};
}
function allowedTargets(data,planning,actor,roster,now,planVersion){
 const eligible=roster.filter(i=>staff(i)&&i.id!==actor.id&&data.profiles[i.id]?.phone);
 if(admin(actor)||planner(actor))return eligible.filter(i=>admin(actor)||data.profiles[i.id].planner).map(i=>({identity:i.id,name:nameOf(i.employeeId),shift:null}));
 if(!staff(actor)||planVersion===null)return [];
 return planning.shifts.filter(s=>activeDuty(planning,s,actor,now)&&!data.closures.some(c=>c.shift===s.id&&c.actor===actor.id)).flatMap(s=>eligible.filter(i=>data.profiles[i.id].coordinator&&planning.assignments.some(a=>a.shift===s.id&&a.employee===i.employeeId)).map(i=>({identity:i.id,name:nameOf(i.employeeId),shift:s.id})));
}
function view(data,version,planning,actor,roster,now,planVersion){
 const targets=allowedTargets(data,planning,actor,roster,now,planVersion);
 const actorName=id=>roster.find(i=>i.id===id)?.label??id;
 const audit=data.audit.filter(a=>admin(actor)||a.actor===actor.id||a.target===actor.id).map(a=>({
  id:a.id,actor:actorName(a.actor),target:actorName(a.target),shift:a.shift,at:a.at,
  own:a.actor===actor.id,requiresAccount:a.actor===actor.id&&!!a.shift&&!a.account,
  ...(admin(actor)||a.actor===actor.id?{account:a.account}:{}),...(a.target===actor.id?{received:true}:{})
 }));
 const duties=staff(actor)&&planVersion!==null?planning.shifts.filter(s=>s.coordinator===actor.employeeId&&s.status==='published'||data.audit.some(a=>a.shift===s.id&&a.actor===actor.id)).map(s=>({
  id:s.id,date:s.date,start:s.start,end:s.end,project:planning.projects.find(p=>p.id===s.project)?.name??'Dienst',
  closedAt:data.closures.find(c=>c.shift===s.id&&c.actor===actor.id)?.at??null,
  canClose:canClose(planning,s,actor,now),
  pending:audit.filter(a=>a.shift===s.id&&a.requiresAccount)
 })): [];
 return {status:200,version,profile:staff(actor)?(data.profiles[actor.id]??blank()):null,targets,audit,duties};
}
export async function profileOperation({db,env,user,identity,operation,input,now}){
 const path='nvo_portal_demo_profile?user_id=eq.'+encodeURIComponent(user);
 const [row]=await db(path+'&select=version,state'),version=row?.version??0,data=structuredClone(row?.state??empty());
 const [plan]=await db('nvo_portal_demo_planning?user_id=eq.'+encodeURIComponent(user)+'&select=version,state');
 const seed=initialPlanning();seed.shifts[0].coordinator='m7';
 const planning=plan?.state??seed,planVersion=plan?.version??null;
 const registry=await db('nvo_portal_demo_identities?enabled=eq.true&select=id,role,employee_id,enabled');
 const roster=registry.map(r=>registeredDemoIdentity(env,r)).filter(Boolean);
 const output=v=>({...view(data,v,planning,identity,roster,now,planVersion),...(detailsEnabled(env)?{details:detailsView(data,planning,identity,roster,now,securityEnabled(env))}:{}),...(securityEnabled(env)?{securityEnabled:true}:{})});
 const current=()=>output(version);
 const commit=async(requirePlan=false)=>await db('rpc/nvo_portal_demo_profile_cas',{method:'POST',body:JSON.stringify({p_user_id:user,p_version:version,p_plan_version:requirePlan?planVersion:null,p_state:data})})===true;
 if(operation==='profile')return current();
 if(organizationOperations.includes(operation)){
  if(!organizationEnabled(env))return result(404,'Organisatie niet beschikbaar.');
  return organizationOperation({data,identity,operation,input,now,version,commit,db,user,roster,planning,planVersion});
 }
 if(detailsOperations.includes(operation)){
  if(!detailsEnabled(env))return result(404,'Profielgegevens niet beschikbaar.');
  return detailsOperation({data,identity,operation,input,now,version,commit,view:()=>output(version+1),db,user,roster,photoEnabled:securityEnabled(env)});
 }
 if(operation==='profile-save'){
  if(!staff(identity)||!own(input,'version,contact'))return result(403,'Geen bevoegdheid.');
  if(input.version!==version)return result(409,'Gegevens gewijzigd. Vernieuw eerst.');
  const contact=validatedContact(input.contact);if(!contact)return result(400,'Vul een geldige fictieve naam en telefoon in, of verwijder alle gegevens.');
  data.profiles[identity.id]=contact;
  if(!await commit())return result(409,'Gegevens gewijzigd. Vernieuw eerst.');
  return output(version+1);
 }
 if(operation==='emergency-reveal'){
  if(!own(input,'target,shift,confirmed')||input.confirmed!==true)return result(400,'Bevestig de noodsituatie.');
  const target=allowedTargets(data,planning,identity,roster,now,planVersion).find(t=>t.identity===input.target&&t.shift===input.shift);
  if(!target)return result(403,'Noodcontact niet beschikbaar.');
  const event={id:crypto.randomUUID(),actor:identity.id,target:target.identity,shift:target.shift,at:now.toISOString(),account:null};
  data.audit.push(event);
  // No contact information is returned until the audit is durably committed.
  if(!await commit(!!target.shift))return result(409,'Gegevens of planning gewijzigd. Probeer opnieuw.');
  const contact=data.profiles[target.identity];
  return {status:200,id:event.id,name:contact.name,phone:contact.phone,relation:contact.relation,expiresAt:new Date(+now+300000).toISOString()};
 }
 if(operation==='emergency-close'){
  if(!staff(identity)||!own(input,'shift,accounts')||!Array.isArray(input.accounts)||planVersion===null)return result(403,'Geen bevoegdheid.');
  const shift=planning.shifts.find(s=>s.id===input.shift);
  const ownAudit=data.audit.filter(a=>a.shift===input.shift&&a.actor===identity.id);
  if(!shift||!(shift.coordinator===identity.employeeId||ownAudit.length)||!canClose(planning,shift,identity,now)||data.closures.some(c=>c.actor===identity.id&&c.shift===shift.id))return result(403,'Dienst kan nog niet worden afgesloten.');
  const pending=ownAudit.filter(a=>!a.account);
  if(input.accounts.length!==pending.length||new Set(input.accounts.map(a=>a?.id)).size!==pending.length)return result(400,'Verantwoord iedere raadpleging.');
  for(const record of pending){
   const a=input.accounts.find(x=>x?.id===record.id);
   if(!own(a,'id,reason,contacted,action,details')||!clean(a.reason,500,true)||!['yes','no'].includes(a.contacted)||!clean(a.action,500,true)||!clean(a.details,500))return result(400,'Vul voor iedere raadpleging reden, contact en ondernomen actie in.');
   record.account={reason:a.reason.trim(),contacted:a.contacted,action:a.action.trim(),details:a.details.trim(),at:now.toISOString()};
  }
  data.closures.push({shift:shift.id,actor:identity.id,at:now.toISOString()});
  if(!await commit(true))return result(409,'Gegevens of planning gewijzigd. Vernieuw eerst.');
  return output(version+1);
 }
 return result(404,'Niet gevonden.');
}
