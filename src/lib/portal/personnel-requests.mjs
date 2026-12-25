// A04: coordinator's non-binding staffing request, followed by atomic planner decision.
import {applyPlanning,validMeeting,shiftPosts,localAttendanceTime} from './planning.mjs';
import {enforceWorkforceTransition} from './workforce-workflow.mjs';
import {activeFunctions,allocationFor,enforceDeploymentTransition} from './deployment-functions.mjs';
import {normalizeOpenServices} from './open-services.mjs';

const check=(condition,message)=>{if(!condition)throw Error(message);};
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,60}$/.test(v);
const member=v=>/^m[1-8]$/.test(v??'');
const planner=c=>c.actor==='planner'&&['admin','planner'].includes(c.reviewerId);
const find=(list,key)=>list.find(x=>x.id===key);
const functions=activeFunctions.filter(f=>f!=='coordinator');
const note=v=>typeof v==='string'&&v.length<=500&&!v.includes('\0');
const scope=s=>JSON.stringify([s.id,s.project,s.date,s.start,s.end,s.overnight,s.meeting?.name,s.meeting?.lat,s.meeting?.lon,s.coordinator]);
const nextDay=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const local=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(now));
const beforeEnd=(s,now)=>(s.overnight?nextDay(s.date):s.date)+' '+s.end>local(now);
const alreadyAssigned=(s,shift,employee)=>shift.coordinator===employee||s.assignments.some(a=>a.shift===shift.id&&a.employee===employee);
const serviceRecord=(state,s)=>({id:s.id,project:state.projects.find(p=>p.id===s.project)?.name??'Project',date:s.date,start:s.start,end:s.end,overnight:s.overnight});
function targetSnapshot(state,a){
 if(!a)return null;
 const f=allocationFor(state,a.shift,a.employee);
 return {id:a.id,shift:a.shift,employee:a.employee,mode:a.mode,postIds:[...a.postIds],zone:a.zone,functions:{primary:f.primary,additional:[...f.additional]}};
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const personnelCommands=Object.freeze(['personnel-request','personnel-withdraw','personnel-review']);
export const staffingRequestFunctions=Object.freeze(functions);
export function initialPersonnelRequests(){return {requests:[]};}
function notice(state,key,recipient,title,message,at){
 const w=state.workforce;if(!w||w.notices.some(n=>n.id===key&&n.recipient===recipient))return;
 check(w.notices.length<1000,'De proefmeldingen zijn vol.');
 w.notices.push({id:key,recipient,title,message,at,readAt:null});
}
function finish(state,r,status,at,actor,reason='',result=[]){
 r.status=status;r.reviewedAt=at;r.reviewedBy=actor;r.internalNote=reason;r.result=result;
 const message=status==='approved'?'Je personeelsverzoek is goedgekeurd.':status==='partial'?'Je personeelsverzoek is gedeeltelijk goedgekeurd: '+result.length+' van '+r.count+'.':status==='rejected'?'Je personeelsverzoek is niet goedgekeurd.':'Je personeelsverzoek is gesloten.';
 notice(state,'personnel-status-'+r.id,r.requester,'Personeelsverzoek behandeld',message+' Dienst '+r.service.date+' · '+r.service.start+'–'+r.service.end+'.',at);
}
export function normalizePersonnelRequests(state,now=new Date()){
 const m=state.personnelRequests;if(!m)return state;
 const at=new Date(now).toISOString();
 for(const r of m.requests.filter(r=>r.status==='pending')){
  const s=find(state.shifts,r.shift);
  if(!s||scope(s)!==r.scope||!validMeeting(s.meeting)||!beforeEnd(s,now)){
   // With A06, a time-driven closure has a stable event timestamp even on a read.
   let closedAt=at;
   if(state.workforce?.notificationsVersion&&s&&scope(s)===r.scope&&validMeeting(s.meeting)&&!beforeEnd(s,now)){
    try{closedAt=localAttendanceTime((s.overnight?nextDay(s.date):s.date)+'T'+s.end);}catch{}
   }
   finish(state,r,'closed',closedAt,'system','Dienst gewijzigd, afgelopen of andere coördinator.');continue;
  }
  if(r.kind==='replacement'){
   const a=find(state.assignments,r.target.id);
   if(!same(targetSnapshot(state,a),r.target))finish(state,r,'closed',at,'system','Oorspronkelijke inzet is gewijzigd.');
  }
 }
 return state;
}
function create(state,command,now){
 const r=command.value,at=new Date(now).toISOString(),s=find(state.shifts,r.shift),list=state.personnelRequests.requests;
 check(command.actor==='coordinator'&&member(command.coordinator)&&s?.coordinator===command.coordinator&&validMeeting(s.meeting)&&beforeEnd(s,now),'Je kunt uitsluitend een personeelsverzoek indienen voor je eigen lopende of toekomstige dienst.');
 check(['extra','specific','replacement'].includes(r.kind)&&note(r.note??'')&&!find(list,r.id)&&list.length<300,'Ongeldig personeelsverzoek of maximum bereikt.');
 let count=1,fn=r.function,preferred=r.preferred??null,target=null;
 if(r.kind==='extra'){
  count=r.count;check(Number.isSafeInteger(count)&&count>=1&&count<=20&&functions.includes(fn),'Kies een geldige functie en aantal (1–20).');preferred=null;
 }else if(r.kind==='specific'){
  check(member(preferred)&&!alreadyAssigned(state,s,preferred)&&functions.includes(fn),'Kies een medewerker en een functie voor deze dienst.');
 }else{
  const a=find(state.assignments,r.target);check(a?.shift===s.id,'Kies iemand uit de eigen personeelsbezetting.');
  target=targetSnapshot(state,a);fn=target.functions.primary;
  check(preferred===null||member(preferred)&&!alreadyAssigned(state,s,preferred),'Kies een mogelijke vervanger die nog niet op deze dienst staat.');
 }
 // Only knowledge of the coordinator's own shift is used here. Never check
 // candidates' availability, other duties, qualification or suitability.
 check(!list.some(x=>x.status==='pending'&&x.shift===s.id&&(r.kind==='replacement'?x.target?.id===target.id:r.kind==='specific'?x.preferred===preferred:x.kind==='extra'&&x.function===fn)),'Er staat al een vergelijkbaar verzoek open voor deze dienst.');
 list.push({id:r.id,shift:s.id,scope:scope(s),service:serviceRecord(state,s),requester:command.coordinator,kind:r.kind,function:fn,count,preferred,target,note:r.note?.trim()??'',status:'pending',createdAt:at,reviewedAt:null,reviewedBy:null,internalNote:'',result:[]});
 notice(state,'personnel-request-'+r.id,'planner','Nieuw personeelsverzoek','Nieuw personeelsverzoek voor dienst '+s.date+' · '+s.start+'–'+s.end+'.',at);
}
function transition(previous,command,now){
 const next=applyPlanning(previous,command,now);
 enforceWorkforceTransition(previous,next,command,now);
 enforceDeploymentTransition(previous,next,command,now);
 return next;
}
export function applyPersonnelCommand(previous,command,now=new Date()){
 let s=normalizePersonnelRequests(structuredClone(previous),now);
 const m=s.personnelRequests,v=command.value,at=new Date(now).toISOString();
 check(m&&v&&id(v.id)&&personnelCommands.includes(command.kind),'Deze proefmodule is niet actief.');
 if(command.kind==='personnel-request')create(s,command,now);
 else{
  const r=find(m.requests,v.id);
  const shift=r&&find(s.shifts,r.shift);
  if(command.kind==='personnel-withdraw'){
   check(command.actor==='coordinator'&&r?.status==='pending'&&r.requester===command.coordinator&&shift?.coordinator===r.requester,'Je kunt uitsluitend je eigen openstaande personeelsverzoek intrekken.');
   finish(s,r,'withdrawn',at,r.requester,'Ingetrokken door aanvrager.');
   notice(s,'personnel-withdraw-'+r.id,'planner','Personeelsverzoek ingetrokken','Een verzoek voor dienst '+r.service.date+' is ingetrokken.',at);
  }else{
   check(planner(command)&&['approve','reject'].includes(v.decision)&&note(v.note??''),'Alleen de planner kan een personeelsverzoek behandelen.');
   check(r?.status==='pending','Geen openstaand personeelsverzoek.');
   if(v.decision==='reject')finish(s,r,'rejected',at,command.reviewerId,v.note?.trim()??'');
   else{
    const people=v.employees;
    check(Array.isArray(people)&&people.length>=1&&people.length<=r.count&&new Set(people).size===people.length&&people.every(member),'Selecteer het juiste aantal verschillende medewerkers.');
    check(people.length===r.count||r.kind==='extra'&&v.note?.trim(),'Licht een gedeeltelijke goedkeuring intern toe.');
    check(shift?.coordinator===r.requester&&scope(shift)===r.scope&&people.every(p=>!alreadyAssigned(s,shift,p)),'De personeelsbezetting is gewijzigd; controleer de gekozen medewerkers.');
    const auth={actor:'planner',reviewerId:command.reviewerId};
    const result=[];
    if(r.kind==='replacement'){
     // No removal is committed until every subsequent validation succeeds.
     // The old person, post allocation and function combination are preserved
     // in request/deployment history; no replacement after attendance starts.
     check(same(targetSnapshot(s,find(s.assignments,r.target.id)),r.target),'De oorspronkelijke inzet is gewijzigd.');
     check(!s.attendance.some(x=>x.shift===r.shift&&x.person===r.target.employee),'De bestaande dienst heeft een tijdregistratie. Behandel deze vervanging afzonderlijk zonder gewerkte uren te verwijderen.');
     s=transition(s,{...auth,kind:'unassign',value:{id:r.target.id}},now);
    }
    for(const employee of people){
     const replacement=r.kind==='replacement'?r.target:null;
     const mode=replacement?replacement.mode:r.function==='traffic'&&shiftPosts(s,shift).length&&shift.coordinator?'pending':'central';
     const assignment={id:crypto.randomUUID(),shift:r.shift,employee,mode,zone:replacement?.zone??'',postIds:replacement?.postIds??[],functions:replacement?.functions??{primary:r.function,additional:[]}};
     s=transition(s,{...auth,kind:'assignment',value:assignment},now);
     result.push({employee,assignment:assignment.id,functions:assignment.functions});
    }
    const final=find(s.personnelRequests.requests,r.id);
    finish(s,final,people.length===r.count?'approved':'partial',at,command.reviewerId,v.note?.trim()??'',result);
    if(r.kind==='replacement'&&shift.status==='published')notice(s,'personnel-replaced-'+r.id,r.target.employee,'Diensttoewijzing gewijzigd','De planner heeft je toewijzing voor '+r.service.date+' · '+r.service.start+'–'+r.service.end+' gewijzigd. Bekijk Mijn diensten.',at);
   }
  }
 }
 normalizePersonnelRequests(s,now);
 if(s.openServices)normalizeOpenServices(s,now);
 check(new TextEncoder().encode(JSON.stringify(s)).length<=475000,'De oefenplanning is vol.');
 return s;
}
export function personnelRequestsView(state,identity,visible){
 const m=state.personnelRequests;if(!m)return undefined;
 if(identity.role==='planner'||identity.role==='admin')return structuredClone(m);
 const person=identity.employeeId,ids=new Set(visible.shifts.filter(s=>s.coordinator===person).map(s=>s.id));
 // Review rationale is planner-only. Do not reveal qualifications, attendance,
 // availability, or roster data of requested candidates in rejection details.
 return {requests:m.requests.filter(r=>r.requester===person&&ids.has(r.shift)).map(({id,shift,service,requester,kind,function:fn,count,preferred,target,note,status,createdAt,reviewedAt,result})=>({id,shift,service,requester,kind,function:fn,count,preferred,target:target?{id:target.id,employee:target.employee}:null,note,status,createdAt,reviewedAt,approvedCount:result.length}))};
}
