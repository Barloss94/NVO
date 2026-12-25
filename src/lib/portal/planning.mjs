// Isolated synthetic roster. All changes go through the authenticated demo API.
/** @typedef {{id:string,project:string,number?:string,name:string,zone:string,lat:number,lon:number,instruction:string}} PlanningPost */
/** @typedef {{postId:string,name:string|null,instruction:string|null}} PostOverride */
/** @typedef {{id:string,name:string,active:boolean,createdAt:string|null,updatedAt:string|null}} InhuurPartner */
/** @typedef {{id:string,shift:string,partnerId:string,partner:string,name:string}} ExternalSlot */
export const employees=[...Array.from({length:6},(_,i)=>({id:'m'+(i+1),name:'Oefenmedewerker 0'+(i+1)})),{id:'m7',name:'Oefencoördinator 01'},{id:'m8',name:'Oefencoördinator 02'}];
export const appNames={google:'Google Maps',waze:'Waze',apple:'Apple Kaarten',geo:'Standaard kaartapp (Android)'};
export const initialPlanning=()=>({
 projects:[{id:'p1',name:'Proefevenement Haarlem',sector:'Mobiliteit & Evenementen',briefing:'Fictieve projectbriefing voor de demonstratie.',meeting:{name:'Centraal verzamelpunt',lat:52.38095,lon:4.63985,instruction:'Meld je bij het fictieve verzamelpunt.'}}],
 posts:/** @type {PlanningPost[]} */([{id:'post1',project:'p1',number:'1',name:'01 – Hoofdingang',zone:'noord',lat:52.38095,lon:4.63985,instruction:'Oefeninstructie hoofdingang. Geen echte verkeersinstructie.'},{id:'post2',project:'p1',number:'2',name:'02 – Parkeerterrein',zone:'noord',lat:52.38932,lon:4.65163,instruction:'Oefeninstructie parkeerterrein.'},{id:'post3',project:'p1',number:'3',name:'03 – Kruispunt',zone:'zuid',lat:52.3768,lon:4.6455,instruction:'Oefeninstructie kruispunt.'}]),
 shifts:[{id:'s1',project:'p1',date:'2027-01-15',start:'12:00',end:'22:00',overnight:false,coordinator:'m6',coordinatorException:false,staffingDelegated:false,staffingPermissionAt:/** @type {string|null} */(null),meeting:{name:'Centraal verzamelpunt',lat:52.38095,lon:4.63985,instruction:'Meld je bij het fictieve verzamelpunt.'},status:'published',briefing:'Fictieve dagbriefing.',postIds:['post1','post2','post3'],postSnapshots:/** @type {PlanningPost[]|null} */(null),postOverrides:/** @type {PostOverride[]} */([])}],
 inhuurPartners:/** @type {InhuurPartner[]} */([]),external:/** @type {ExternalSlot[]} */([]),attendance:/** @type {{shift:string,person:string,checkIn:string|null,checkOut:string|null,recordedStart:string|null,recordedEnd:string|null}[]} */([]),attendanceLog:[],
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
const partnerNameKey=name=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('nl-NL');
// Import only historical free-text partners, preserving slot IDs, names and times.
// Legacy names have no known creation time and start inactive until explicitly enabled.
function normalizeInhuur(state){
 state.inhuurPartners??=[];
 for(const slot of state.external){
  if(slot.partnerId)continue;
  const name=typeof slot.partner==='string'&&slot.partner.trim()?slot.partner.trim():'Onbekende oude inhuurpartner';
  let partner=state.inhuurPartners.find(p=>partnerNameKey(p.name)===partnerNameKey(name));
  if(!partner){
   let n=1;while(state.inhuurPartners.some(p=>p.id==='legacy-inhuur-'+n))n++;
   partner={id:'legacy-inhuur-'+n,name,active:false,createdAt:null,updatedAt:null};
   state.inhuurPartners.push(partner);
  }
  slot.partnerId=partner.id;
 }
}
export function externalCounts(state,slots){
 const records=slots.map(slot=>({slot,attendance:attendanceFor(state,slot.shift,slot.id)}));
 const arrived=records.filter(r=>!!r.attendance?.recordedStart).length;
 const departed=records.filter(r=>!!r.attendance?.recordedEnd).length;
 return {records,planned:slots.length,arrived,departed,present:arrived-departed,missing:slots.length-arrived};
}
export function externalGroups(state,shiftId){
 const slots=(state.external??[]).filter(s=>s.shift===shiftId);
 const keys=[...new Set(slots.map(s=>s.partnerId))];
 return keys.map(partnerId=>{
  const group=slots.filter(s=>s.partnerId===partnerId);
  return {partnerId,name:(state.inhuurPartners??[]).find(p=>p.id===partnerId)?.name??group[0].partner,...externalCounts(state,group)};
 });
}
export function externalPartnerHistory(state,partnerId){
 const slots=(state.external??[]).filter(s=>s.partnerId===partnerId);
 const ids=[...new Set(slots.map(s=>s.shift))];
 return ids.map(id=>{
  const shift=lookup(state.shifts,id);
  return {shift,project:shift?lookup(state.projects,shift.project):null,...externalCounts(state,slots.filter(s=>s.shift===id))};
 }).filter(h=>h.shift).sort((a,b)=>(b.shift.date+' '+b.shift.start).localeCompare(a.shift.date+' '+a.shift.start));
}

const canonicalNumber=v=>typeof v==='string'&&/^\d{1,4}$/.test(v)&&Number(v)>0?String(Number(v)):null;
const nextNumber=used=>{let n=1;while(used.has(String(n)))n++;return String(n);};
function normalizePostNumbers(posts){
 const usedByProject=new Map();
 const usedFor=p=>{if(!usedByProject.has(p.project))usedByProject.set(p.project,new Set());return usedByProject.get(p.project);};
 // Reserve existing numbers first. Legacy names with a number keep it where unique.
 for(const p of posts){const n=canonicalNumber(p.number),used=usedFor(p);p.number=n&&!used.has(n)?n:undefined;if(p.number)used.add(p.number);}
 for(const p of posts.filter(p=>!p.number)){
  const used=usedFor(p),n=canonicalNumber(p.name.match(/^(\d{1,4})\s*[–-]\s*/)?.[1]);
  if(n&&!used.has(n)){p.number=n;used.add(n);}
 }
 for(const p of posts.filter(p=>!p.number)){const used=usedFor(p);p.number=nextNumber(used);used.add(p.number);}
}
export function postLabel(post){
 const n=canonicalNumber(post.number);
 const prefix=canonicalNumber(post.name.match(/^(\d{1,4})\s*[–-]\s*/)?.[1]);
 return n&&n!==prefix?n.padStart(2,'0')+' – '+post.name:post.name;
}
const currentPost=(state,shift,id)=>state.posts.find(p=>p.id===id&&p.project===shift.project);
const postRecord=p=>({id:p.id,project:p.project,number:p.number,name:p.name,zone:p.zone,lat:p.lat,lon:p.lon,instruction:p.instruction});
export function shiftBasePosts(state,shift){
 if(!shift)return [];
 // A snapshot is authoritative even when empty: never fall back to another service's posts.
 const source=Array.isArray(shift.postSnapshots)?shift.postSnapshots:state.posts;
 return shift.postIds.map(id=>source.find(p=>p.id===id&&p.project===shift.project)).filter(Boolean);
}
export function shiftPosts(state,shift){
 return shiftBasePosts(state,shift).map(p=>{const override=(shift.postOverrides??[]).find(o=>o.postId===p.id);return {...p,name:override?.name??p.name,instruction:override?.instruction??p.instruction};});
}

export function validMeeting(m){return !!m&&string(m.name)&&Number.isFinite(m.lat)&&m.lat>=50&&m.lat<=54&&Number.isFinite(m.lon)&&m.lon>=2&&m.lon<=8&&text(m.instruction)&&m.instruction.trim().length>0;}
const meetingRecord=m=>({name:m.name.trim(),lat:m.lat,lon:m.lon,instruction:m.instruction.trim()});
// Existing saved exercises cannot be silently assigned a new destination. Keep the
// original synthetic sample only; other old shifts require manual completion.
export function normalizePlanning(previous){
 const state=structuredClone(previous);
 state.external??=[];state.attendance??=[];state.attendanceLog??=[];state.incidents??=[];state.staffingProposals??=[];
 normalizePostNumbers(state.posts);
 normalizeInhuur(state);
 for(const p of state.projects){if(!Object.hasOwn(p,'meeting'))p.meeting=p.id==='p1'&&p.name==='Proefevenement Haarlem'?initialPlanning().projects[0].meeting:null;}
 for(const s of state.shifts){
  s.coordinatorException=Boolean(s.coordinatorException||s.coordinator&&!s.postIds.length);
  if(!Object.hasOwn(s,'meeting'))s.meeting=s.id==='s1'&&s.project==='p1'&&s.date==='2027-01-15'?initialPlanning().shifts[0].meeting:null;
  if(!validMeeting(s.meeting))s.status='draft';
  s.staffingDelegated=s.staffingDelegated===true&&!!s.coordinator&&validMeeting(s.meeting);
  s.staffingPermissionAt??=null;
  s.postOverrides??=[];
  if(s.status==='published'&&!Array.isArray(s.postSnapshots))s.postSnapshots=shiftBasePosts(state,s).map(postRecord);
  else if(!Array.isArray(s.postSnapshots))s.postSnapshots=null;

 }
 return state;
}
function assignmentFits(state,shift,a){
 const all=shiftPosts(state,shift);
 return a.postIds.every(p=>all.some(x=>x.id===p))&&a.employee!==shift.coordinator&&(
 a.mode==='central'?a.postIds.length===0:
 a.mode==='pending'?all.length>0&&!!shift.coordinator&&a.postIds.length===0:
 a.mode==='fixed'?a.postIds.length>0:
 a.mode==='flex'?all.length>0:
 a.mode==='restricted'?all.some(p=>p.zone===a.zone)&&a.postIds.every(p=>all.some(x=>x.id===p&&x.zone===a.zone)):false);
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
 const all=shiftPosts(state,shift);
 return all.filter(p=>assignment.mode==='flex'||assignment.mode==='restricted'&&p.zone===assignment.zone||assignment.mode==='fixed'&&assignment.postIds.includes(p.id));
}
export function employeeView(state,employee,supervise=true){
 return state.shifts.filter(s=>s.status==='published'&&validMeeting(s.meeting)&&(s.coordinator===employee||state.assignments.some(a=>a.shift===s.id&&a.employee===employee))).map(s=>{
 const a=state.assignments.find(a=>a.shift===s.id&&a.employee===employee);
 const posts=supervise&&s.coordinator===employee?shiftPosts(state,s):a?postScope(state,a):[];
 const project=lookup(state.projects,s.project);
 return {shift:s,project,assignment:a??null,posts,documents:[{id:'project-'+project.id,title:'Projectbriefing',text:project.briefing},{id:'shift-'+s.id,title:'Dagbriefing',text:s.briefing},...posts.map(p=>({id:'instruction-'+p.id,title:'Postinstructie '+postLabel(p),text:p.instruction}))].filter(d=>d.text?.trim())};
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
  check(!s.workforce&&actor==='planner'&&shift?.coordinator&&validMeeting(shift.meeting)&&typeof v.enabled==='boolean','Alleen de planner kan toestemming geven voor een dienst met coördinator.');
  shift.staffingDelegated=v.enabled;shift.staffingPermissionAt=at;
  if(!v.enabled)withdraw(shift.id,'Toestemming ingetrokken door planner.');
 }else if(kind==='staffing-proposal'){
  const shift=lookup(s.shifts,v.shift);
  check(actor==='coordinator'&&shift&&(s.workforce||shift.staffingDelegated===true)&&shift.coordinator===command.coordinator&&validMeeting(shift.meeting),'Geen toestemming voor personeelsplanning van deze dienst.');
  check(['assignment','unassign'].includes(v.action)&&v.assignment&&id(v.assignment.id)&&v.assignment.shift===shift.id,'Ongeldig personeelsvoorstel.');
  check(!lookup(s.staffingProposals,v.id)&&s.staffingProposals.length<300,'Voorstel bestaat al of maximum bereikt.');
  const old=lookup(s.assignments,v.assignment.id);
  check(!old||old.shift===shift.id,'Inzet hoort bij een andere dienst.');
  check(v.action!=='unassign'||old,'Inzet niet gevonden.');
  // Validate exactly as a planner would, without applying the change to the roster.
  let assignment;
  if(s.workforce){
   // A proposal cannot reveal another person's roster, availability or qualification.
   // Only validate the shape and own-service post choices; planner validates on approval.
   const a=v.assignment;
   if(v.action==='unassign'){check(old,'Inzet niet gevonden.');assignment=assignmentSnapshot(old);}
   else{
    check(member(a.employee)&&a.employee!==shift.coordinator&&Array.isArray(a.postIds)&&unique(a.postIds)&&assignmentFits(s,shift,a)&&(!old||old.employee===a.employee),'Ongeldig voorstel voor eigen dienst.');
    assignment=assignmentSnapshot({...a,zone:a.mode==='restricted'?a.zone:''});
   }
  }else{
   const preview=applyPlanning(s,{actor:'planner',kind:v.action,value:v.action==='unassign'?{id:v.assignment.id}:v.assignment},serverNow);
   assignment=assignmentSnapshot(v.action==='unassign'?old:lookup(preview.assignments,v.assignment.id));
  }
  check(!sameAssignment(assignment,old)||v.action==='unassign','Er is niets gewijzigd.');
  check(!s.staffingProposals.some(r=>r.shift===shift.id&&r.status==='pending'&&r.assignment.employee===assignment.employee),'Voor deze medewerker staat al een voorstel open.');
  s.staffingProposals.push({id:v.id,shift:shift.id,requester:shift.coordinator,action:v.action,assignment,base:assignmentSnapshot(old),status:'pending',createdAt:at,reviewedAt:null,reviewedBy:null,note:''});
 }else if(kind==='staffing-review'){
  const proposal=lookup(s.staffingProposals,v.id);
  check(actor==='planner'&&proposal?.status==='pending'&&['approve','reject'].includes(v.decision)&&text(v.note??'',300),'Alleen de planner kan een openstaand voorstel beoordelen.');
  if(v.decision==='approve'){
   const shift=lookup(s.shifts,proposal.shift);
   check(shift&&(s.workforce||shift.staffingDelegated===true)&&shift.coordinator===proposal.requester&&validMeeting(shift.meeting),'Toestemming niet meer geldig.');
   check(sameAssignment(lookup(s.assignments,proposal.assignment.id),proposal.base),'De inzet is intussen gewijzigd. Wijs het voorstel af en laat een nieuw voorstel maken.');
   // Revalidate all service, assignment, attendance and overlap rules at approval.
   const approved=applyPlanning(s,{actor:'planner',kind:proposal.action,value:proposal.action==='unassign'?{id:proposal.assignment.id}:proposal.assignment},serverNow);
   s.assignments=approved.assignments;
  }
  Object.assign(proposal,{status:v.decision==='approve'?'approved':'rejected',reviewedAt:at,reviewedBy:reviewActor,note:(v.note??'').trim()});
 }else if(kind==='external-partner'){
  check(actor==='planner'&&string(v.name)&&typeof v.active==='boolean','Alleen de planner kan een fictieve inhuurpartner beheren.');
  const old=lookup(s.inhuurPartners,v.id),name=v.name.trim();
  check(!s.inhuurPartners.some(p=>p.id!==v.id&&partnerNameKey(p.name)===partnerNameKey(name)),'Deze inhuurpartner bestaat al.');
  upsert(s.inhuurPartners,{id:v.id,name,active:v.active,createdAt:old?old.createdAt:at,updatedAt:at},200);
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
   const partner=lookup(s.inhuurPartners,v.partnerId),count=v.count===undefined?1:v.count;
   check(actor==='planner'&&partner?.active===true,'Kies als planner een actieve fictieve inhuurpartner uit het register.');
   check(Number.isSafeInteger(count)&&count>=1&&count<=200&&s.external.length+count<=200,'Ongeldig aantal of maximum aantal oefeninhuurplaatsen bereikt.');
   const ids=Array.from({length:count},(_,i)=>i===0?v.id:v.id+'-'+(i+1));
   check(ids.every(key=>id(key)&&!member(key)&&!lookup(s.external,key)),'Inhuurplaats bestaat al of heeft een ongeldig ID.');
   s.external.push(...ids.map(key=>({id:key,shift:shift.id,partnerId:partner.id,partner:partner.name,name:''})));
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
  const used=new Set(s.posts.filter(p=>p.project===v.project&&p.id!==v.id).map(p=>p.number));
  const supplied=v.number===undefined?null:canonicalNumber(v.number);
  check(v.number===undefined||supplied,'Kies een geldig postnummer.');
  check(!old||!supplied||supplied===old.number,'Het postnummer van een bestaande post blijft gelijk.');
  const number=old?.number??supplied??nextNumber(used);
  check(!used.has(number),'Dit postnummer bestaat al binnen het project.');
  upsert(s.posts,{id:v.id,project:v.project,number,name:v.name.trim(),zone:v.zone,lat:v.lat,lon:v.lon,instruction:v.instruction},100);
 }else if(kind==='shift-post'){
  const shift=lookup(s.shifts,v.id),post=shift&&currentPost(s,shift,v.postId);
  check(actor==='planner'&&shift&&post&&shift.postIds.includes(v.postId),'Alleen de planner kan een actieve post binnen deze dienst aanpassen.');
  check((v.name===null||string(v.name))&&(v.instruction===null||text(v.instruction))&&(v.refreshBase===undefined||typeof v.refreshBase==='boolean'),'Controleer de dienstspecifieke postnaam en instructie.');
  check(shiftBasePosts(s,shift).some(p=>p.id===v.postId),'Postgegevens ontbreken voor deze dienst.');
  if(v.refreshBase){
   check(shift.status==='published'&&Array.isArray(shift.postSnapshots),'Een conceptdienst gebruikt al de actuele standaardpost.');
   shift.postSnapshots=shift.postSnapshots.map(p=>p.id===v.postId?postRecord(post):p);
  }
  shift.postOverrides=shift.postOverrides.filter(o=>o.postId!==v.postId);
  if(v.name!==null||v.instruction!==null)shift.postOverrides.push({postId:v.postId,name:v.name===null?null:v.name.trim(),instruction:v.instruction});
  check(s.assignments.filter(a=>a.shift===shift.id).every(a=>assignmentFits(s,shift,a)),'Pas eerst de bestaande toewijzingen aan.');
 }else if(kind==='shift'){
  check(actor==='planner'&&lookup(s.projects,v.project)&&date(v.date)&&time(v.start)&&time(v.end)&&v.start!==v.end&&typeof v.overnight==='boolean'&&(v.overnight?v.end<v.start:v.end>v.start)&&(v.coordinator===''||member(v.coordinator))&&text(v.briefing)&&validMeeting(v.meeting)&&Array.isArray(v.postIds)&&unique(v.postIds)&&v.postIds.every(p=>lookup(s.posts,p)?.project===v.project),'Controleer dienst, tijden, meldlocatie en meldinstructies.');
  check(!v.coordinator||v.postIds.length>0||v.coordinatorException===true,'Vink de uitzondering aan voor een coördinator zonder posten.');
  const old=lookup(s.shifts,v.id);check(!old||old.project===v.project,'Een dienst kan niet naar een ander project worden verplaatst.');
  check(!old||old.coordinator===v.coordinator||!attendanceFor(s,old.id,old.coordinator),'Coördinator met registratie kan niet worden vervangen.');
  const postSnapshots=old?.status==='published'?v.postIds.map(id=>postRecord(old.postSnapshots?.find(p=>p.id===id)??currentPost(s,v,id))):null;
  const postOverrides=(old?.postOverrides??[]).filter(o=>v.postIds.includes(o.postId));
  const next={id:v.id,project:v.project,date:v.date,start:v.start,end:v.end,overnight:v.overnight,coordinator:v.coordinator,staffingDelegated:!!old?.staffingDelegated&&old.coordinator===v.coordinator,staffingPermissionAt:old?.coordinator===v.coordinator?old?.staffingPermissionAt??null:null,coordinatorException:!!v.coordinator&&!v.postIds.length&&v.coordinatorException===true,meeting:meetingRecord(v.meeting),status:old?.status??'draft',briefing:v.briefing,postIds:[...v.postIds],postSnapshots,postOverrides};
  check(s.assignments.filter(a=>a.shift===v.id).every(a=>assignmentFits(s,next,a)),'Pas eerst bestaande toewijzingen aan.');
  if(old&&old.coordinator!==v.coordinator)withdraw(old.id,'Coördinator van dienst gewijzigd.');
  upsert(s.shifts,next,100);
 }else if(kind==='publish'){
  check(actor==='planner'&&lookup(s.shifts,v.id),'Dienst niet gevonden.');
  const target=lookup(s.shifts,v.id);
  check(validMeeting(target.meeting),'Vul eerst de meldlocatie en meldinstructies in.');
  check(s.assignments.filter(a=>a.shift===target.id).every(a=>assignmentFits(s,target,a)),'Controleer de toewijzingen.');
  if(target.status!=='published')target.postSnapshots=shiftBasePosts(s,target).map(postRecord);
  target.status='published';
 }else if(kind==='assignment'){
  const shift=lookup(s.shifts,v.shift),old=lookup(s.assignments,v.id);
  check(shift&&member(v.employee)&&v.employee!==shift.coordinator&&['central','fixed','pending','flex','restricted'].includes(v.mode)&&Array.isArray(v.postIds)&&unique(v.postIds)&&v.postIds.every(p=>shift.postIds.includes(p))&&(v.mode!=='fixed'||v.postIds.length>0)&&(v.mode!=='pending'||v.postIds.length===0)&&(v.mode!=='restricted'||['noord','zuid','overig'].includes(v.zone)&&v.postIds.every(p=>shiftPosts(s,shift).some(x=>x.id===p&&x.zone===v.zone))),'Controleer medewerker en posttoewijzing.');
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
 const active=shift?shiftPosts(state,shift):[];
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
 if(['post','flex','pakket'].includes(kind))for(const p of active.filter(p=>kind!=='post'||p.id===postId))if(p.instruction.trim())add('Postinstructie – '+postLabel(p),p.instruction,{...p,name:postLabel(p)});
 return {title:{project:'Projectinstructie',dienst:'Dienstinstructie',post:'Postinstructie',flex:'Flexinstructies',pakket:'Compleet instructiepakket'}[kind],project:project.name,shift:kind==='project'?null:{date:shift.date,start:shift.start,end:shift.end,overnight:shift.overnight},blocks};
}
