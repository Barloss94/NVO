// A02: isolated exercise data. Function eligibility never grants global portal rights.
export const functionLabels=Object.freeze({traffic:'Verkeersregelaar',coordinator:'Coördinator',planner:'Planner',management:'Management (directie)',brl:'BRL (toekomst)'});
export const activeFunctions=Object.freeze(['traffic','coordinator','planner','management']);
const member=id=>/^m[1-8]$/.test(id??'');
const check=(condition,message)=>{if(!condition)throw Error(message);};
const manager=c=>c.actor==='planner'&&c.reviewerId==='admin';
const planner=c=>c.actor==='planner'&&['admin','planner'].includes(c.reviewerId);
const key=(shift,employee)=>shift+':'+employee;
const lookup=(list,id)=>list.find(x=>x.id===id);
const validDate=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const nextDay=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const unique=a=>new Set(a).size===a.length;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const deploymentCommands=Object.freeze(['function-profile','function-requirements','function-assignment']);
export function initialDeployment(){
 return {profiles:Object.fromEntries(Array.from({length:8},(_,i)=>['m'+(i+1),{functions:i>=6?['traffic','coordinator']:['traffic'],validThrough:{traffic:null,...(i>=6?{coordinator:null}:{})},revision:0}])),requirements:{},allocations:{},history:[]};
}
const defaultAllocation=(lead)=>({primary:lead?'coordinator':'traffic',additional:[]});
function people(state,shift){
 return [...(shift.coordinator?[{employee:shift.coordinator,lead:true,mode:'central',assignmentId:null}]:[]),...state.assignments.filter(a=>a.shift===shift.id).map(a=>({employee:a.employee,lead:false,mode:a.mode,assignmentId:a.id}))];
}
function append(d,record){check(d.history.length<1500,'De proeffunctiehistorie is vol.');d.history.push(record);}
export function normalizeDeployment(state){
 const d=state.deployment;if(!d)return state;
 // Historical roster entries remain intact, explicitly identified as imported.
 for(const shift of state.shifts){
  for(const p of people(state,shift)){
   const k=key(shift.id,p.employee);
   if(!d.allocations[k])d.allocations[k]={shift:shift.id,employee:p.employee,...defaultAllocation(p.lead),legacy:true};
  }
 }
 return state;
}
export function allocationFor(state,shift,employee){
 const s=typeof shift==='string'?lookup(state.shifts,shift):shift;
 if(!s)return null;
 return state.deployment?.allocations[key(s.id,employee)]??(people(state,s).some(p=>p.employee===employee)?{shift:s.id,employee,...defaultAllocation(s.coordinator===employee),legacy:true}:null);
}
export function eligibility(state,employee,fn,shift){
 const profile=state.deployment?.profiles[employee];
 if(!profile||!activeFunctions.includes(fn)||!profile.functions.includes(fn))return false;
 const end=shift?.overnight?nextDay(shift.date):shift?.date;
 const valid=role=>profile.functions.includes(role)&&Object.hasOwn(profile.validThrough,role)&&(profile.validThrough[role]===null||typeof end==='string'&&profile.validThrough[role]>=end);
 return valid(fn)&&(fn!=='coordinator'||valid('traffic'));
}
const roles=a=>[a.primary,...a.additional];
function selection(value,lead){
 const primary=value?.primary,additional=value?.additional;
 check(activeFunctions.includes(primary)&&Array.isArray(additional)&&additional.every(f=>activeFunctions.includes(f))&&unique([primary,...additional]),'Kies één primaire en eventueel aanvullende actieve inzetfuncties.');
 check(lead?primary==='coordinator'&&!additional.includes('coordinator'):primary!=='coordinator'&&!additional.includes('coordinator'),'Een coördinator moet via de coördinatorplaats van de dienst worden toegewezen.');
 return {primary,additional:[...additional].sort()};
}
function validateAllocation(state,shift,p,a){
 check(roles(a).every(f=>eligibility(state,p.employee,f,shift)),'Medewerker heeft voor deze dienst geen geldige fictieve functiebevoegdheid.');
 check(p.lead||p.mode==='central'||roles(a).includes('traffic'),'Postinzet vereist de functie verkeersregelaar; kies anders centrale inzet.');
}
function size(state){check(new TextEncoder().encode(JSON.stringify(state)).length<=475000,'De oefenplanning is vol.');}
export function applyDeploymentCommand(previous,command,now=new Date()){
 const s=normalizeDeployment(structuredClone(previous)),d=s.deployment,v=command.value,at=new Date(now).toISOString();
 check(d&&v&&deploymentCommands.includes(command.kind),'Deze proefmodule is niet actief.');
 if(command.kind==='function-profile'){
  check(manager(command)&&member(v.id),'Alleen hoofdbeheerder/directie beheert fictieve functiebevoegdheden.');
  check(Array.isArray(v.functions)&&unique(v.functions)&&v.functions.every(f=>Object.hasOwn(functionLabels,f)),'Ongeldige inzetfuncties.');
  const functions=[...v.functions];if(functions.includes('coordinator')&&!functions.includes('traffic'))functions.push('traffic');
  const validThrough={};
  for(const f of functions.filter(f=>activeFunctions.includes(f))){
   const date=v.validThrough?.[f];check(date===null||validDate(date),'Vul per actieve functie een geldige fictieve einddatum of onbeperkt in.');
   validThrough[f]=date;
  }
  const old=d.profiles[v.id],record={functions: functions.sort(),validThrough,revision:(old?.revision??0)+1};
  d.profiles[v.id]=record;append(d,{at,actor:command.reviewerId,action:'profile',employee:v.id,before:old??null,after:record});
 }else if(command.kind==='function-requirements'){
  check(planner(command)&&lookup(s.shifts,v.id)&&v.counts&&typeof v.counts==='object','Alleen planner stelt de functiebezetting vast.');
  check(Object.keys(v.counts).every(f=>activeFunctions.includes(f)),'BRL is nog niet inzetbaar.');
  const counts=Object.fromEntries(activeFunctions.map(f=>[f,v.counts[f]??0]));
  check(Object.values(counts).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100)&&counts.coordinator<=1,'Kies geldige aantallen; één coördinatorplaats per dienst in deze proef.');
  const old=d.requirements[v.id]??null;d.requirements[v.id]=counts;append(d,{at,actor:command.reviewerId,action:'requirements',shift:v.id,before:old,after:counts});
 }else{
  check(planner(command)&&member(v.employee),'Alleen planner bepaalt de personeelsinzetfuncties.');
  const shift=lookup(s.shifts,v.id),p=shift&&people(s,shift).find(p=>p.employee===v.employee);
  check(shift&&p,'Medewerker is niet toegewezen aan deze dienst.');
  const a=selection(v,p.lead);validateAllocation(s,shift,p,a);
  const k=key(shift.id,p.employee),old=d.allocations[k],record={shift:shift.id,employee:p.employee,...a,legacy:false};
  check(!s.attendance.some(r=>r.shift===shift.id&&r.person===p.employee),'Functiehistorie van iemand met tijdregistratie kan niet worden gewijzigd.');
  d.allocations[k]=record;append(d,{at,actor:command.reviewerId,action:'assignment',shift:shift.id,employee:p.employee,before:old,after:record});
 }
 size(s);return s;
}
export function enforceDeploymentTransition(before,after,command,now=new Date()){
 const d=after.deployment;if(!d)return;
 const at=new Date(now).toISOString();
 for(const shift of after.shifts){
  const old=lookup(before.shifts,shift.id),oldPeople=old?people(before,old):[],current=people(after,shift);
  const changed=old&&(!same([old.date,old.start,old.end,old.overnight,old.project,old.meeting],[shift.date,shift.start,shift.end,shift.overnight,shift.project,shift.meeting])||old.status!==shift.status&&shift.status==='published');
  for(const p of current){
   const k=key(shift.id,p.employee),prior=oldPeople.find(person=>person.employee===p.employee),previous=d.allocations[k];
   const fresh=!prior||prior.lead!==p.lead||prior.assignmentId!==p.assignmentId;
   const supplied=command.kind==='assignment'&&command.value.id===p.assignmentId&&planner(command)&&Object.hasOwn(command.value,'functions');
   const a=supplied?selection(command.value.functions,p.lead):fresh?defaultAllocation(p.lead):previous??defaultAllocation(p.lead);
   if(fresh||supplied||changed||planner(command)&&prior?.mode!==p.mode)validateAllocation(after,shift,p,a);
   if(command.actor==='coordinator'&&prior?.mode!==p.mode)check(p.mode==='central'||roles(a).includes('traffic'),'Postinzet vereist een toegewezen verkeersregelaarsfunctie.');
   if(fresh||supplied){
    const value={shift:shift.id,employee:p.employee,primary:a.primary,additional:a.additional,legacy:false};
    if(supplied&&previous&&!same(roles(previous),roles(value)))check(!after.attendance.some(r=>r.shift===shift.id&&r.person===p.employee),'Functiehistorie met tijdregistratie kan niet worden gewijzigd.');
    d.allocations[k]=value;
    if(!same(previous,value))append(d,{at,actor:command.reviewerId??'planner',action:'assignment',shift:shift.id,employee:p.employee,before:previous??null,after:value});
   }
  }
  for(const p of oldPeople.filter(p=>!current.some(c=>c.employee===p.employee))){
   const k=key(shift.id,p.employee),previous=d.allocations[k];
   if(previous){delete d.allocations[k];append(d,{at,actor:command.reviewerId??'planner',action:'removed',shift:shift.id,employee:p.employee,before:previous,after:null});}
  }
 }
 size(after);
}
export function deploymentCounts(state,shift){
 const counts=Object.fromEntries(activeFunctions.map(f=>[f,{required:state.deployment?.requirements[shift.id]?.[f]??0,assigned:0,open:0}]));
 const assigned=people(state,shift);
 for(const p of assigned)for(const f of roles(allocationFor(state,shift,p.employee)))if(counts[f])counts[f].assigned++;
 for(const f of activeFunctions)counts[f].open=Math.max(0,counts[f].required-counts[f].assigned);
 return {uniquePeople:assigned.length,counts,configured:!!state.deployment?.requirements[shift.id]};
}
export function deploymentConflicts(state){
 return state.shifts.flatMap(s=>people(state,s).filter(p=>{try{validateAllocation(state,s,p,allocationFor(state,s,p.employee));return false;}catch{return true;}}).map(p=>({shift:s.id,employee:p.employee})));
}
export function deploymentView(state,identity,visible){
 const d=state.deployment;if(!d)return undefined;
 if(identity.role==='planner'||identity.role==='admin')return {...structuredClone(d),conflicts:deploymentConflicts(state)};
 const person=identity.employeeId,ids=new Set(visible.shifts.map(s=>s.id));
 const ownLead=new Set(visible.shifts.filter(s=>s.coordinator===person).map(s=>s.id));
 return structuredClone({profiles:{[person]:d.profiles[person]},requirements:Object.fromEntries(Object.entries(d.requirements).filter(([id])=>ownLead.has(id))),allocations:Object.fromEntries(Object.entries(d.allocations).filter(([,a])=>ids.has(a.shift)&&(a.employee===person||ownLead.has(a.shift)))),history:[],conflicts:deploymentConflicts(state).filter(c=>c.employee===person&&ids.has(c.shift))});
}
