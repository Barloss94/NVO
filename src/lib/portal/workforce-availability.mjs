// Pure, testable domain foundation; not an activated planning policy.
// All authority and legal facts must later be supplied by the verified server,
// never accepted as self-attested values from a planning-change request.
export const availabilityStatuses=Object.freeze(['available','consult','unavailable','unknown']);
const priority={available:0,unknown:1,consult:2,unavailable:3};
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const DAY=86400000;
const dateOnly=value=>typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const minutes=(value,end=false)=>{
 assert(typeof value==='string'&&(/^([01]\d|2[0-3]):[0-5]\d$/.test(value)||end&&value==='24:00'),'Ongeldige lokale tijd.');
 const [h,m]=value.split(':').map(Number);return h*60+m;
};
const nextDate=date=>new Date(Date.parse(date+'T00:00:00Z')+DAY).toISOString().slice(0,10);
const weekday=date=>(new Date(date+'T00:00:00Z').getUTCDay()+6)%7+1;
const clearText=(value,max=500)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!/[\x00-\x1f]/.test(value);
const iso=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)&&Number.isFinite(Date.parse(value));
const humanOutcome=['accepted','conditional','objected'];
const channels=['portal','phone','in-person'];
/**
 * @typedef {{day:number,start:string,end:string,status:string}} WeeklyWindow
 * @typedef {{date:string,start:string,end:string,status:string}} DateWindow
 * @typedef {{weekly:WeeklyWindow[],exceptions:DateWindow[]}} Availability
 * @typedef {{id:string,date:string,start:string,end:string,overnight:boolean}} Shift
 */
/** @param {Availability} profile */
export function validateAvailability(profile){
 assert(profile&&Array.isArray(profile.weekly)&&Array.isArray(profile.exceptions),'Ongeldige beschikbaarheid.');
 assert(profile.weekly.length<=100&&profile.exceptions.length<=500,'Te veel tijdvakken.');
 const validate=(list,key,validKey)=>{
  const groups=new Map();
  for(const window of list){
   assert(window&&validKey(window[key])&&availabilityStatuses.includes(window.status),'Ongeldig tijdvak.');
   const start=minutes(window.start),end=minutes(window.end,true);
   assert(start<end,'Een tijdvak moet binnen één dag vallen; splits over middernacht.');
   const spans=groups.get(window[key])??[];
   assert(!spans.some(([a,b])=>start<b&&a<end),'Tijdvakken overlappen.');
   spans.push([start,end]);groups.set(window[key],spans);
  }
 };
 validate(profile.weekly,'day',v=>Number.isInteger(v)&&v>=1&&v<=7);
 validate(profile.exceptions,'date',dateOnly);
 return {weekly:profile.weekly.map(({day,start,end,status})=>({day,start,end,status})),exceptions:profile.exceptions.map(({date,start,end,status})=>({date,start,end,status}))};
}
/** @param {Shift} shift */
export function shiftLocalWindows(shift){
 assert(shift&&dateOnly(shift.date)&&typeof shift.overnight==='boolean','Ongeldige dienst.');
 const start=minutes(shift.start),end=minutes(shift.end);
 assert(shift.overnight?end<start:end>start,'Ongeldige diensttijden.');
 return shift.overnight?[{date:shift.date,start,end:1440},...(end?[{date:nextDate(shift.date),start:0,end}]:[])]:[{date:shift.date,start,end}];
}
/** @param {Availability} profile @param {Shift} shift */
export function availabilityForShift(profile,shift){
 const {weekly,exceptions}=validateAvailability(profile??{weekly:[],exceptions:[]});
 const segments=[];
 for(const window of shiftLocalWindows(shift)){
  const convert=w=>({...w,from:minutes(w.start),to:minutes(w.end,true)});
  const regular=weekly.filter(w=>w.day===weekday(window.date)).map(convert);
  const specific=exceptions.filter(w=>w.date===window.date).map(convert);
  const all=[...regular,...specific],cuts=[...new Set([window.start,window.end,...all.flatMap(w=>[w.from,w.to]).filter(m=>window.start<m&&m<window.end)])].sort((a,b)=>a-b);
  for(let i=0;i<cuts.length-1;i++){
   const from=cuts[i],to=cuts[i+1],find=items=>items.find(w=>w.from<=from&&to<=w.to);
   const exception=find(specific),standard=find(regular);
   segments.push({date:window.date,from,to,status:(exception??standard)?.status??'unknown',source:exception?'exception':standard?'weekly':'unknown'});
  }
 }
 return {status:segments.reduce((status,s)=>priority[s.status]>priority[status]?s.status:status,'available'),segments};
}
/** A consultation is bound to the exact employee, shift and local interval. */
export function consultationScope(employee,shift){
 shiftLocalWindows(shift);assert(clearText(employee,60)&&clearText(shift.id,60),'Ongeldige dienst of medewerker.');
 return {employee,shift:shift.id,date:shift.date,start:shift.start,end:shift.end,overnight:shift.overnight};
}
const sameScope=(actual,expected)=>actual&&Object.entries(expected).every(([k,v])=>actual[k]===v);
const actualContact=record=>channels.includes(record?.channel)&&humanOutcome.includes(record.outcome)&&iso(record.at)&&(
 record.channel==='portal'?record.source==='verified-employee':record.source==='verified-planner'
);
const voluntaryAcceptance=record=>actualContact(record)&&(record.outcome==='accepted'||record.outcome==='conditional'&&record.conditionsMet===true&&clearText(record.conditions));
const refusalOrConditions=record=>actualContact(record)&&record.outcome!=='accepted';
const failure=(code,message)=>({allowed:false,code,message});
/**
 * Availability gate only. Legal classification comes from independent server
 * rules and any necessary human assessment. It is not inferred from the
 * employee's availability, contract hours alone, or a planner's checkbox.
 * Established leave cannot be overridden through this gate.
 */
export function authorizeAvailability({employee,shift,status,establishedVacation=false,consultation=null,legal=null}){
 assert(availabilityStatuses.includes(status),'Ongeldige beschikbaarheidsstatus.');
 const expected=consultationScope(employee,shift);
 if(establishedVacation)return failure('vacation','Vastgestelde vakantie: afzonderlijke rechtmatige wijziging vereist.');
 if(legal?.mayRequire!==true&&legal?.mayVoluntarilyAssign!==true)return failure('legal','Inzet niet toegestaan of juridische grondslag niet vastgesteld.');
 const record=sameScope(consultation?.scope,expected)?consultation:null;
 const agreed=voluntaryAcceptance(record);
 if(status==='available'&&legal.mayRequire===true)return {allowed:true,code:'normal'};
 if(agreed&&(legal.mayVoluntarilyAssign===true||legal.mayRequire===true))return {allowed:true,code:'agreed'};
 if(refusalOrConditions(record)&&legal.mayRequire===true&&clearText(record.decisionReason)&&record.interestsConsidered===true){
  return {allowed:true,code:'after-consultation'};
 }
 // A failed attempt can be used only for a documented business-critical,
 // ordinary unavailability exception, by a verified director. Silence is
 // never agreement; a pending portal response is not a real consultation.
 if((status==='unavailable'||status==='consult')&&record?.outcome==='unreachable'&&record.source==='verified-planner'&&channels.includes(record.channel)&&iso(record.at)&&record.businessCritical===true&&record.approvedBy==='management'&&clearText(record.decisionReason)&&clearText(record.alternatives)&&record.interestsConsidered===true&&legal.mayRequire===true){
  return {allowed:true,code:'critical-attempt'};
 }
 return failure('consultation','Voorafgaand daadwerkelijk overleg of een geldige bedrijfskritische uitzonderingsbeslissing vereist.');
}
/**
 * Separate gate for an employer-initiated vacation change, NOT a direct
 * staffing override. Actual consultation and weighty grounds are indispensable
 * under the approved NVO policy, even for business-critical deployment.
 */
export function authorizeVacationChange({employee,vacationId,record,legal}){
 if(legal?.changePermitted!==true)return failure('legal','Rechtmatigheid van vakantiewijziging niet vastgesteld.');
 if(record?.employee!==employee||record?.vacationId!==vacationId||!actualContact(record))return failure('vacation-contact','Daadwerkelijk overleg over de specifieke vakantie is verplicht.');
 if(!clearText(record.weightyReason)||record.interestsConsidered!==true)return failure('vacation-reason','Gewichtige reden en belangenafweging vereist.');
 if(!['compensation-arranged','no-damage-established'].includes(record.compensation)||!clearText(record.compensationNote))return failure('vacation-damage','Schadevergoeding of vaststelling geen schade vastleggen.');
 return {allowed:true,code:'vacation-change-review'};
}
