// Test-only workforce workflow. The edge handler verifies the identity before
// calling any command. None of the legal flags, actors or clocks come from the client.
import {validateAvailability,availabilityForShift,consultationScope,authorizeAvailability,authorizeVacationChange,shiftLocalWindows} from './workforce-availability.mjs';

const check=(condition,message)=>{if(!condition)throw Error(message);};
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,60}$/.test(v);
const person=v=>/^m[1-8]$/.test(v??'');
const date=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const short=(v,max=500)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v);
const opt=(v,max=500)=>v===undefined||v===''||short(v,max);
const has=(range,day)=>range.from<=day&&day<=range.to;
const overlaps=(a,b)=>a.from<=b.to&&b.from<=a.to;
const activeOverlap=(v,r)=>{
 if(!overlaps(v,r))return false;
 if(v.status==='pending')return true;
 const start=v.from>r.from?v.from:r.from,end=v.to<r.to?v.to:r.to;
 // Each new application spans at most 366 calendar days.
 for(let day=start;day<=end;day=dayPlus(day,1))if(!v.changes.some(c=>has(c,day)))return true;
 return false;
};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const find=(list,key)=>list.find(x=>x.id===key);
const dayAt=at=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
const dayPlus=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const localMidnight=d=>{
 const utc=Date.parse(d+'T00:00:00Z');
 const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const matches=[1,2].map(h=>new Date(utc-h*3600000)).filter(x=>fmt.format(x)===d+' 00:00');
 check(matches.length===1,'Ongeldige proeftermijn.');
 return matches[0].toISOString();
};
const range=(v)=>{check(date(v.from)&&date(v.to)&&v.from<=v.to&&(Date.parse(v.to)-Date.parse(v.from))/86400000<=365,'Kies een geldige vakantieperiode (maximaal één jaar in de proef).');return {from:v.from,to:v.to};};
const titleActor=key=>key==='admin'?'Directie':key==='planner'?'Planner':key;
const outcomes=['accepted','conditional','objected','unreachable'];
const emptyProfile=()=>({weekly:[],exceptions:[],revision:0,updatedAt:null});
export const workforceCommands=Object.freeze(['workforce-profile','workforce-vacation-request','workforce-vacation-review','workforce-consult-request','workforce-consult-external','workforce-consult-response','workforce-consult-dispute','workforce-legal-review','workforce-vacation-change','workforce-notice-read']);
export function initialWorkforce(){return {profiles:{},vacations:[],consultations:[],legalReviews:[],notices:[],audit:[]};}
export function normalizeWorkforce(state,now=new Date()){
 if(!state.workforce)return state;
 const w=state.workforce,at=new Date(now).toISOString();
 w.profiles??={};w.vacations??=[];w.consultations??=[];w.legalReviews??=[];w.notices??=[];w.audit??=[];
 // Standard 14-day rule is explicitly synthetic here. Conservatively protect a
 // request as soon as the nominal deadline passes; real contract/CBA/holiday
 // rules must be verified before production activation. No automatic rejection.
 for(const v of w.vacations.filter(v=>v.status==='pending'&&v.deadlineAt<=at)){
  v.status='established';v.decidedAt=v.deadlineAt;v.decidedBy='system';v.decisionReason='Proef: wettelijke standaardtermijn verstreken zonder bezwaar.';
  audit(w,{at:v.deadlineAt,actor:'system',action:'vacation-deadline',target:v.id});
  notice(w,'vexp-'+v.id,v.employee,'Vakantie vastgesteld','De proefreactietermijn is verstreken zonder bezwaar.',v.deadlineAt);
  notice(w,'vexp-p-'+v.id,'planner','Vakantie vastgesteld','De proefreactietermijn is verstreken; controleer de personeelsplanning.',v.deadlineAt);
 }
 return state;
}
function audit(w,event){check(w.audit.length<1000,'De proefregistratie is vol.');w.audit.push(event);}
function notice(w,key,recipient,title,message,at){
 if(w.notices.some(n=>n.id===key&&n.recipient===recipient))return;
 check(w.notices.length<1000,'De proefmeldingen zijn vol.');
 w.notices.push({id:key,recipient,title,message,at,readAt:null});
}
function notifySupervisors(w,key,title,message,at){for(const recipient of ['planner','admin'])notice(w,key,recipient,title,message,at);}
const roleActor=command=>{
 const planner=command.actor==='planner'&&['planner','admin'].includes(command.reviewerId);
 if(planner)return {key:command.reviewerId,planner:true,employee:null};
 const employee=command.actor==='employee'?command.employee:command.actor==='coordinator'?command.coordinator:null;
 check(person(employee),'Selecteer een geverifieerde oefenidentiteit.');return {key:employee,planner:false,employee};
};
function shiftScope(state,employee,shift){
 check(person(employee)&&shift,'Selecteer medewerker en bestaande dienst.');
 const profile=state.workforce.profiles[employee]??emptyProfile();
 return {...consultationScope(employee,shift),kind:'shift',project:shift.project,meeting:shift.meeting?JSON.stringify([shift.meeting.name,shift.meeting.lat,shift.meeting.lon]):null,revision:profile.revision};
}
function requestedScope(state,v){
 if(v.vacationId){
  const vacation=find(state.workforce.vacations,v.vacationId),r=range(v);
  check(vacation?.status==='established'&&vacation.employee===v.employee&&vacation.from<=r.from&&r.to<=vacation.to&&!vacation.changes.some(c=>overlaps(r,c)),'Selecteer een vastgestelde en nog niet gewijzigde vakantieperiode.');
  return {kind:'vacation',employee:v.employee,vacationId:vacation.id,...r};
 }
 return shiftScope(state,v.employee,find(state.shifts,v.shift));
}
const scopeDescription=s=>s.kind==='shift'?s.date+' '+s.start+'–'+s.end+(s.overnight?' (volgende dag)':''):s.from+' t/m '+s.to;
const outcomeLabel={accepted:'akkoord',conditional:'onder voorwaarden beschikbaar',objected:'bezwaar / blijft onbeschikbaar',unreachable:'niet bereikt',pending:'wacht op reactie'};
const methodLabel={phone:'telefonisch','in-person':'persoonlijk',portal:'via het portaal'};
function notifyContact(w,c,key,at){
 notice(w,key,c.scope.employee,'Overleg geregistreerd',titleActor(c.createdBy)+' heeft '+methodLabel[c.channel]+' overleg over '+scopeDescription(c.scope)+' geregistreerd: '+outcomeLabel[c.outcome]+'. Klopt dit niet? Betwist de registratie in het portaal.',at);
}
export function establishedVacationForShift(state,employee,shift){
 const w=state.workforce;if(!w)return false;
 return shiftLocalWindows(shift).some(window=>w.vacations.some(v=>v.employee===employee&&v.status==='established'&&has(v,window.date)&&!v.changes.some(c=>has(c,window.date))));
}
export function vacationConflicts(state){
 if(!state.workforce)return [];
 return state.shifts.flatMap(shift=>people(state,shift).filter(employee=>establishedVacationForShift(state,employee,shift)).map(employee=>({shift:shift.id,employee})));
}
const people=(state,shift)=>[...new Set([shift.coordinator,...state.assignments.filter(a=>a.shift===shift.id).map(a=>a.employee)].filter(Boolean))];
export function workforceAssignmentGate(state,employee,shift){
 const w=state.workforce;if(!w)return {allowed:true,code:'disabled',message:''};
 const scope=shiftScope(state,employee,shift),profile=w.profiles[employee]??emptyProfile(),status=availabilityForShift(profile,shift).status;
 const review=[...w.legalReviews].reverse().find(r=>same(r.scope,scope));
 const consultation=[...w.consultations].reverse().find(c=>same(c.scope,scope));
 const legal=review?{mayRequire:review.classification==='required',mayVoluntarilyAssign:['required','voluntary'].includes(review.classification)}:null;
 let record=consultation&&!consultation.disputedAt?{...consultation}:null;
 if(record&&review?.consultationId===record.id){
  record={...record,conditionsMet:review.conditionsMet,decisionReason:review.reason,interestsConsidered:review.interestsConsidered,businessCritical:review.businessCritical,alternatives:review.alternatives,approvedBy:review.actor==='admin'?'management':'planner'};
 }
 const result=authorizeAvailability({employee,shift,status,establishedVacation:establishedVacationForShift(state,employee,shift),consultation:record,legal});
 return {...result,status};
}
// Compare assignment edges, not arbitrary client commands. This catches direct
// assignments, coordinator changes, proposal approval, date/time/meldlocatie
// changes, and publication of new drafts without rewriting historical records.
export function enforceWorkforceTransition(before,after,command,now=new Date()){
 if(!after.workforce)return;
 const w=after.workforce,at=new Date(now).toISOString();
 for(const shift of after.shifts){
  const previous=find(before.shifts,shift.id);
  const oldPeople=previous?people(before,previous):[];
  const changed=previous&&JSON.stringify([previous.date,previous.start,previous.end,previous.overnight,previous.project,previous.meeting?.name,previous.meeting?.lat,previous.meeting?.lon])!==JSON.stringify([shift.date,shift.start,shift.end,shift.overnight,shift.project,shift.meeting?.name,shift.meeting?.lat,shift.meeting?.lon]);
  const published=previous?.status!=='published'&&shift.status==='published';
  for(const employee of people(after,shift)){
   if(!oldPeople.includes(employee)||changed||published||previous?.coordinator!==shift.coordinator&&shift.coordinator===employee){
    const result=workforceAssignmentGate(after,employee,shift);check(result.allowed,result.message??'Inzet niet toegestaan.');
    if(shift.status==='published'){
     // Version-independent but event-specific: no repeats on identical reads.
     const event='assigned-'+shift.id+'-'+employee+'-'+w.audit.length;
     notice(w,event,employee,result.code==='critical-attempt'?'Bedrijfskritische inzet':'Dienst toegewezen of gewijzigd',shift.date+' · '+shift.start+'–'+shift.end,at);
     audit(w,{at,actor:command.reviewerId??'planner',action:'assignment-decision',target:shift.id,employee,outcome:result.code});
    }
   }
  }
 }
 // Notification for requests stays free of availability or roster details.
 if(command.kind==='staffing-proposal'){
  const proposal=find(after.staffingProposals,command.value.id);
  if(proposal)notice(w,'request-'+proposal.id,'planner','Personeelsverzoek','Nieuw personeelsverzoek voor dienst '+proposal.shift+'.',at);
 }
 if(command.kind==='staffing-review'){
  const proposal=find(after.staffingProposals,command.value.id);
  if(proposal)notice(w,'review-'+proposal.id,proposal.requester,'Personeelsverzoek behandeld',proposal.status==='approved'?'Het verzoek is goedgekeurd.':'Het verzoek is afgewezen.',at);
 }
 if(command.kind==='check-in'){
  const shift=find(after.shifts,command.value.shift);
  check(!establishedVacationForShift(after,command.value.id,shift),'Vastgestelde vakantie: los eerst het planningsconflict rechtmatig op.');
 }
 check(new TextEncoder().encode(JSON.stringify(after)).length<=475000,'De oefenplanning is vol.');
}
export function applyWorkforceCommand(state,command,now=new Date()){
 const s=normalizeWorkforce(structuredClone(state),now),w=s.workforce;
 check(w&&workforceCommands.includes(command.kind),'Deze proefmodule is niet actief.');
 const who=roleActor(command),{value:v,kind}=command,at=new Date(now).toISOString();
 check(v&&(kind==='workforce-notice-read'?typeof v.id==='string'&&/^[a-zA-Z0-9-]{1,120}$/.test(v.id):id(v.id)),'Ongeldige wijziging.');
 const planner=()=>check(who.planner,'Alleen de planner of directie heeft toegang.');
 const own=()=>check(who.employee,'Alleen de betreffende medewerker heeft toegang.');
 const insert=(list,record,limit=250)=>{check(!find(list,record.id)&&list.length<limit,'Registratie bestaat al of de proef is vol.');list.push(record);};
 if(kind==='workforce-profile'){
  own();check(v.id===who.employee,'Je kunt uitsluitend je eigen beschikbaarheid beheren.');
  const old=w.profiles[who.employee]??emptyProfile(),data=validateAvailability(v.profile);
  w.profiles[who.employee]={...data,revision:old.revision+1,updatedAt:at};
  audit(w,{at,actor:who.key,action:kind,target:who.employee,revision:old.revision+1});
 }else if(kind==='workforce-vacation-request'){
  own();const r=range(v);
  check(r.from>=dayAt(at),'Vakantieaanvraag mag niet in het verleden beginnen.');
  check(!w.vacations.some(x=>x.employee===who.employee&&['pending','established'].includes(x.status)&&activeOverlap(x,r)),'Er is al een aanvraag of vastgestelde vakantie in deze periode.');
  // The actual deadline is a calendar/legal concept. Demo uses a conservative
  // nominal cutoff after receipt-date + 14 calendar days; not a legal deadline engine.
  const nominal=dayPlus(dayAt(at),14);
  const deadlineAt=localMidnight(dayPlus(nominal,1));
  insert(w.vacations,{id:v.id,employee:who.employee,...r,status:'pending',receivedAt:at,deadlineAt,deadlineDate:nominal,decidedAt:null,decidedBy:null,decisionReason:'',changes:[]});
  notice(w,'vacation-request-'+v.id,'planner','Vakantieaanvraag','Nieuwe aanvraag van '+who.employee+' voor '+r.from+' t/m '+r.to+'.',at);
 }else if(kind==='workforce-vacation-review'){
  planner();const vacation=find(w.vacations,v.id);
  check(vacation?.status==='pending'&&['approve','reject'].includes(v.decision),'Alleen openstaande aanvragen kunnen worden behandeld.');
  check(v.decision==='approve'?opt(v.reason):short(v.reason),'Leg bij afwijzing de gewichtige reden schriftelijk vast.');
  Object.assign(vacation,{status:v.decision==='approve'?'established':'rejected',decidedAt:at,decidedBy:who.key,decisionReason:v.reason??''});
  notice(w,'vacation-review-'+v.id,vacation.employee,v.decision==='approve'?'Vakantie vastgesteld':'Vakantieaanvraag afgewezen',vacation.from+' t/m '+vacation.to+(v.reason?' · '+v.reason:''),at);
 }else if(kind==='workforce-consult-request'||kind==='workforce-consult-external'){
  planner();const scope=requestedScope(s,v);
  const external=kind==='workforce-consult-external';
  check(!external||['phone','in-person'].includes(v.channel)&&outcomes.includes(v.outcome)&&v.declared===true,'Bevestig de feitelijke overlegwijze en registratie.');
  check(!external||v.outcome!=='conditional'||short(v.conditions),'Vul de gemaakte voorwaarden in.');
  const c={id:v.id,scope,channel:external?v.channel:'portal',source:external?'verified-planner':'pending',createdBy:who.key,createdAt:at,at:external?at:null,outcome:external?v.outcome:'pending',conditions:external&&v.outcome==='conditional'?v.conditions:'',disputedAt:null,disputeReason:''};
  insert(w.consultations,c);
  if(external)notifyContact(w,c,'external-consult-'+v.id,at);
  else notice(w,'consult-request-'+v.id,scope.employee,'Overlegverzoek',titleActor(who.key)+' vraagt overleg over '+scopeDescription(scope)+'. Reageer via het portaal.',at);
 }else if(kind==='workforce-consult-response'){
  own();const c=find(w.consultations,v.id);
  check(c?.scope.employee===who.employee&&c.channel==='portal'&&c.outcome==='pending'&&outcomes.slice(0,3).includes(v.outcome),'Geen openstaand eigen overlegverzoek.');
  check(v.outcome!=='conditional'||short(v.conditions),'Vul de gemaakte voorwaarden in.');
  Object.assign(c,{outcome:v.outcome,conditions:v.outcome==='conditional'?v.conditions:'',source:'verified-employee',at});
  notice(w,'consult-response-'+v.id,'planner','Reactie op overleg',who.employee+' reageerde over '+scopeDescription(c.scope)+': '+outcomeLabel[c.outcome]+'.',at);
 }else if(kind==='workforce-consult-dispute'){
  own();const c=find(w.consultations,v.id);
  check(c?.scope.employee===who.employee&&c.source==='verified-planner'&&!c.disputedAt&&short(v.reason),'Alleen je eigen geregistreerde externe overleg kan worden betwist.');
  c.disputedAt=at;c.disputeReason=v.reason;
  notifySupervisors(w,'consult-dispute-'+v.id,'Betwisting overleg',who.employee+' betwist de registratie over '+scopeDescription(c.scope)+'.',at);
 }else if(kind==='workforce-legal-review'){
  planner();const scope=requestedScope(s,v);
  check(scope.kind==='shift'&&['required','voluntary','forbidden'].includes(v.classification)&&short(v.reason)&&v.demoOnly===true,'Leg alleen een fictieve juridische beoordeling vast.');
  const c=v.consultationId?find(w.consultations,v.consultationId):null;
  check(!v.consultationId||c&&same(c.scope,scope)&&!c.disputedAt&&c.outcome!=='pending','Overleg hoort niet bij deze beoordeling.');
  check(v.conditionsMet!==true||c?.outcome==='conditional','Voorwaarden horen bij het gekozen overleg.');
  check(v.businessCritical!==true||v.classification==='required'&&c?.outcome==='unreachable'&&who.key==='admin'&&short(v.alternatives)&&v.interestsConsidered===true,'Bij onbereikbaarheid is een directiebesluit met alternatieven en belangenafweging vereist.');
  insert(w.legalReviews,{id:v.id,scope,classification:v.classification,reason:v.reason,consultationId:c?.id??null,conditionsMet:v.conditionsMet===true,interestsConsidered:v.interestsConsidered===true,businessCritical:v.businessCritical===true,alternatives:v.businessCritical===true?v.alternatives:'',actor:who.key,at});
  if(v.businessCritical===true)notice(w,'critical-review-'+v.id,scope.employee,'Bedrijfskritische inzet beoordeeld','De directie heeft een gemotiveerde uitzonderingsbeslissing vastgelegd voor '+scopeDescription(scope)+'.',at);
 }else if(kind==='workforce-vacation-change'){
  planner();const scope=requestedScope(s,v),c=find(w.consultations,v.consultationId);
  check(scope.kind==='vacation'&&c&&same(c.scope,scope)&&!c.disputedAt&&v.demoOnly===true,'Selecteer daadwerkelijk overleg over exact deze vakantieperiode.');
  const result=authorizeVacationChange({employee:scope.employee,vacationId:scope.vacationId,record:{...c,employee:scope.employee,vacationId:scope.vacationId,weightyReason:v.reason,interestsConsidered:v.interestsConsidered,compensation:v.compensation,compensationNote:v.compensationNote},legal:{changePermitted:v.demoOnly===true}});
  check(result.allowed,result.message);
  const vacation=find(w.vacations,scope.vacationId);
  check(!w.vacations.some(x=>x.changes.some(c=>c.id===v.id)),'Vakantiewijziging bestaat al.');
  vacation.changes.push({id:v.id,from:scope.from,to:scope.to,consultationId:c.id,reason:v.reason,compensation:v.compensation,compensationNote:v.compensationNote,actor:who.key,at});
  notice(w,'vacation-change-'+v.id,scope.employee,'Vakantie gewijzigd',scopeDescription(scope)+' · '+v.reason,at);
 }else if(kind==='workforce-notice-read'){
  const n=find(w.notices.filter(n=>n.recipient===who.key),v.id);
  check(n,'Melding niet gevonden.');n.readAt??=at;
 }
 if(kind!=='workforce-profile'&&kind!=='workforce-notice-read')audit(w,{at,actor:who.key,action:kind,target:v.id});
 check(new TextEncoder().encode(JSON.stringify(s)).length<=475000,'De oefenplanning is vol.');
 return s;
}
export function workforceView(state,identity){
 const w=state.workforce;if(!w)return undefined;
 if(identity.role==='planner'&&identity.id==='planner'||identity.role==='admin'&&identity.id==='admin')return {...structuredClone(w),notices:w.notices.filter(n=>n.recipient===identity.id),conflicts:vacationConflicts(state)};
 const employee=identity.employeeId;
 check(person(employee),'Geen bevoegdheid.');
 return {...(w.notificationsVersion?{notificationsVersion:w.notificationsVersion}:{}),profiles:{[employee]:structuredClone(w.profiles[employee]??emptyProfile())},vacations:structuredClone(w.vacations.filter(v=>v.employee===employee)),consultations:structuredClone(w.consultations.filter(c=>c.scope.employee===employee)),legalReviews:[],notices:structuredClone(w.notices.filter(n=>n.recipient===employee)),audit:[],conflicts:vacationConflicts(state).filter(c=>c.employee===employee)};
}
