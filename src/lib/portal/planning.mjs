// Isolated synthetic roster. All changes go through the authenticated demo API.
export const employees=Array.from({length:6},(_,i)=>({id:'m'+(i+1),name:'Oefenmedewerker 0'+(i+1)}));
export const appNames={google:'Google Maps',waze:'Waze',apple:'Apple Kaarten',geo:'Standaard kaartapp (Android)'};
export const initialPlanning=()=>({
 projects:[{id:'p1',name:'Proefevenement Haarlem',sector:'Mobiliteit & Evenementen',briefing:'Fictieve projectbriefing voor de demonstratie.'}],
 posts:[{id:'post1',project:'p1',name:'01 – Hoofdingang',zone:'noord',lat:52.38095,lon:4.63985,instruction:'Oefeninstructie hoofdingang. Geen echte verkeersinstructie.'},{id:'post2',project:'p1',name:'02 – Parkeerterrein',zone:'noord',lat:52.38932,lon:4.65163,instruction:'Oefeninstructie parkeerterrein.'},{id:'post3',project:'p1',name:'03 – Kruispunt',zone:'zuid',lat:52.3768,lon:4.6455,instruction:'Oefeninstructie kruispunt.'}],
 shifts:[{id:'s1',project:'p1',date:'2027-01-15',start:'12:00',end:'22:00',overnight:false,coordinator:'m6',status:'published',briefing:'Fictieve dagbriefing.',postIds:['post1','post2','post3']}],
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
const interval=s=>[Date.parse(s.date+'T'+s.start+':00Z'),Date.parse(s.date+'T'+s.end+':00Z')+(s.overnight?86400000:0)];
function assertNoConflicts(state){
 const byEmployee=new Map();
 for(const shift of state.shifts){
  const people=[shift.coordinator,...state.assignments.filter(a=>a.shift===shift.id).map(a=>a.employee)];
  const [start,end]=interval(shift);
  for(const person of people){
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
export function employeeView(state,employee){
 return state.shifts.filter(s=>s.status==='published'&&(s.coordinator===employee||state.assignments.some(a=>a.shift===s.id&&a.employee===employee))).map(s=>{
 const a=state.assignments.find(a=>a.shift===s.id&&a.employee===employee);
 const posts=s.coordinator===employee?state.posts.filter(p=>p.project===s.project&&s.postIds.includes(p.id)):a?postScope(state,a):[];
 const project=lookup(state.projects,s.project);
 return {shift:s,project,assignment:a??null,posts,documents:[{id:'project-'+project.id,title:'Projectbriefing',text:project.briefing},{id:'shift-'+s.id,title:'Dagbriefing',text:s.briefing},...posts.map(p=>({id:'instruction-'+p.id,title:'Postinstructie '+p.name,text:p.instruction}))]};
 });
}
export function linksForPost(p){
 check(Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180,'Ongeldige locatie.');
 const coordinates=p.lat.toFixed(5)+','+p.lon.toFixed(5),q=encodeURIComponent(coordinates);
 return {coordinates,google:'https://www.google.com/maps/dir/?api=1&destination='+q+'&travelmode=driving',waze:'https://waze.com/ul?ll='+q+'&navigate=yes',apple:'https://maps.apple.com/directions?destination='+q+'&mode=driving',geo:'geo:'+coordinates};
}
export function applyPlanning(state,command){
 check(command&&typeof command==='object','Ongeldige wijziging.');
 const s=structuredClone(state),{kind,actor,value:v}=command;
 check(['planner','coordinator'].includes(actor)&&v&&typeof v==='object'&&id(v.id),'Ongeldige wijziging.');
 const upsert=(list,record,limit)=>{const index=list.findIndex(x=>x.id===record.id);if(index>=0)list[index]=record;else{check(list.length<limit,'Maximum oefenitems bereikt.');list.push(record);}};
 if(kind==='project'){
  check(actor==='planner'&&string(v.name)&&['Bouw & Infra','Mobiliteit & Evenementen'].includes(v.sector)&&text(v.briefing),'Controleer projectgegevens.');
  upsert(s.projects,{id:v.id,name:v.name.trim(),sector:v.sector,briefing:v.briefing},20);
 }else if(kind==='post'){
  check(actor==='planner'&&lookup(s.projects,v.project)&&string(v.name)&&['noord','zuid','overig'].includes(v.zone)&&text(v.instruction)&&Number.isFinite(v.lat)&&v.lat>=50&&v.lat<=54&&Number.isFinite(v.lon)&&v.lon>=2&&v.lon<=8,'Controleer post en coördinaten (Nederland/België).');
  const old=lookup(s.posts,v.id);
  check(!old||old.project===v.project,'Een post kan niet naar een ander project worden verplaatst.');
  upsert(s.posts,{id:v.id,project:v.project,name:v.name.trim(),zone:v.zone,lat:v.lat,lon:v.lon,instruction:v.instruction},100);
 }else if(kind==='shift'){
  check(actor==='planner'&&lookup(s.projects,v.project)&&date(v.date)&&time(v.start)&&time(v.end)&&v.start!==v.end&&typeof v.overnight==='boolean'&&(v.overnight?v.end<v.start:v.end>v.start)&&member(v.coordinator)&&text(v.briefing)&&Array.isArray(v.postIds)&&unique(v.postIds)&&v.postIds.every(p=>lookup(s.posts,p)?.project===v.project),'Controleer dienst, tijden en posten.');
  const old=lookup(s.shifts,v.id);check(!old||old.project===v.project,'Een dienst kan niet naar een ander project worden verplaatst.');
  check(s.assignments.filter(a=>a.shift===v.id).every(a=>a.postIds.every(p=>v.postIds.includes(p))&&a.employee!==v.coordinator),'Pas eerst bestaande toewijzingen aan.');
  upsert(s.shifts,{id:v.id,project:v.project,date:v.date,start:v.start,end:v.end,overnight:v.overnight,coordinator:v.coordinator,status:old?.status??'draft',briefing:v.briefing,postIds:[...v.postIds]},100);
 }else if(kind==='publish'){
  check(actor==='planner'&&lookup(s.shifts,v.id),'Dienst niet gevonden.');
  lookup(s.shifts,v.id).status='published';
 }else if(kind==='assignment'){
  const shift=lookup(s.shifts,v.shift),old=lookup(s.assignments,v.id);
  check(shift&&member(v.employee)&&v.employee!==shift.coordinator&&['fixed','pending','flex','restricted'].includes(v.mode)&&Array.isArray(v.postIds)&&unique(v.postIds)&&v.postIds.every(p=>shift.postIds.includes(p))&&(v.mode!=='fixed'||v.postIds.length>0)&&(v.mode!=='pending'||v.postIds.length===0)&&(v.mode!=='restricted'||['noord','zuid','overig'].includes(v.zone)&&v.postIds.every(p=>lookup(s.posts,p)?.zone===v.zone)),'Controleer medewerker en posttoewijzing.');
  check(!old||old.shift===v.shift&&old.employee===v.employee,'Inzet kan niet worden verplaatst.');
  check(!s.assignments.some(a=>a.id!==v.id&&a.shift===v.shift&&a.employee===v.employee),'Medewerker is al ingepland.');
  if(actor==='coordinator')check(shift.status==='published'&&shift.coordinator===command.coordinator&&old&&(old.mode==='pending'&&v.mode==='fixed'||old.mode==='fixed'&&v.mode==='fixed'||old.mode==='flex'&&v.mode==='flex'||old.mode==='restricted'&&v.mode==='restricted'&&old.zone===v.zone),'Coördinator mag uitsluitend posten binnen eigen vrijgegeven dienst toewijzen.');
  upsert(s.assignments,{id:v.id,shift:v.shift,employee:v.employee,mode:v.mode,postIds:[...v.postIds],zone:v.mode==='restricted'?v.zone:''},500);
 }else if(kind==='unassign'){
  check(actor==='planner'&&lookup(s.assignments,v.id),'Inzet niet gevonden.');s.assignments=s.assignments.filter(a=>a.id!==v.id);
 }else throw Error('Onbekende wijziging.');
 assertNoConflicts(s);
 return s;
}
