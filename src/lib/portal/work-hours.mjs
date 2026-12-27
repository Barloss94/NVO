// A05a: reversible exercise-only work hours and contract estimates.
// No payroll decisions or legal authorization may be derived from this data.
import {localAttendanceTime,attendanceFor} from './planning.mjs';
const DAY=86400000,MIN=60000,check=(c,m)=>{if(!c)throw Error(m);};
const member=v=>/^m[1-8]$/.test(v??'');
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,60}$/.test(v);
const validDate=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const dayAt=at=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
const localInstant=v=>Date.parse(localAttendanceTime(v));
const midnight=d=>{const utc=Date.parse(d+'T00:00:00Z');return [1,2].map(h=>utc-h*3600000).find(at=>dayAt(at)===d&&new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(at))==='00:00');};
const finite=n=>Number.isFinite(n);
const planner=c=>c.actor==='planner'&&['admin','planner'].includes(c.reviewerId);
const admin=c=>planner(c)&&c.reviewerId==='admin';
const note=v=>typeof v==='string'&&v.trim().length>0&&v.length<=500&&!v.includes('\0');
const key=(shift,employee)=>shift+':'+employee;
const lookup=(list,id)=>list.find(x=>x.id===id);
const paymentModes=['unknown','paid','unpaid'];
const assigned=(state,s,employee)=>s.coordinator===employee||state.assignments.some(a=>a.shift===s.id&&a.employee===employee);
const signature=s=>JSON.stringify([s.date,s.start,s.end,s.overnight]);
const fingerprint=a=>JSON.stringify([a?.checkIn??null,a?.checkOut??null,a?.recordedStart??null,a?.recordedEnd??null]);
const leaveActive=(state,employee,date)=>!!state.workforce?.vacations.some(v=>v.employee===employee&&v.status==='established'&&v.from<=date&&v.to>=date&&!v.changes.some(c=>c.from<=date&&c.to>=date));
export const hoursCommands=Object.freeze(['hours-contract','hours-contract-end','hours-contract-break-payment','hours-plan-breaks','hours-actual','hours-leave']);
export const initialHours=()=>({contracts:[],plannedBreaks:{},actual:{},leave:{},audit:[]});
export function shiftInterval(s){return [localInstant(s.date+'T'+s.start),localInstant((s.overnight?addDays(s.date,1):s.date)+'T'+s.end)];}
export function contractPeriod(date,unit){
 check(validDate(date)&&['week','month','year'].includes(unit),'Kies een geldige contractperiode.');
 const d=new Date(date+'T00:00:00Z'),y=date.slice(0,4),m=date.slice(5,7);
 const from=unit==='week'?addDays(date,-((d.getUTCDay()+6)%7)):unit==='month'?y+'-'+m+'-01':y+'-01-01';
 const to=unit==='week'?addDays(from,7):unit==='month'?new Date(Date.UTC(+y,+m,1)).toISOString().slice(0,10):String(+y+1)+'-01-01';
 return {from,to,unit,days:(Date.parse(to)-Date.parse(from))/DAY};
}
// NVO pays by civil Dutch dates: 21st inclusive to next 21st exclusive.
export function payrollPeriod(date){
 check(validDate(date),'Kies een geldige verloningsperiode.');
 const d=new Date(date+'T00:00:00Z'),y=d.getUTCFullYear(),m=d.getUTCMonth()-(d.getUTCDate()<21?1:0);
 const from=new Date(Date.UTC(y,m,21)).toISOString().slice(0,10),to=new Date(Date.UTC(y,m+1,21)).toISOString().slice(0,10);
 return {from,to,unit:'payroll',days:(Date.parse(to)-Date.parse(from))/DAY};
}
export function contractOn(state,employee,date){return state.hours?.contracts.find(c=>c.employee===employee&&c.from<=date&&(!c.through||c.through>=date))??null;}
export function contractTarget(state,employee,period){
 let known=0,missingDays=0;
 for(let d=period.from;d<period.to;d=addDays(d,1)){
  const c=validDate(d)?contractOn(state,employee,d):null;
  if(!c)missingDays++;
  else known+=c.minutes/(period.unit==='payroll'&&c.unit==='month'?payrollPeriod(d).days:contractPeriod(d,c.unit).days);
 }
 known=Math.round(known*1e8)/1e8;
 return {target:missingDays?null:known,known,missingDays};
}
function breaksIn(v,start,end){
 check(Array.isArray(v)&&v.length<=20,'Leg de pauzes afzonderlijk vast.');
 const ranges=v.map(b=>[localInstant(b.from),localInstant(b.to)]).sort((a,b)=>a[0]-b[0]);
 check(ranges.every(([a,b],i)=>a>=start&&b<=end&&a<b&&(!i||a>=ranges[i-1][1])),'Pauzes moeten binnen de dienst vallen en mogen niet overlappen.');
 return ranges.map(([a,b])=>({from:new Date(a).toISOString(),to:new Date(b).toISOString()}));
}
function netSegments(start,end,breaks=[]){
 if(!finite(start)||!finite(end)||end<=start)return [];
 let cursor=start,result=[];
 for(const b of breaks){
  const a=Math.max(start,Date.parse(b.from)),z=Math.min(end,Date.parse(b.to));
  if(z<=a)continue;
  if(a>cursor)result.push([cursor,a]);cursor=Math.max(cursor,z);
 }
 if(cursor<end)result.push([cursor,end]);return result;
}
const duration=segments=>segments.reduce((n,[a,b])=>n+Math.max(0,b-a)/MIN,0);
function union(segments){const result=[];for(const [a,b] of [...segments].sort((x,y)=>x[0]-y[0])){const prev=result.at(-1);if(prev&&a<=prev[1])prev[1]=Math.max(prev[1],b);else result.push([a,b]);}return result;}
function subtract(segments,covered){let result=segments;for(const [a,b] of covered)result=result.flatMap(([x,y])=>b<=x||a>=y?[[x,y]]:[...(x<a?[[x,a]]:[]),...(b<y?[[b,y]]:[])]);return result;}
// Apply the policy effective on each Amsterdam calendar day, including overnight services.
function paymentSegments(state,employee,gross,work){
 const paid=[...work],unknown=[];
 for(const [a,b] of subtract(gross,work)){
  for(let x=a;x<b;){
   const date=dayAt(x),y=Math.min(b,midnight(addDays(date,1)));
   const mode=contractOn(state,employee,date)?.breakPayment;
   if(mode==='paid')paid.push([x,y]);else if(mode!=='unpaid')unknown.push([x,y]);
   x=y;
  }
 }
 return {paid,unknown};
}
const categories=()=>({confirmed:[],estimated:[],planned:[],draft:[]});
function aggregate(ranges){
 const confirmed=union(ranges.confirmed),estimated=subtract(union(ranges.estimated),confirmed);
 const worked=union([...confirmed,...estimated]),planned=subtract(union(ranges.planned),worked);
 return {confirmed:duration(confirmed),estimated:duration(estimated),planned:duration(planned),draft:duration(subtract(union(ranges.draft),worked)),total:duration([...worked,...planned])};
}
const clip=(segments,from,to)=>segments.map(([a,b])=>[Math.max(a,from),Math.min(b,to)]).filter(([a,b])=>b>a);
function audit(h,record){check(h.audit.length<1500,'De oefenurenhistorie is vol.');h.audit.push(record);}
export function applyHoursCommand(previous,command,now=new Date()){
 const s=structuredClone(previous),h=s.hours,v=command.value,at=new Date(now).toISOString();
 check(h&&v&&id(v.id)&&hoursCommands.includes(command.kind),'Deze proefmodule is niet actief.');
 if(command.kind==='hours-contract'){
  check(admin(command)&&member(v.employee)&&validDate(v.from)&&(v.through===null||validDate(v.through)&&v.through>=v.from)&&['week','month','year'].includes(v.unit)&&['fixed','on-call'].includes(v.kind)&&Number.isSafeInteger(v.minutes)&&v.minutes>=0&&v.minutes<=({week:3600,month:16000,year:190000})[v.unit]&&(v.breakPayment===undefined||paymentModes.includes(v.breakPayment))&&note(v.reason),'Alleen hoofdbeheerder/directie beheert geldige fictieve contractgegevens.');
  check(!lookup(h.contracts,v.id)&&h.contracts.length<300,'Contractrecord bestaat al of maximum bereikt.');
  const old=h.contracts.find(c=>c.employee===v.employee&&!c.through&&c.from<v.from);
  if(old&&v.closePrevious===true){const before={...old};old.through=addDays(v.from,-1);audit(h,{at,actor:command.reviewerId,action:'contract-end',before,after:{...old},reason:v.reason});}
  check(!h.contracts.some(c=>c.employee===v.employee&&c.from<=(v.through??'2099-12-31')&&v.from<=(c.through??'2099-12-31')),'Contractperiodes mogen niet overlappen. Sluit zo nodig het vorige open contract af.');
  const record={id:v.id,employee:v.employee,from:v.from,through:v.through,unit:v.unit,kind:v.kind,minutes:v.minutes,breakPayment:v.breakPayment??'unknown'};h.contracts.push(record);
  audit(h,{at,actor:command.reviewerId,action:'contract',before:null,after:{...record},reason:v.reason});
 }else if(command.kind==='hours-contract-end'){
  const c=lookup(h.contracts,v.id);
  check(admin(command)&&c&&validDate(v.through)&&v.through>=c.from&&(!c.through||v.through<=c.through)&&note(v.reason),'Sluit als hoofdbeheerder een geldige bestaande contractperiode af.');
  const before={...c};c.through=v.through;audit(h,{at,actor:command.reviewerId,action:'contract-end',before,after:{...c},reason:v.reason});
 }else if(command.kind==='hours-contract-break-payment'){
  const c=lookup(h.contracts,v.id);
  check(admin(command)&&c&&paymentModes.includes(v.breakPayment)&&note(v.reason),'Alleen hoofdbeheerder/directie mag de pauzebetaling van deze contractperiode corrigeren.');
  const before={...c};c.breakPayment=v.breakPayment;audit(h,{at,actor:command.reviewerId,action:'contract-break-payment',before,after:{...c},reason:v.reason});
 }else if(command.kind==='hours-leave'){
  check(planner(command)&&member(v.employee)&&validDate(v.date)&&leaveActive(s,v.employee,v.date)&&Number.isSafeInteger(v.minutes)&&v.minutes>=0&&v.minutes<=1440&&note(v.reason),'Vul bevestigde verlofuren in voor een vastgestelde vakantiedag.');
  const k=key(v.date,v.employee),before=h.leave[k]??null,record={employee:v.employee,date:v.date,minutes:v.minutes,...(h.complianceVersion?{statutoryCredit:v.statutoryCredit===true}:{}),at,actor:command.reviewerId,reason:v.reason};h.leave[k]=record;
  audit(h,{at,actor:command.reviewerId,action:'leave',before,after:record,reason:v.reason});
 }else{
  const shift=lookup(s.shifts,v.id);
  check(planner(command)&&shift&&member(v.employee)&&assigned(s,shift,v.employee)&&note(v.reason),'Alleen de planner registreert uren voor toegewezen eigen personeel.');
  const k=key(shift.id,v.employee);
  if(command.kind==='hours-plan-breaks'){
   const [start,end]=shiftInterval(shift);check(end>start&&end>+new Date(now),'Plan pauzes uitsluitend voor een nog niet afgelopen dienst.');
   const breaks=breaksIn(v.breaks,start,end),before=h.plannedBreaks[k]??null,record={shift:shift.id,employee:v.employee,scope:signature(shift),breaks,at,actor:command.reviewerId,reason:v.reason};h.plannedBreaks[k]=record;
   audit(h,{at,actor:command.reviewerId,action:'planned-breaks',before,after:record,reason:v.reason});
  }else{
   const start=localInstant(v.start),end=localInstant(v.end);
   check(shift.status==='published'&&end>start&&end<=+new Date(now)&&end-start<=2*DAY,'Bevestig uitsluitend daadwerkelijk afgesloten gewerkte tijden (geen toekomst).');
   const breaks=breaksIn(v.breaks,start,end),before=h.actual[k]??null;
   const record={shift:shift.id,employee:v.employee,start:new Date(start).toISOString(),end:new Date(end).toISOString(),breaks,attendance:fingerprint(attendanceFor(s,shift.id,v.employee)),at,actor:command.reviewerId,reason:v.reason};
   check(!Object.values(h.actual).some(a=>a.employee===v.employee&&a.shift!==shift.id&&Date.parse(a.start)<end&&start<Date.parse(a.end)),'Bevestigde werktijden overlappen een andere dienst.');
   h.actual[k]=record;audit(h,{at,actor:command.reviewerId,action:'confirmed-work',before,after:record,reason:v.reason});
  }
 }
 check(new TextEncoder().encode(JSON.stringify(s)).length<=475000,'De oefenplanning is vol.');
 return s;
}
export function hoursSummary(state,employee,date,selection='contract',now=new Date(state.hours?.asOf??Date.now())){
 const contract=contractOn(state,employee,date);
 const period=selection==='payroll'?payrollPeriod(date):contractPeriod(date,selection==='contract'?contract?.unit??'week':selection);
 const target=contractTarget(state,employee,period),from=midnight(period.from),to=midnight(period.to),current=+new Date(now),h=state.hours;
 let confirmed=0,estimated=0,planned=0,draft=0,unknown=0,leave=0,leaveDays=0,leaveUnconfirmed=0;
 const rows=[],issues=[],ranges=categories(),serviceRanges=categories(),paidRanges=categories(),unresolved=categories();
 const issue=(s,message)=>{issues.push({shift:s.id,message});};
 for(const shift of state.shifts.filter(s=>assigned(state,s,employee))){
  let start,end;try{[start,end]=shiftInterval(shift);if(end<=start)throw Error();}catch{if(shift.date>=period.from&&shift.date<period.to){unknown++;issue(shift,'Diensttijd is niet eenduidig (zomertijd of ongeldige tijd).');}continue;}
  const a=attendanceFor(state,shift.id,employee),record=h?.actual[key(shift.id,employee)],plan=h?.plannedBreaks[key(shift.id,employee)];
  const atStart=Date.parse(a?.checkIn??''),atEnd=Date.parse(a?.checkOut??''),rs=Date.parse(record?.start??''),re=Date.parse(record?.end??'');
  if(!(end>from&&start<to)&&!(finite(rs)&&finite(re)&&re>from&&rs<to)&&!(finite(atStart)&&atStart<to&&(finite(atEnd)?atEnd:Math.min(current,end))>from))continue;
  const row={shift:shift.id,date:shift.date,project:state.projects.find(p=>p.id===shift.project)?.name??'Project',confirmed:0,estimated:0,planned:0,serviceMinutes:0,paidMinutes:0,paidUnknown:0,unknown:false,source:''};
  const add=(category,segments,grossSegments=segments)=>{
   const clipped=clip(segments,from,to),gross=clip(grossSegments,from,to);
   const payment=paymentSegments(state,employee,gross,clipped);
   row[category]+=duration(clipped);
   row.serviceMinutes+=duration(gross);
   row.paidMinutes+=duration(payment.paid);
   row.paidUnknown+=duration(payment.unknown);
   for(const [target,intervals] of [[ranges,clipped],[serviceRanges,gross],[paidRanges,payment.paid],[unresolved,payment.unknown]]){
    target[category].push(...intervals);if(category==='planned'&&shift.status==='draft')target.draft.push(...intervals);
   }
  };
  const missing=message=>{row.unknown=true;issue(shift,message);};
  const planValid=plan?.scope===signature(shift),pBreaks=planValid?plan.breaks:[];
  if(record){
   const consistent=record.attendance===fingerprint(a);
   add(consistent?'confirmed':'estimated',netSegments(rs,re,record.breaks),[[rs,re]]);
   row.source=consistent?'Bevestigde werkregistratie':'Werkregistratie opnieuw controleren';
   if(!consistent)issue(shift,'Aanwezigheidsregistratie gewijzigd na urenbevestiging.');
  }else if(finite(atStart)&&finite(atEnd)&&atEnd>=atStart){
   add('estimated',[[atStart,atEnd]]);row.source='Voorlopige aanwezigheid (bruto, pauzes niet bevestigd)';
   issue(shift,'Aanwezigheid is geen definitieve werktijd; bevestig werkelijk gewerkte tijden en pauzes.');
   if(a.recordedEnd&&a.recordedEnd!==a.checkOut)issue(shift,'Uitcheck en door coördinator geregistreerde eindtijd verschillen.');
  }else if(end<=current&&shift.status==='published'){
   missing('Afgeronde dienst zonder volledige werkregistratie.');row.source='Onvolledig';
  }else if(shift.status==='draft'&&end<=current){
   issue(shift,'Verstreken conceptdienst wordt niet als gewerkt of gepland gerekend.');row.source='Verstreken concept';
  }else{
   if(start<current&&shift.status==='published'){
    if(finite(atStart)&&atStart<current){add('estimated',[[atStart,Math.min(current,end)]]);row.source='Lopend: voorlopige aanwezigheid';}
    else{missing('Lopende dienst zonder check-in; verstreken uren onbekend.');row.source='Lopend: onvolledig';}
   }else row.source=shift.status==='draft'?'Gepland (concept)':'Gepland';
   add('planned',clip(netSegments(start,end,pBreaks),current,Infinity),clip([[start,end]],current,Infinity));
  }
  confirmed+=row.confirmed;estimated+=row.estimated;planned+=row.planned;if(shift.status==='draft')draft+=row.planned;if(row.unknown)unknown++;
  if(row.paidUnknown)row.paidMinutes=null;
  rows.push(row);
 }
 for(let d=period.from;d<period.to;d=addDays(d,1))if(leaveActive(state,employee,d)){
  leaveDays++;const r=h?.leave[key(d,employee)];if(r)leave+=r.minutes;else leaveUnconfirmed++;
 }
 const gross=confirmed+estimated+planned,confirmedRanges=union(ranges.confirmed),estimatedRanges=subtract(union(ranges.estimated),confirmedRanges);
 const workedRanges=union([...confirmedRanges,...estimatedRanges]),plannedRanges=subtract(union(ranges.planned),workedRanges);
 confirmed=duration(confirmedRanges);estimated=duration(estimatedRanges);planned=duration(plannedRanges);draft=duration(subtract(union(ranges.draft),workedRanges));
 const total=confirmed+estimated+planned;
 if(gross-total>0.001){unknown++;issues.push({shift:'',message:'Tijdregistraties overlappen: dubbele tijd niet meegeteld. Controleer de dienstregistraties.'});}
 const service=aggregate(serviceRanges),paidKnown=aggregate(paidRanges),paidMissing=aggregate(unresolved);
 // Never assume an undocumented pay policy or deduct an unrecorded break.
 const paid={...paidKnown,knownTotal:paidKnown.total,unknownMinutes:paidMissing.total};
 for(const c of ['confirmed','estimated','planned','draft','total'])if(paidMissing[c]>0)paid[c]=null;
 return {employee,period,contract,service,paid,contractMinutes:target.target,knownContractMinutes:target.known,missingContractDays:target.missingDays,confirmed,estimated,planned,draft,total,delta:target.target===null||unknown||paid.total===null?null:paid.total-target.target,unknown,leave,leaveDays,leaveUnconfirmed,issues,rows};
}
// A factual work registration may never vanish through roster removal,
// replacement, or an administrative change of the original service times.
export function enforceHoursIntegrity(before,after){
 if(!before.hours)return;
 for(const a of Object.values(before.hours.actual)){
  const old=lookup(before.shifts,a.shift),next=lookup(after.shifts,a.shift);
  check(next&&assigned(after,next,a.employee)&&old&&signature(old)===signature(next),'Dienst met bevestigde werkuren kan niet worden verwijderd, vervangen of verplaatst. Bewaar de uren en behandel de wijziging afzonderlijk.');
 }
}
export function hoursCandidatePreview(state,employee,shift,now=new Date(state.hours?.asOf??Date.now()),date=shift.date){
 const before=hoursSummary(state,employee,date,'payroll',now);
 const next=assigned(state,shift,employee)?state:{...state,assignments:[...state.assignments,{id:'hours-preview',shift:shift.id,employee,mode:'central',postIds:[],zone:''}]};
 const after=hoursSummary(next,employee,date,'payroll',now);
 return {before,after,added:after.total-before.total,paidAdded:before.paid.total===null||after.paid.total===null?null:after.paid.total-before.paid.total};
}
export function hoursCandidatePayrollPreviews(state,employee,shift,now=new Date(state.hours?.asOf??Date.now())){
 const first=hoursCandidatePreview(state,employee,shift,now);
 // A midnight ending does not create a second pay period with zero hours.
 if(!shift.overnight||shift.end==='00:00')return [first];
 const end=addDays(shift.date,1);
 return payrollPeriod(end).from===first.after.period.from?[first]:[first,hoursCandidatePreview(state,employee,shift,now,end)];
}
// Conservative, informational screening only. No applicable law/CBA or
// outside-employer hours have been established. Never authorize work from this.
export function hoursPlanningSignals(state,employee,shift){
 const signals=[];
 let a,b;try{[a,b]=shiftInterval(shift);}catch{return ['Diensttijd is door de zomertijd niet eenduidig.'];}
 const plan=state.hours?.plannedBreaks[key(shift.id,employee)],net=duration(netSegments(a,b,plan?.scope===signature(shift)?plan.breaks:[]));
 if(net>12*60)signals.push('Standaardgrens van 12 werkuren per dienst mogelijk overschreden.');
 for(const s of state.shifts.filter(s=>s.id!==shift.id&&assigned(state,s,employee))){
  try{const [x,y]=shiftInterval(s);if(a<y&&x<b)signals.push('Werkelijke tijdsoverlap met dienst '+s.date+'.');else if((x>=b?x-b:a-y)<11*60*MIN)signals.push('Minder dan 11 uur rust tussen diensten ('+s.date+').');}catch{signals.push('Andere dienst met onduidelijke tijd: '+s.date+'.');}
 }
 try{const next=assigned(state,shift,employee)?state:{...state,assignments:[...state.assignments,{id:'hours-preview',shift:shift.id,employee,mode:'central',postIds:[],zone:''}]};const week=hoursSummary(next,employee,shift.date,'week');if(week.total>60*60)signals.push('Mogelijke overschrijding van 60 NVO-werkuren in deze week (inclusief schattingen).');}catch{}
 return [...new Set(signals)];
}
