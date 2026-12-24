// Isolated synthetic roster. All changes go through the authenticated demo API.
export const employees=[...Array.from({length:6},(_,i)=>({id:'m'+(i+1),name:'Oefenmedewerker 0'+(i+1)})),{id:'m7',name:'Oefencoördinator 01'},{id:'m8',name:'Oefencoördinator 02'}];
export const appNames={google:'Google Maps',waze:'Waze',apple:'Apple Kaarten',geo:'Standaard kaartapp (Android)'};
export const initialPlanning=()=>({
 projects:[{id:'p1',name:'Proefevenement Haarlem',sector:'Mobiliteit & Evenementen',briefing:'Fictieve projectbriefing voor de demonstratie.',meeting:{name:'Centraal verzamelpunt',lat:52.38095,lon:4.63985,instruction:'Meld je bij het fictieve verzamelpunt.'}}],
 posts:[{id:'post1',project:'p1',name:'01 – Hoofdingang',zone:'noord',lat:52.38095,lon:4.63985,instruction:'Oefeninstructie hoofdingang. Geen echte verkeersinstructie.'},{id:'post2',project:'p1',name:'02 – Parkeerterrein',zone:'noord',lat:52.38932,lon:4.65163,instruction:'Oefeninstructie parkeerterrein.'},{id:'post3',project:'p1',name:'03 – Kruispunt',zone:'zuid',lat:52.3768,lon:4.6455,instruction:'Oefeninstructie kruispunt.'}],
 shifts:[{id:'s1',project:'p1',date:'2027-01-15',start:'12:00',end:'22:00',overnight:false,coordinator:'m6',coordinatorException:false,staffingDelegated:false,staffingPermissionAt:/** @type {string|null} */(null),meeting:{name:'Centraal verzamelpunt',lat:52.38095,lon:4.63985,instruction:'Meld je bij het fictieve verzamelpunt.'},status:'published',briefing:'Fictieve dagbriefing.',postIds:['post1','post2','post3']}],
 external:/** @type {{id:string,shift:string,partner:string,name:string}[]} */([]),attendance:/** @type {{shift:string,person:string,checkIn:string|null,checkOut:string|null,recordedStart:string|null,recordedEnd:string|null}[]} */([]),attendanceLog:[],
 staffingProposals:/** @type {{id:string,shift:string,requester:string,action:'assignment'|'unassign',assignment:{id:string,shift:string,employee:string,mode:string,postIds:string[],zone:string},base:{id:string,shift:string,employee:string,mode:string,postIds:string[],zone:string}|null,status:'pending'|'approved'|'rejected'|'withdrawn',createdAt:string,reviewedAt:string|null,reviewedBy:string|null,note:string}[]} */([]),
 incidents:/** @type {{id:string,shift:string,project:string,reporter:string,category:string,description:string,measures:string,location:string,followUp:boolean,occurred:string,createdAt:string}[]} */([]),
 assignments:[{id:'a1',shift:'s1',employee:'m1',mode:'fixed',postIds:['post1'],zone:''},{id:'a2',shift:'s1',employee:'m2',mode:'pending',postIds:[],zone:''},{id:'a3',shift:'s1',employee:'m3',mode:'flex',postIds:[],zone:''},{id:'a4',shift:'s1',employee:'m4',mode:'restricted',postIds:[],zone:'noord'}]
});
const check=(condition,message)=>{if(!condition)throw Error(message);};
const string=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v);
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,60}$/.test(v);
const member=v=>employees.some(e=>e.id===v);
const unique=a=>new Set(a).size===a.length;
const text=(v,max=1500)=>typeof v==='string'&&v.length<=max&&!v.includes('\0');
const time=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const date=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const lookup=(list,key)=>list.find(x=>x.id===key);
const assignmentSnapshot=a=>a?{id:a.id,shift:a.shift,employee:a.employee,mode:a.mode,postIds:[...a.postIds],zone:a.zone}:null;
const sameAssignment=(a,b)=>JSON.stringify(assignmentSnapshot(a))===JSON.stringify(assignmentSnapshot(b));
export function validMeeting(m){return !!m&&string(m.name)&&Number.isFinite(m.lat)&&m.lat>=50&&m.lat<=54&&Number.isFinite(m.lon)&&m.lon>=2&&m.lon<=8&&text(m.instruction)&&m.instruction.trim().length>0;}
const meetingRecord=m=>({name:m.name.trim(),lat:m.lat,lon:m.lon,instruction:m.instruction.trim()});
// Existing saved exercises cannot be silently assigned a new destination. Keep the
// original synthetic sample only; other old shifts require manual completion.
export function normalizePlanning(previous){
 const state=structuredClone(previous);
 state.external??=[];state.attendance??=[];state.attendanceLog??=[];state.incidents??=[];state.staffingProposals??=[];
 for(const p of state.projects){if(!Object.hasOwn(p,'meeting'))p.meeting=p.id==='p1'&&p.name==='Proefevenement Haarlem'?initialPlanning().projects[0].meeting:null;}
 for(const s of state.shifts){
  s.coordinatorException=Boolean(s.coordinatorException||s.coordinator&&!s.postIds.length);
  if(!Object.hasOwn(s,'meeting'))s.meeting=s.id==='s1'&&s.project==='p1'&&s.date==='2027-01-15'?initialPlanning().shifts[0].meeting:null;
  if(!validMeeting(s.meeting))s.status='draft';
  s.staffingDelegated=s.staffingDelegated===true&&!!s.coordinator&&validMeeting(s.meeting);
  s.staffingPermissionAt??=null;
 }
 return state;
}
function assignmentFits(state,shift,a){
 return a.postIds.every(p=>shift.postIds.includes(p))&&a.employee!==shift.coordinator&&(
 a.mode==='central'?a.postIds.length===0:
 a.mode==='pending'?shift.postIds.length>0&&!!shift.coordinator&&a.postIds.length===0:
 a.mode==='fixed'?a.postIds.length>0:
 a.mode==='flex'?shift.postIds.length>0:
 a.mode==='restricted'?shift.postIds.some(p=>lookup(state.posts,p)?.zone===a.zone)&&a.postIds.every(p=>lookup(state.posts,p)?.zone===a.zone):false);
}

const interval=s=>[Date.parse(s.date+'T'+s.start+':00Z'),Date.parse(s.date+'T'+s.end+':00Z')+(s.overnight?86400000:0)];
function assertNoConflicts(state){
 const byEmployee=new Map();
 for(const shift of state.shifts){
  const people=[shift.coordinator,...state.assignments.filter(a=>a.shift===shift.id).map(a=>a.employee)];
  const [start,end]=interval(shift);
  for(const person of people.filter(Boolean)){
   const spans=byEmployee.get(person)??[];
   check(!spans.some(([a,b])=>start<b&&a<end),'Medewerker of coördinator is al ingepland tijdens deze dienst.');
   spans.push([start,end]);byEmployee.set(person,spans);
  }
 }
}
export function postScope(state,assignment){
 const shift=lookup(state.shifts,assignment.shift);if(!shift)return [];
 const all=state.posts.filter(p=>p.project===shift.project&&shift.postIds.includes(p.id));
 return all.filter(p=>assignment.mode==='flex'||assignment.mode==='restricted'&&p.zone===assignment.zone||assignment.mode==='fixed'&&assignment.postIds.includes(p.id));
}
export function employeeView(state,employee,supervise=true){
 return state.shifts.filter(s=>s.status==='published'&&validMeeting(s.meeting)&&(s.coordinator===employee||state.assignments.some(a=>a.shift===s.id&&a.employee===employee))).map(s=>{
 const a=state.assignments.find(a=>a.shift===s.id&&a.employee===employee);
 const posts=supervise&&s.coordinator===employee?state.posts.filter(p=>p.project===s.project&&s.postIds.includes(p.id)):a?postScope(state,a):[];
 const project=lookup(state.projects,s.project);
 return {shift:s,project,assignment:a??null,posts,documents:[{id:'project-'+project.id,title:'Projectbriefing',text:project.briefing},{id:'shift-'+s.id,title:'Dagbriefing',text:s.briefing},...posts.map(p=>({id:'instruction-'+p.id,title:'Postinstructie '+p.name,text:p.instruction}))].filter(d=>d.text?.trim())};
 });
}
export function linksForPost(p){
 check(Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180,'Ongeldige locatie.');
 const coordinates=p.lat.toFixed(5)+','+p.lon.toFixed(5),q=encodeURIComponent(coordinates);
 return {coordinates,google:'https://www.google.com/maps/dir/?api=1&destination='+q+'&travelmode=driving',waze:'https://waze.com/ul?ll='+q+'&navigate=yes',apple:'https://maps.apple.com/directions?destination='+q+'&mode=driving',geo:'geo:'+coordinates};
}
// The API supplies its server clock. Demo identities are intentionally simulated.
export function attendanceFor(state,shift,person){
 return state.attendance?.find(a=>a.shift===shift&&a.person===person)??null;
}
export function localAttendanceTime(value){
 check(typeof value==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(value)&&date(value.slice(0,10))&&time(value.slice(11)),'Vul een geldige datum en tijd in.');
 const base=Date.parse(value+':00Z'),fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const matches=[1,2].map(h=>new Date(base-h*3600000)).filter(d=>fmt.format(d).replace(' ','T')===value);
 check(matches.length===1,'Deze tijd is door de zomertijdwisseling niet eenduidig. Kies een andere tijd.');
 return matches[0].toISOString();
}
export function applyPlanning(state,command,serverNow=new Date()){
 check(command&&typeof command==='object','Ongeldige wijziging.');
 const s=normalizePlanning(state),{kind,actor,value:v}=command;
 check(['planner','coordinator','employee'].includes(actor)&&v&&typeof v==='object'&&id(v.id),'Ongeldige wijziging.');
 check(actor!=='employee'||kind==='check-in'||kind==='check-out'||kind==='incident','Geen bevoegdheid.');
 const upsert=(list,record,limit)=>{const index=list.findIndex(x=>x.id===record.id);if(index>=0)list[index]=record;else{check(list.length<limit,'Maximum oefenitems bereikt.');list.push(record);}};
 const reviewActor=command.reviewerId==='admin'?'admin':'planner',at=new Date(serverNow).toISOString();
 const withdraw=(shift,note)=>{for(const r of s.staffingProposals.filter(r=>r.shift===shift&&r.status==='pending'))Object.assign(r,{status:'withdrawn',reviewedAt:at,reviewedBy:reviewActor,note});};
 if(kind==='staffing-permission'){
  const shift=lookup(s.shifts,v.id);
  check(actor==='planner'&&shift?.coordinator&&validMeeting(shift.meeting)&&typeof v.enabled==='boolean','Alleen de planner kan toestemming geven voor een dienst met coördinator.');
  shift.staffingDelegated=v.enabled;shift.staffingPermissionAt=at;
  if(!v.enabled)withdraw(shift.id,'Toestemming ingetrokken door planner.');
 }else if(kind==='staffing-proposal'){
  const shift=lookup(s.shifts,v.shift);
  check(actor==='coordinator'&&shift?.staffingDelegated===true&&shift.coordinator===command.coordinator&&validMeeting(shift.meeting),'Geen toestemming voor personeelsplanning van deze dienst.');
  check(['assignment','unassign'].includes(v.action)&&v.assignment&&id(v.assignment.id)&&v.assignment.shift===shift.id,'Ongeldig personeelsvoorstel.');
  check(!lookup(s.staffingProposals,v.id)&&s.staffingProposals.length<300,'Voorstel bestaat al of maximum bereikt.');
  const old=lookup(s.assignments,v.assignment.id);
  check(!old||old.shift===shift.id,'Inzet hoort bij een andere dienst.');
  check(v.action!=='unassign'||old,'Inzet niet gevonden.');
  // Validate exactly as a planner would, without applying the change to the roster.
  const preview=applyPlanning(s,{actor:'planner',kind:v.action,value:v.action==='unassign'?{id:v.assignment.id}:v.assignment},serverNow);
  const assignment=assignmentSnapshot(v.action==='unassign'?old:lookup(preview.assignments,v.assignment.id));
  check(!sameAssignment(assignment,old)||v.action==='unassign','Er is niets gewijzigd.');
  check(!s.staffingProposals.some(r=>r.shift===shift.id&&r.status==='pending'&&r.assignment.employee===assignment.employee),'Voor deze medewerker staat al een voorstel open.');
  s.staffingProposals.push({id:v.id,shift:shift.id,requester:shift.coordinator,action:v.action,assignment,base:assignmentSnapshot(old),status:'pending',createdAt:at,reviewedAt:null,reviewedBy:null,note:''});
 }else if(kind==='staffing-review'){
  const proposal=lookup(s.staffingProposals,v.id);
  check(actor==='planner'&&proposal?.status==='pending'&&['approve','reject'].includes(v.decision)&&text(v.note??'',300),'Alleen de planner kan een openstaand voorstel beoordelen.');
  if(v.decision==='approve'){
   const shift=lookup(s.shifts,proposal.shift);
   check(shift?.staffingDelegated===true&&shift.coordinator===proposal.requester&&validMeeting(shift.meeting),'Toestemming niet meer geldig.');
   check(sameAssignment(lookup(s.assignments,proposal.assignment.id),proposal.base),'De inzet is intussen gewijzigd. Wijs het voorstel af en laat een nieuw voorstel maken.');
   // Revalidate all service, assignment, attendance and overlap rules at approval.
   const approved=applyPlanning(s,{actor:'planner',kind:proposal.action,value:proposal.action==='unassign'?{id:proposal.assignment.id}:proposal.assignment},serverNow);
   s.assignments=approved.assignments;
  }
  Object.assign(proposal,{status:v.decision==='approve'?'approved':'rejected',reviewedAt:at,reviewedBy:reviewActor,note:(v.note??'').trim()});
 }else if(kind==='incident'){
  const shift=lookup(s.shifts,v.shift);
  const reporter=actor==='coordinator'?command.coordinator:command.employee;
  check(['employee','coordinator'].includes(actor)&&member(reporter)&&shift?.status==='published'&&(shift.coordinator===reporter||s.assignments.some(a=>a.shift===shift.id&&a.employee===reporter)),'Geen toegang tot deze dienst.');
  check(!s.incidents.some(i=>i.id===v.id)&&s.incidents.length<200,'Incident bestaat al of maximum bereikt.');
  check(['veiligheid','verkeer','agressie','schade','overig'].includes(v.category)&&text(v.description,4000)&&v.description.trim()&&text(v.measures,2000)&&text(v.location,300)&&typeof v.followUp==='boolean','Controleer de incidentmelding.');
  const occurred=localAttendanceTime(v.occurred);
  check(Date.parse(occurred)<=new Date(serverNow).getTime(),'Incidenttijd ligt in de toekomst.');
  s.incidents.push({id:v.id,shift:shift.id,project:shift.project,reporter,category:v.category,description:v.description.trim(),measures:v.measures.trim(),location:v.location.trim(),followUp:v.followUp,occurred,createdAt:new Date(serverNow).toISOString()});
 }else if(['check-in','check-out','attendance','external','external-remove'].includes(kind)){
  const shift=lookup(s.shifts,v.shift);
  check(shift,'Dienst niet gevonden.');
  const at=new Date(serverNow).toISOString();
  const coordinator=actor==='coordinator'&&!!shift.coordinator&&shift.coordinator===command.coordinator;
  const supervisor=actor==='planner'||coordinator;
  const log=(person,action,before,after,reason='')=>{
   check(s.attendanceLog.length<1500,'Maximum aantal proefregistraties bereikt.');
   s.attendanceLog.push({shift:shift.id,person,action,actor,identity:actor==='employee'?command.employee:actor==='coordinator'?command.coordinator:'planner',at,before,after,reason});
  };
  if(kind==='external'){
   check(actor==='planner'&&string(v.partner)&&!member(v.id)&&!lookup(s.external,v.id),'Alleen de planner kan een fictieve inhuurplaats toevoegen.');
   check(s.external.length<200,'Maximum aantal inhuurplaatsen bereikt.');
   s.external.push({id:v.id,shift:shift.id,partner:v.partner.trim(),name:''});
  }else if(kind==='external-remove'){
   const slot=lookup(s.external,v.id);
   check(actor==='planner'&&slot?.shift===shift.id&&!attendanceFor(s,shift.id,slot.id),'Inhuur met aanwezigheidsregistratie kan niet worden verwijderd.');
   s.external=s.external.filter(x=>x.id!==v.id);
  }else{
   check(shift.status==='published','De dienst is nog niet vrijgegeven.');
   const external=lookup(s.external,v.id);
   const internal=member(v.id)&&(shift.coordinator===v.id||s.assignments.some(a=>a.shift===shift.id&&a.employee===v.id));
   check(internal||external?.shift===shift.id,'Persoon is niet ingepland voor deze dienst.');
   const oldName=external?.name;
   const old=attendanceFor(s,shift.id,v.id),record={shift:shift.id,person:v.id,checkIn:null,checkOut:null,recordedStart:null,recordedEnd:null,...old};
   if(kind==='check-in'||kind==='check-out'){
    check(actor==='employee'&&internal&&command.employee===v.id,'Je kunt uitsluitend jezelf in- of uitchecken.');
    if(kind==='check-in'){check(!record.checkIn,'Je bent al ingecheckt.');record.checkIn=at;}
    else{check(record.checkIn&&!record.checkOut&&at>=record.checkIn,'Check eerst in; dubbel uitchecken is niet mogelijk.');record.checkOut=at;}
   }else{
    check(supervisor,'Geen toegang tot aanwezigheidsregistratie van deze dienst.');
    check(['recordedStart','recordedEnd','checkIn','checkOut'].includes(v.field),'Ongeldige tijdregistratie.');
    check(external?['recordedStart','recordedEnd'].includes(v.field):v.field!=='recordedStart','Ongeldige registratie voor dit type medewerker.');
    check(!external||string(v.name),'Vul de volledige naam van de fictieve inhuurmedewerker in.');
    const correcting=!!record[v.field]||v.field==='checkIn'||v.field==='checkOut'||!!external?.name&&external.name!==v.name?.trim();
    check(!correcting||string(v.reason,300),'Geef een reden voor de correctie.');
    check(v.reason===undefined||v.reason===''||string(v.reason,300),'Ongeldige reden.');
    const when=v.now===true?at:localAttendanceTime(v.localTime);
    check(when<=at,'Een daadwerkelijke tijd kan niet in de toekomst liggen.');
    record[v.field]=when;
    if(external)external.name=v.name.trim();
   }
   check(!record.checkOut||record.checkIn&&record.checkOut>=record.checkIn,'Uitchecktijd ligt vóór de check-in.');
   check(!record.recordedEnd||!external||record.recordedStart&&record.recordedEnd>=record.recordedStart,'Registreer eerst de aankomst; eindtijd ligt niet vóór aankomst.');
   log(v.id,kind==='attendance'?v.field:kind,old?{...old,...(external?{name:oldName}:{})}:null,{...record,...(external?{name:external.name}:{})},typeof v.reason==='string'&&v.reason.length<=300?v.reason:'');
   s.attendance=s.attendance.filter(a=>a.shift!==shift.id||a.person!==v.id);s.attendance.push(record);
  }
 }else if(kind==='project'){
  check(actor==='planner'&&string(v.name)&&['Bouw & Infra','Mobiliteit & Evenementen'].includes(v.sector)&&text(v.briefing)&&(!v.meeting||validMeeting(v.meeting)),'Controleer projectgegevens en standaardmeldlocatie.');
  upsert(s.projects,{id:v.id,name:v.name.trim(),sector:v.sector,briefing:v.briefing,meeting:v.meeting?meetingRecord(v.meeting):null},20);
 }else if(kind==='post'){
  check(actor==='planner'&&lookup(s.projects,v.project)&&string(v.name)&&['noord','zuid','overig'].includes(v.zone)&&text(v.instruction)&&Number.isFinite(v.lat)&&v.lat>=50&&v.lat<=54&&Number.isFinite(v.lon)&&v.lon>=2&&v.lon<=8,'Controleer post en coördinaten (Nederland/België).');
  const old=lookup(s.posts,v.id);
  check(!old||old.project===v.project,'Een post kan niet naar een ander project worden verplaatst.');
  upsert(s.posts,{id:v.id,project:v.project,name:v.name.trim(),zone:v.zone,lat:v.lat,lon:v.lon,instruction:v.instruction},100);
 }else if(kind==='shift'){
  check(actor==='planner'&&lookup(s.projects,v.project)&&date(v.date)&&time(v.start)&&time(v.end)&&v.start!==v.end&&typeof v.overnight==='boolean'&&(v.overnight?v.end<v.start:v.end>v.start)&&(v.coordinator===''||member(v.coordinator))&&text(v.briefing)&&validMeeting(v.meeting)&&Array.isArray(v.postIds)&&unique(v.postIds)&&v.postIds.every(p=>lookup(s.posts,p)?.project===v.project),'Controleer dienst, tijden, meldlocatie en meldinstructies.');
  check(!v.coordinator||v.postIds.length>0||v.coordinatorException===true,'Vink de uitzondering aan voor een coördinator zonder posten.');
  const old=lookup(s.shifts,v.id);check(!old||old.project===v.project,'Een dienst kan niet naar een ander project worden verplaatst.');
  check(!old||old.coordinator===v.coordinator||!attendanceFor(s,old.id,old.coordinator),'Coördinator met registratie kan niet worden vervangen.');
  check(s.assignments.filter(a=>a.shift===v.id).every(a=>assignmentFits(s,v,a)),'Pas eerst bestaande toewijzingen aan.');
  if(old&&old.coordinator!==v.coordinator)withdraw(old.id,'Coördinator van dienst gewijzigd.');
  upsert(s.shifts,{id:v.id,project:v.project,date:v.date,start:v.start,end:v.end,overnight:v.overnight,coordinator:v.coordinator,staffingDelegated:!!old?.staffingDelegated&&old.coordinator===v.coordinator,staffingPermissionAt:old?.coordinator===v.coordinator?old?.staffingPermissionAt??null:null,coordinatorException:!!v.coordinator&&!v.postIds.length&&v.coordinatorException===true,meeting:meetingRecord(v.meeting),status:old?.status??'draft',briefing:v.briefing,postIds:[...v.postIds]},100);
 }else if(kind==='publish'){
  check(actor==='planner'&&lookup(s.shifts,v.id),'Dienst niet gevonden.');
  const target=lookup(s.shifts,v.id);
  check(validMeeting(target.meeting),'Vul eerst de meldlocatie en meldinstructies in.');
  check(s.assignments.filter(a=>a.shift===target.id).every(a=>assignmentFits(s,target,a)),'Controleer de toewijzingen.');
  target.status='published';
 }else if(kind==='assignment'){
  const shift=lookup(s.shifts,v.shift),old=lookup(s.assignments,v.id);
  check(shift&&member(v.employee)&&v.employee!==shift.coordinator&&['central','fixed','pending','flex','restricted'].includes(v.mode)&&Array.isArray(v.postIds)&&unique(v.postIds)&&v.postIds.every(p=>shift.postIds.includes(p))&&(v.mode!=='fixed'||v.postIds.length>0)&&(v.mode!=='pending'||v.postIds.length===0)&&(v.mode!=='restricted'||['noord','zuid','overig'].includes(v.zone)&&v.postIds.every(p=>lookup(s.posts,p)?.zone===v.zone)),'Controleer medewerker en posttoewijzing.');
  check(assignmentFits(s,shift,v),'Kies een geldige inzet; uitgestelde posttoewijzing vereist posten en een coördinator.');
  check(!old||old.shift===v.shift&&old.employee===v.employee,'Inzet kan niet worden verplaatst.');
  check(!s.assignments.some(a=>a.id!==v.id&&a.shift===v.shift&&a.employee===v.employee),'Medewerker is al ingepland.');
  if(actor==='coordinator')check(shift.status==='published'&&!!shift.coordinator&&shift.coordinator===command.coordinator&&old&&(old.mode==='pending'&&v.mode==='fixed'||old.mode==='fixed'&&v.mode==='fixed'||old.mode==='flex'&&v.mode==='flex'||old.mode==='restricted'&&v.mode==='restricted'&&old.zone===v.zone),'Coördinator mag uitsluitend posten binnen eigen vrijgegeven dienst toewijzen.');
  upsert(s.assignments,{id:v.id,shift:v.shift,employee:v.employee,mode:v.mode,postIds:[...v.postIds],zone:v.mode==='restricted'?v.zone:''},500);
 }else if(kind==='unassign'){
  const a=lookup(s.assignments,v.id);check(actor==='planner'&&a,'Inzet niet gevonden.');check(!attendanceFor(s,a.shift,a.employee),'Inzet met aanwezigheidsregistratie kan niet worden verwijderd.');s.assignments=s.assignments.filter(a=>a.id!==v.id);
 }else throw Error('Onbekende wijziging.');
 if(kind==='post')check(s.assignments.filter(a=>lookup(s.shifts,a.shift)?.postIds.includes(v.id)).every(a=>assignmentFits(s,lookup(s.shifts,a.shift),a)), 'Pas eerst de bestaande posttoewijzingen aan.');
 assertNoConflicts(s);
 check(new TextEncoder().encode(JSON.stringify(s)).length<=475000,'De oefenplanning is vol.');
 return s;
}

// Export only explicitly requested, published synthetic instruction records.
// The coordinator's simulated identity is checked against the selected shift.
export function instructionExport(previous,{actor,coordinator,kind,shiftId,projectId,postId}={}){
 const state=normalizePlanning(previous);
 check(['planner','coordinator'].includes(actor),'Geen exportbevoegdheid.');
 check(['project','dienst','post','flex','pakket'].includes(kind),'Onbekende instructie.');
 if(actor==='coordinator')check(kind==='post'||kind==='flex','Alleen post- en flexinstructies zijn beschikbaar.');
 const shift=lookup(state.shifts,shiftId);
 const project=lookup(state.projects,kind==='project'?projectId:shift?.project);
 check(project,'Project niet gevonden.');
 if(kind!=='project'){
  check(shift?.status==='published'&&validMeeting(shift.meeting),'Geef de dienst eerst vrij.');
  if(actor==='coordinator')check(!!shift.coordinator&&shift.coordinator===coordinator,'Geen toegang tot deze dienst.');
 }
 const active=shift?state.posts.filter(p=>p.project===shift.project&&shift.postIds.includes(p.id)):[];
 if(kind==='post')check(active.some(p=>p.id===postId&&p.instruction.trim()),'Kies een post met een instructie.');
 if(kind==='flex')check(active.some(p=>p.instruction.trim()),'Geen postinstructies beschikbaar.');
 if(kind==='project')check(project.briefing?.trim(),'Geen projectinstructie ingevuld.');
 const blocks=[];
 const add=(title,text,location)=>{if(text?.trim()||location)blocks.push({title,text:text??'',...(location?{location:{name:location.name,lat:location.lat,lon:location.lon}}:{})});};
 if(kind==='project'||kind==='pakket')add('Projectinstructie',project.briefing);
 if(kind==='dienst'||kind==='pakket'){
  add('Meldlocatie en meldinstructies',shift.meeting.instruction,shift.meeting);
  add('Dagbriefing',shift.briefing);
 }
 if(['post','flex','pakket'].includes(kind))for(const p of active.filter(p=>kind!=='post'||p.id===postId))if(p.instruction.trim())add('Postinstructie – '+p.name,p.instruction,p);
 return {title:{project:'Projectinstructie',dienst:'Dienstinstructie',post:'Postinstructie',flex:'Flexinstructies',pakket:'Compleet instructiepakket'}[kind],project:project.name,shift:kind==='project'?null:{date:shift.date,start:shift.start,end:shift.end,overnight:shift.overnight},blocks};
}
