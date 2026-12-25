// A06: one persistent, recipient-scoped inbox in the existing workforce state.
// Importance and destination are derived server-side from the event type, not client input.
import {employeeView,localAttendanceTime} from './planning.mjs';
import {allocationFor} from './deployment-functions.mjs';
const DAY=86400000;
export const NOTIFICATIONS_VERSION=1;
export const notificationFlags=['NVO_PORTAL_TEST_IDENTITIES','NVO_PORTAL_WORKFORCE_TEST','NVO_PORTAL_FUNCTIONS_TEST','NVO_PORTAL_OPEN_SERVICES_TEST','NVO_PORTAL_PERSONNEL_REQUESTS_TEST','NVO_PORTAL_HOURS_TEST','NVO_PORTAL_WORK_TIME_TEST','NVO_PORTAL_NOTIFICATIONS_TEST'];
export const notificationsEnabled=env=>notificationFlags.every(k=>env[k]==='true')&&env.NVO_CMS_ENABLED!=='true'&&env.NVO_CMS_TEST_DISABLED!=='true'&&env.NVO_PORTAL_DEMO_DISABLED!=='true';
export function noticeMeta(n){
 const id=n.id;
 if(/^(assigned-|open-selected-|personnel-replaced-|a06-duty-)/.test(id))return {category:'Dienst',important:true,destination:'planning'};
 if(/^(external-consult-|consult-request-|consult-dispute-|critical-review-)/.test(id))return {category:'Overleg',important:true,destination:'availability'};
 if(id.startsWith('consult-response-'))return {category:'Overleg',important:false,destination:'availability'};
 if(/^(vacation-|vexp-)/.test(id))return {category:'Vakantie',important:true,destination:'availability'};
 if(/^(personnel-request-|personnel-status-|request-|review-)/.test(id))return {category:'Personeelsverzoek',important:true,destination:'requests'};
 if(id.startsWith('personnel-withdraw-'))return {category:'Personeelsverzoek',important:false,destination:'requests'};
 if(id.startsWith('open-'))return {category:'Open diensten',important:false,destination:'open-services'};
 return {category:'Overig',important:false,destination:'planning'};
}
function add(state,id,recipient,title,message,at){
 const w=state.workforce;if(!w||w.notices.some(n=>n.id===id&&n.recipient===recipient))return;
 if(w.notices.length>=1000)throw Error('De proefmeldingen zijn vol.');
 w.notices.push({id,recipient,title,message,at,readAt:null});
}
function label(shift){return shift.date+' · '+shift.start+'–'+shift.end+(shift.overnight?' (volgende dag)':'');}
function ownSignature(state,employee,v){
 const s=v.shift,a=v.assignment,f=allocationFor(state,s,employee);
 return JSON.stringify([s.project,v.project.name,v.project.briefing,s.date,s.start,s.end,s.overnight,s.meeting,s.briefing,s.coordinator,a&&[a.mode,a.postIds,a.zone],v.posts.map(p=>[p.id,p.number,p.name,p.lat,p.lon,p.zone,p.instruction]),f&&[f.primary,f.additional]]);
}
function future(shift,at){
 try{const date=shift.overnight?new Date(Date.parse(shift.date+'T00:00:00Z')+DAY).toISOString().slice(0,10):shift.date;
 return Date.parse(localAttendanceTime(date+'T'+shift.end))>+at;
 }catch{return shift.date>=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(at);}
}
// Existing A01/A03/A04 notices remain authoritative; supplement missing edges
// rather than duplicating messages after each command or refresh.
export function notifyPlanningTransition(before,after,now,version){
 if(!after.workforce?.notificationsVersion)return;
 const at=new Date(now).toISOString(),added=after.workforce.notices.filter(n=>!before.workforce?.notices.some(o=>o.id===n.id&&o.recipient===n.recipient));
 for(let i=1;i<=8;i++){
  const employee='m'+i;
  const old=new Map(employeeView(before,employee).map(v=>[v.shift.id,v])),next=new Map(employeeView(after,employee).map(v=>[v.shift.id,v]));
  for(const [id,v] of next){
   const past=old.get(id);if(!future(v.shift,new Date(now)))continue;
   if(past&&ownSignature(before,employee,past)===ownSignature(after,employee,v))continue;
   if(added.some(n=>n.recipient===employee&&n.id.startsWith('assigned-'+id+'-'+employee+'-')))continue;
   add(after,'a06-duty-'+(past?'changed':'new')+'-'+version+'-'+id+'-'+employee,employee,past?'Dienst gewijzigd':'Nieuwe dienst',label(v.shift)+'. Bekijk de actuele dienstgegevens in Mijn diensten.',at);
  }
  for(const [id,v] of old)if(!next.has(id)&&future(v.shift,new Date(now))){
   const replacement=after.personnelRequests?.requests.find(r=>r.shift===id&&r.target?.employee===employee&&added.some(n=>n.recipient===employee&&n.id==='personnel-replaced-'+r.id));
   if(replacement)continue;
   add(after,'a06-duty-removed-'+version+'-'+id+'-'+employee,employee,'Diensttoewijzing vervallen',label(v.shift)+'. Je eerdere toewijzing is verwijderd of niet meer vrijgegeven. Controleer Mijn diensten.',at);
  }
 }
 normalizeNotifications(after,now);
 return after;
}
export function normalizeNotifications(state,now=new Date()){
 const w=state.workforce;if(!w?.notificationsVersion)return state;
 const current=+new Date(now);
 // This is the existing nominal demo deadline, not a new legal clock.
 for(const v of w.vacations??[]){
  const deadline=Date.parse(v.deadlineAt),due=deadline-DAY;
  if(Number.isFinite(due)&&current>=due&&(v.status==='pending'||Date.parse(v.decidedAt??'')>=due))
   add(state,'vacation-deadline-'+v.id,'planner','Vakantiebeslistermijn nadert','De proefbeslistermijn voor de vakantieaanvraag van '+v.employee+' ('+v.from+' t/m '+v.to+') is '+v.deadlineDate+'. Controleer de actuele status van het dossier.',new Date(due).toISOString());
 }
 // A03 closes an interest when its role is filled/withdrawn from publication.
 // No private candidate data or reason for eligibility is included.
 for(const r of state.openServices?.interests??[])if(r.status==='closed'&&r.closedAt){
  let at=Date.parse(r.closedAt);
  try{const start=Date.parse(localAttendanceTime(r.service.date+'T'+r.service.start));if(Number.isFinite(start)&&at>=start)at=start;}catch{}
  if(Number.isFinite(at)&&at<=current)add(state,'open-closed-'+r.id,r.employee,'Interesse afgesloten','Je interesse voor '+label(r.service)+' is afgesloten. Bekijk de actuele status bij Open diensten.',new Date(at).toISOString());
 }
 return state;
}
export function notificationRecipient(identity){
 if(identity?.id==='planner'&&identity.role==='planner'||identity?.id==='admin'&&identity.role==='admin')return identity.id;
 if(identity?.role==='employee'&&/^employee-[1-6]$/.test(identity.id)&&identity.employeeId==='m'+identity.id.slice(-1))return identity.employeeId;
 if(identity?.role==='coordinator'&&/^coordinator-[12]$/.test(identity.id)&&identity.employeeId==='m'+(6+Number(identity.id.slice(-1))))return identity.employeeId;
 return null;
}
export function notificationView(state,identity){
 const key=notificationRecipient(identity);if(!key||!state.workforce?.notificationsVersion)throw Error('Geen toegang tot persoonlijke meldingen.');
 return state.workforce.notices.filter(n=>n.recipient===key).map(n=>({id:n.id,recipient:key,title:n.title,message:n.message,at:n.at,readAt:n.readAt}));
}
export function markNotificationsRead(state,identity,ids,now=new Date()){
 if(!Array.isArray(ids)||ids.length<1||ids.length>100||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!/^[a-zA-Z0-9-]{1,120}$/.test(id)))throw Error('Selecteer geldige eigen meldingen.');
 const key=notificationRecipient(identity),own=notificationView(state,identity);
 if(ids.some(id=>!own.some(n=>n.id===id)))throw Error('Melding niet gevonden.');
 const next=structuredClone(state),at=new Date(now).toISOString();
 for(const n of next.workforce.notices)if(n.recipient===key&&ids.includes(n.id))n.readAt??=at;
 return next;
}
export function noticeStillRelevant(state,n){
 const w=state.workforce,id=n.id;
 const find=(prefix,list)=>list?.find(x=>x.id===id.slice(prefix.length));
 if(id.startsWith('vacation-deadline-'))return find('vacation-deadline-',w.vacations)?.status==='pending';
 if(id.startsWith('vacation-request-'))return find('vacation-request-',w.vacations)?.status==='pending';
 if(id.startsWith('consult-request-'))return find('consult-request-',w.consultations)?.outcome==='pending';
 if(id.startsWith('personnel-request-'))return find('personnel-request-',state.personnelRequests?.requests)?.status==='pending';
 if(id.startsWith('request-'))return find('request-',state.staffingProposals)?.status==='pending';
 return true;
}
export function duePersonalNotices(state,identity,now,subscribedAt=-Infinity){
 if(!state.workforce?.notificationsVersion||!notificationRecipient(identity))return [];
 return notificationView(state,identity).filter(n=>{
  const at=Date.parse(n.at);
  return noticeMeta(n).important&&!n.readAt&&Number.isFinite(at)&&at<=now&&now-at<DAY&&at>=subscribedAt&&noticeStillRelevant(state,n);
 }).sort((a,b)=>a.at.localeCompare(b.at)).map(n=>({key:JSON.stringify(['a06-notice',n.recipient,n.id]),at:n.at,kind:'personal-notice'}));
}
