// A03: open vacancies and non-binding expressions of interest, exercise data only.
import {activeFunctions,allocationFor,deploymentCounts,eligibility,functionLabels} from './deployment-functions.mjs';
const check=(condition,message)=>{if(!condition)throw Error(message);};
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,60}$/.test(v);
const member=v=>/^m[1-8]$/.test(v??'');
const planner=c=>c.actor==='planner'&&['admin','planner'].includes(c.reviewerId);
const shiftFor=(state,key)=>state.shifts.find(s=>s.id===key);
const projectName=(state,s)=>state.projects.find(p=>p.id===s.project)?.name??'Project';
const employed=(state,s,employee)=>s.coordinator===employee||state.assignments.some(a=>a.shift===s.id&&a.employee===employee);
const scope=s=>JSON.stringify([s.id,s.project,s.date,s.start,s.end,s.overnight,s.meeting?.name,s.meeting?.lat,s.meeting?.lon]);
const local=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(now));
const beforeStart=(s,now)=>s.date+' '+s.start>local(now);
const record=(state,s)=>({id:s.id,project:projectName(state,s),date:s.date,start:s.start,end:s.end,overnight:s.overnight});
const personFor=c=>c.actor==='employee'?c.employee:c.actor==='coordinator'?c.coordinator:null;
export const openServiceCommands=Object.freeze(['open-service-visibility','open-service-interest','open-service-withdraw']);
export function initialOpenServices(){return {listings:{},interests:[]};}
const fit=(state,s,listing,now)=>!!s&&s.status==='published'&&beforeStart(s,now)&&listing?.enabled===true&&listing.scope===scope(s)&&!!state.deployment.requirements[s.id];
const vacancies=(state,s)=>{const counts=deploymentCounts(state,s).counts;return Object.fromEntries(activeFunctions.map(f=>[f,counts[f].open]));};
function notice(state,key,recipient,title,message,at){
 const w=state.workforce;if(!w||w.notices.some(n=>n.id===key&&n.recipient===recipient))return;
 check(w.notices.length<1000,'De proefmeldingen zijn vol.');
 w.notices.push({id:key,recipient,title,message,at,readAt:null});
}
function finish(state,r,status,reason,at){
 r.status=status;r.closedAt=at;r.reason=reason;
 if(status==='selected'){
  const message='Je bent ingepland als '+functionLabels[r.function]+'. Bekijk Mijn diensten.';
  // A01 already records the assignment event; enrich it rather than sending
  // a second notification to the same person for the same change.
  const assignmentNotice=state.workforce?.notices.find(n=>n.recipient===r.employee&&n.at===at&&n.id.startsWith('assigned-'+r.shift+'-'+r.employee+'-'));
  const earlier=state.openServices.interests.find(i=>i.id!==r.id&&i.shift===r.shift&&i.employee===r.employee&&i.status==='selected'&&i.closedAt===at);
  const existing=assignmentNotice??(earlier&&state.workforce?.notices.find(n=>n.id==='open-selected-'+earlier.id));
  if(existing){if(!existing.message.includes(message))existing.message+=' '+message;}
  else notice(state,'open-selected-'+r.id,r.employee,'Dienst toegewezen',r.service.date+' · '+r.service.start+'–'+r.service.end+'. '+message,at);
 }
}
export function normalizeOpenServices(state,now=new Date()){
 const o=state.openServices;if(!o)return state;
 const at=new Date(now).toISOString();
 // Revoke the publication on material service changes; cannot carry consent or
 // preferences across different service times or locations. A filled service
 // remains enabled, but only displays again if a new vacancy genuinely arises.
 for(const [key,listing] of Object.entries(o.listings)){
  const s=shiftFor(state,key);
  if(listing.enabled&&(!s||s.status!=='published'||listing.scope!==scope(s)||!beforeStart(s,now))){
   listing.enabled=false;listing.changedAt=at;listing.changedBy='system';
  }
 }
 for(const r of o.interests.filter(r=>r.status==='active')){
  const s=shiftFor(state,r.shift),listing=o.listings[r.shift];
  if(!s||r.scope!==scope(s))finish(state,r,'closed','Dienst gewijzigd of niet meer aanwezig.',at);
  else if(s.status==='published'&&employed(state,s,r.employee)){
   const a=allocationFor(state,s,r.employee),selected=a&&[a.primary,...a.additional].includes(r.function);
   finish(state,r,selected?'selected':'closed',selected?'Planner heeft je toegewezen.':'Je bent voor een andere functie op deze dienst ingepland.',at);
  }
  else if(!fit(state,s,listing,now))finish(state,r,'closed','Dienst niet meer opengesteld.',at);
  else if(!eligibility(state,r.employee,r.function,s))finish(state,r,'closed','Functiebevoegdheid niet meer geldig.',at);
  else if(vacancies(state,s)[r.function]<=0)finish(state,r,'closed','Deze functieplaats is bezet of niet meer nodig.',at);
 }
 return state;
}
export function openVacancies(state,employee,now=new Date()){
 if(!member(employee)||!state.openServices)return [];
 return state.shifts.flatMap(s=>{
  if(!fit(state,s,state.openServices.listings[s.id],now)||employed(state,s,employee))return [];
  const remaining=vacancies(state,s);
  const functions=activeFunctions.filter(f=>remaining[f]>0&&eligibility(state,employee,f,s)).map(f=>({function:f,remaining:remaining[f]}));
  return functions.length?[{...record(state,s),functions}]:[];
 }).sort((a,b)=>(a.date+' '+a.start).localeCompare(b.date+' '+b.start));
}
export function applyOpenServiceCommand(previous,command,now=new Date()){
 const s=normalizeOpenServices(structuredClone(previous),now),o=s.openServices,v=command.value,at=new Date(now).toISOString();
 check(o&&v&&id(v.id)&&openServiceCommands.includes(command.kind),'Deze proefmodule is niet actief.');
 if(command.kind==='open-service-visibility'){
  const shift=shiftFor(s,v.id);
  check(planner(command)&&shift&&typeof v.enabled==='boolean','Alleen de planner bepaalt welke diensten openstaan.');
  if(v.enabled)check(shift.status==='published'&&beforeStart(shift,now)&&!!s.deployment.requirements[shift.id]&&Object.values(vacancies(s,shift)).some(n=>n>0),'Geef de dienst eerst vrij en stel de benodigde functieaantallen in. Er moet minstens één open plaats zijn en de dienst mag nog niet zijn begonnen.');
  o.listings[v.id]={enabled:v.enabled,scope:scope(shift),changedAt:at,changedBy:command.reviewerId};
 }else{
  const employee=personFor(command);check(member(employee),'Alleen medewerkers kunnen hun eigen interesse aangeven.');
  if(command.kind==='open-service-interest'){
   check(activeFunctions.includes(v.function)&&id(v.shift)&&!o.interests.some(r=>r.id===v.id)&&o.interests.length<500,'Ongeldige interesse of maximum bereikt.');
   const service=openVacancies(s,employee,now).find(x=>x.id===v.shift),shift=shiftFor(s,v.shift);
   check(service?.functions.some(f=>f.function===v.function),'Deze functieplaats is niet beschikbaar voor jou.');
   check(!o.interests.some(r=>r.status==='active'&&r.employee===employee&&r.shift===v.shift&&r.function===v.function),'Je hebt al interesse aangegeven voor deze functie.');
   o.interests.push({id:v.id,shift:v.shift,employee,function:v.function,scope:scope(shift),service:record(s,shift),status:'active',at,closedAt:null,reason:''});
   notice(s,'open-interest-'+v.id,'planner','Interesse openstaande dienst',employee+' · '+functionLabels[v.function]+' · '+service.date+' '+service.start+'–'+service.end+'. Interesse is geen toewijzing.',at);
  }else{
   const r=o.interests.find(r=>r.id===v.id);
   check(r?.employee===employee&&r.status==='active','Alleen je eigen actieve interesse kan worden ingetrokken.');
   finish(s,r,'withdrawn','Zelf ingetrokken.',at);
   notice(s,'open-withdraw-'+r.id,'planner','Interesse ingetrokken',employee+' · '+functionLabels[r.function]+' · '+r.service.date+'.',at);
  }
 }
 normalizeOpenServices(s,now);
 check(new TextEncoder().encode(JSON.stringify(s)).length<=475000,'De oefenplanning is vol.');
 return s;
}
export function openServicesView(state,identity,now=new Date()){
 const o=state.openServices;if(!o)return undefined;
 if(identity.role==='planner'||identity.role==='admin'){
  return {...structuredClone(o),vacancies:state.shifts.map(s=>{const counts=vacancies(state,s);return {...record(state,s),functions:activeFunctions.map(f=>({function:f,remaining:counts[f]})),published:s.status==='published',started:!beforeStart(s,now),configured:!!state.deployment.requirements[s.id]};})};
 }
 const employee=identity.employeeId;
 check(member(employee),'Geen bevoegdheid.');
 // No other candidates, staff, posts, briefing, meeting location, or full listing
 // objects are exposed. A person sees only vacancies for eligible own functions.
 return {vacancies:openVacancies(state,employee,now),interests:o.interests.filter(r=>r.employee===employee).map(({id,shift,function:fn,service,status,at,closedAt,reason})=>({id,shift,function:fn,service,status,at,closedAt,reason}))};
}
