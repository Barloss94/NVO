// A05b: isolated standard Dutch adult working-time screening, not a legal authorization.
// Calendar dates use Europe/Amsterdam, elapsed hours use instants (DST aware).
import {attendanceFor} from './planning.mjs';
import {contractOn,shiftInterval} from './work-hours.mjs';
const MIN=60000,H=60*MIN,D=24*H;
const dayFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}),clockFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const day=t=>dayFmt.format(new Date(t)),clock=t=>clockFmt.format(new Date(t));
const add=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*D).toISOString().slice(0,10);
const midnightCache=new Map();
const startDay=d=>{if(midnightCache.has(d))return midnightCache.get(d);const t=[1,2].map(n=>Date.parse(d+'T00:00:00Z')-n*H).find(t=>day(t)===d&&clock(t)==='00:00');if(midnightCache.size>=4096)midnightCache.clear();midnightCache.set(d,t);return t;};
const monday=d=>add(d,-((new Date(d+'T00:00:00Z').getUTCDay()+6)%7));
const overlaps=(a,b,x,y)=>a<y&&x<b;
const clip=(ranges,a,b)=>ranges.map(([x,y])=>[Math.max(x,a),Math.min(y,b)]).filter(([x,y])=>x<y);
const union=ranges=>{const out=[];for(const [a,b] of [...ranges].sort((x,y)=>x[0]-y[0])){if(a>=b)continue;const last=out.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else out.push([a,b]);}return out;};
const minutes=ranges=>ranges.reduce((n,[x,y])=>n+(y-x)/MIN,0);
const duration=(ranges,a,b)=>minutes(clip(ranges,a,b));
const assigned=(state,s,e)=>s.coordinator===e||state.assignments.some(a=>a.shift===s.id&&a.employee===e);
const people=(state,s)=>[...new Set([s.coordinator,...state.assignments.filter(a=>a.shift===s.id).map(a=>a.employee)].filter(Boolean))];
const signature=s=>JSON.stringify([s.date,s.start,s.end,s.overnight]);
const fingerprint=a=>JSON.stringify([a?.checkIn??null,a?.checkOut??null,a?.recordedStart??null,a?.recordedEnd??null]);
const format=n=>new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2}).format(n);
function net(a,b,breaks){
 const out=[];let cursor=a;
 for(const p of breaks){const x=Math.max(a,Date.parse(p.from)),y=Math.min(b,Date.parse(p.to));if(x>=y)continue;if(x>cursor)out.push([cursor,x]);cursor=Math.max(cursor,y);}
 if(cursor<b)out.push([cursor,b]);return out;
}
function nights(ranges,a,b){
 let total=0,afterTwo=false,anchor='';
 for(let date=day(a);date<=day(b-1);date=add(date,1)){
  const x=startDay(date),y=startDay(add(date,1));
  // Local 06:00 is 4 or 5 elapsed hours after UTC midnight, including DST changes.
  const six=[1,2].map(k=>Date.parse(date+'T06:00:00Z')-k*H).find(t=>clock(t)==='06:00'&&day(t)===date);
  const worked=duration(ranges,x,Math.min(y,six));total+=worked;
  if(worked>60){anchor ||= date;if(b>=y||day(b)===date&&clock(b)>'02:00')afterTwo=true;}
 }
 return {night:!!anchor,nightMinutes:total,afterTwo,date:anchor||day(a)};
}
function record(state,shift,e,now){
 let a,b;try{[a,b]=shiftInterval(shift);if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)throw Error();}catch{return {shift,invalid:true};}
 const h=state.hours,k=shift.id+':'+e,t=attendanceFor(state,shift.id,e),actual=h?.actual[k],plan=h?.plannedBreaks[k];
 let breaks=[],known=false,source='bruto rooster (pauzes onbekend)';
 if(actual){a=Date.parse(actual.start);b=Date.parse(actual.end);breaks=actual.breaks;known=actual.attendance===fingerprint(t);source=known?'bevestigde werktijd':'gewijzigde aanwezigheid';}
 else if(t?.checkIn&&t?.checkOut&&Date.parse(t.checkOut)>Date.parse(t.checkIn)){a=Date.parse(t.checkIn);b=Date.parse(t.checkOut);source='voorlopige aanwezigheid';}
 else if(b<=now){if(shift.status==='draft')return null;source='verstreken dienst zonder bevestigde werktijd';}
 else if(plan?.scope===signature(shift)){breaks=plan.breaks;known=a>=now;source=known?'vastgelegd pauzeplan':'lopende dienst (werktijd nog niet bevestigd)';}
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return {shift,invalid:true};
 const segments=net(a,b,breaks),work=minutes(segments),qualifying=breaks.filter(p=>Date.parse(p.from)>a&&Date.parse(p.to)<b&&Date.parse(p.to)-Date.parse(p.from)>=15*MIN).reduce((n,p)=>n+(Date.parse(p.to)-Date.parse(p.from))/MIN,0);
 return {shift,a,b,segments,work,qualifying,known,source,...nights(segments,a,b)};
}
function weekWindows(a,b,n){
 const start=monday(day(a)),end=monday(day(b-1)),out=[];
 for(let date=add(start,-7*(n-1));date<=end;date=add(date,7)){const through=add(date,7*n);out.push({date,through,a:startDay(date),b:startDay(through)});}
 return out;
}
const maxRest=(ranges,a,b)=>{let cursor=a,max=0;for(const [x,y] of clip(ranges,a,b)){max=Math.max(max,x-cursor);cursor=Math.max(cursor,y);}return Math.max(max,b-cursor);};
function longRest(ranges,a,b,min){let cursor=a,result=0;for(const [x,y] of clip(ranges,a,b)){if(x-cursor>=min)result+=x-cursor;cursor=Math.max(cursor,y);}if(b-cursor>=min)result+=b-cursor;return result;}
function validLeave(state,e,d){return state.workforce?.vacations.some(v=>v.employee===e&&v.status==='established'&&v.from<=d&&v.to>=d&&!v.changes.some(c=>c.from<=d&&c.to>=d));}
export const WORK_TIME_RULESET='NL-ATW-adult-standard-2026-12-25';
export function workTimeAssessment(state,employee,shift,options={}){
 const now=+new Date(options.now??state.hours?.asOf??Date.now()),existing=assigned(state,shift,employee);
 const items=state.shifts.filter(s=>s.id!==shift.id&&assigned(state,s,employee)&&(options.publishedOnly?s.status==='published':true));
 const candidate=record(state,shift,employee,now);
 const findings=[],addFinding=(code,level,message,detail='',value=0)=>{
  const prior=findings.findIndex(f=>f.code===code);
  const next={code,level,message,detail,value};
  const rank={incomplete:0,review:1,block:2};
  if(prior<0)findings.push(next);else if(rank[level]>rank[findings[prior].level]||rank[level]===rank[findings[prior].level]&&value>findings[prior].value)findings[prior]=next;
 };
 const partial=(code,message,detail)=>addFinding(code,'incomplete',message,detail);
 if(!candidate||candidate.invalid){addFinding('time',candidate?.invalid&&shift.date>=day(now)?'block':'incomplete','Diensttijd niet eenduidig of niet meer actueel.','Controleer datum, zomertijd en werkregistratie.');return {ruleset:WORK_TIME_RULESET,findings};}
 const a=candidate.a,b=candidate.b;
 const all=[candidate,...items.map(s=>record(state,s,employee,now)).filter(Boolean)];
 if(all.some(r=>r.invalid))partial('invalid','Minstens één andere dienst heeft een onduidelijke tijd.','Controleer de bronregistratie; deze diensturen zijn niet meegenomen.');
 const records=all.filter(r=>!r.invalid).sort((x,y)=>x.a-y.a);
 const relevant=records.filter(r=>overlaps(r.a,r.b,a-365*D,b+365*D));
 const certain=union(relevant.filter(r=>r.known).flatMap(r=>r.segments)),estimated=union(relevant.flatMap(r=>r.segments));
 if(relevant.some(r=>!r.known))partial('unconfirmed','Niet alle werktijd en pauzes zijn bevestigd of vastgelegd.','Bruto roosteruren en voorlopige aanwezigheid zijn slechts schattingen.');
 partial('scope','Registratie is beperkt tot NVO en de algemene volwassenennorm.','Controleer toepasselijke cao, uitzonderingen, leeftijdscategorie, bijzondere regels, arbeid elders, dienstreizen en consignatie buiten dit register. Geen juridische vrijgave.');
 partial('credits','Gelijkgestelde uren kunnen ontbreken (ATW art. 5:2).','Expliciet als bedongen arbeid bevestigde vakantie-uren tellen hier mee voor urengrenzen, niet als werk voor rust of nachtdiensten. Andere gelijkgestelde uren moeten buiten dit register worden gecontroleerd.');
 const leaves=[];
 for(const p of Object.values(state.hours?.leave??{}))if(p.employee===employee&&p.statutoryCredit===true&&validLeave(state,employee,p.date)&&p.minutes>0){
  const x=startDay(p.date),y=startDay(add(p.date,1));if(!Number.isFinite(x)||!Number.isFinite(y))continue;
  if(duration(estimated,x,y)>0)partial('leave-overlap','Gewerkte/geplande uren en verlof op dezelfde datum.','Gelijkgestelde tijd op die datum niet opgeteld om dubbeltelling te vermijden; controleer bedongen uren.');
  else leaves.push({a:x,b:y,minutes:p.minutes});
 }
 for(const v of state.workforce?.vacations??[])if(v.employee===employee&&v.status==='established'&&overlaps(startDay(v.from),startDay(add(v.to,1)),a-112*D,b+112*D)){
  for(let d=(v.from>day(a-112*D)?v.from:day(a-112*D));d<=v.to&&d<=day(b+112*D);d=add(d,1))if(validLeave(state,employee,d)&&state.hours?.leave[d+':'+employee]?.statutoryCredit!==true){partial('leave-missing','Vastgestelde vakantie zonder bevestigde bedongen vakantie-uren.','Uren- en gemiddeldegrenzen kunnen te laag zijn berekend.');break;}
 }
 const credit=w=>leaves.filter(l=>l.a>=w.a&&l.b<=w.b).reduce((n,l)=>n+l.minutes,0);
 const limit=(w,code,threshold,label,override=false)=>{
  const known=duration(certain,w.a,w.b)+credit(w),estimate=duration(estimated,w.a,w.b)+credit(w);
  if(known>threshold||estimate>threshold)addFinding(code,known>threshold&&!override?'block':'review',label+' mogelijk overschreden.',w.date+' t/m '+add(w.through,-1)+': '+format(estimate/60)+' uur indicatief; '+format(known/60)+' uur op basis van vastgelegde gegevens. Grens '+format(threshold/60)+' uur.',estimate);
 };
 if(candidate.work>720)addFinding('duty-12',candidate.known||candidate.a>=now&&candidate.source==='bruto rooster (pauzes onbekend)'?'block':'review',candidate.known?'Meer dan 12 werkuren in de dienst volgens deze registratie.':'Dienst langer dan 12 uur zonder aantoonbaar voldoende pauzeplan.',format(candidate.work/60)+' uur; controleer werkelijke of geplande pauzes.',candidate.work);
 if(candidate.work>600&&candidate.qualifying<45||candidate.work>330&&candidate.qualifying<30)addFinding('break','review','Standaardpauze mogelijk onvoldoende.',format(candidate.qualifying)+' minuten kwalificerende pauze; standaard 30 minuten bij meer dan 5,5 uur en 45 minuten bij meer dan 10 uur werk. Cao-afwijkingen niet vastgesteld.');
 for(const w of weekWindows(a,b,1))limit(w,'week-60',3600,'60 uur per werkweek');
 for(const w of weekWindows(a,b,4))limit(w,'weeks4-55',4*55*60,'Gemiddeld 55 uur per week over 4 weken',true);
 for(const w of weekWindows(a,b,16)){
  limit(w,'weeks16-48',16*48*60,'Gemiddeld 48 uur per week over 16 weken');
  const nightRecords=relevant.filter(r=>r.night&&startDay(r.date)>=w.a&&startDay(r.date)<w.b),knownNights=nightRecords.filter(r=>r.known).length;
  if(nightRecords.length>=16){
   const sum=duration(estimated,w.a,w.b)+credit(w),known=duration(certain,w.a,w.b)+credit(w);
   if(sum>16*40*60||known>16*40*60)addFinding('night-average',knownNights>=16&&known>16*40*60?'block':'review','Bij 16 of meer nachtdiensten: mogelijke overschrijding gemiddeld 40 uur per week.',w.date+' · '+nightRecords.length+' nachtdiensten · '+format(sum/60)+' uur over 16 weken.',sum);
  }
  const late=nightRecords.filter(r=>r.afterTwo);
  if(late.length>36)addFinding('night36','review','Meer dan 36 nachtdiensten die na 02:00 eindigen in 16 weken.',w.date+' · '+late.length+' diensten. Afwijking alleen op basis van toepasselijke collectieve regeling.',late.length);
 }
 if(candidate.night&&candidate.work>600)addFinding('night-10','review','Nachtdienst langer dan 10 werkuren.', 'Incidentele verlenging vereist aanvullende voorwaarden en voldoende rust; nooit automatisch toegestaan.',candidate.work);
 const sundayWork=(ranges,w)=>{let count=0;for(let date=add(w.date,6);date<w.through;date=add(date,7))if(duration(ranges,startDay(date),startDay(add(date,1)))>0)count++;return count;};
 const candidateSunday=candidate.segments.some(([x,y])=>{for(let date=day(x);date<=day(y-1);date=add(date,1))if(new Date(date+'T00:00:00Z').getUTCDay()===0&&overlaps(x,y,startDay(date),startDay(add(date,1))))return true;return false;});
 if(candidateSunday){
  addFinding('sunday-consent','review','Inzet op zondag: controleer toepasselijke afspraken en instemming.','Zondagsarbeid is niet automatisch verplicht; de wettelijke voorwaarden moeten aantoonbaar zijn.');
  for(const w of weekWindows(a,b,52)){
   const count=sundayWork(estimated,w);
   if(count>39)addFinding('sunday-rest','review','Minder dan 13 werkvrije zondagen zichtbaar in een 52-wekenvenster.',w.date+' · '+count+' zondagen met NVO-arbeid; controleer collectieve regeling en individuele instemming.',count);
  }
 }
 for(const n of [2,52])for(const w of weekWindows(a,b,n)){
  const nightRecords=relevant.filter(r=>r.night&&startDay(r.date)>=w.a&&startDay(r.date)<w.b),long=nightRecords.filter(r=>r.work>600),threshold=n===2?5:22;
  if(long.length>threshold)addFinding('long-night-'+n,long.filter(r=>r.known).length>threshold?'block':'review','Te veel lange nachtdiensten in '+n+' weken.',w.date+' · '+long.length+' met meer dan 10 werkuren (grens '+threshold+').',long.length);
  if(n===52&&nightRecords.filter(r=>r.afterTwo).length>140)addFinding('night140','review','Meer dan 140 nachtdiensten na 02:00 in 52 weken.','Collectieve alternatieven voor nachtarbeid vragen aparte toetsing.',nightRecords.filter(r=>r.afterTwo).length);
  if(n===2&&findings.some(f=>f.code==='night36')){const m=relevant.filter(r=>r.a>=w.a&&r.a<w.b).reduce((sum,r)=>sum+r.nightMinutes,0);if(m>38*60)addFinding('night-edge','review','Meer dan 38 nachturen in twee weken.','Dit is géén algemene maximumgrens: controle alleen relevant indien het specifieke collectieve alternatief van toepassing is.',m);}
 }
 // 24h, 7x24h and 14x24h windows start at the first work instant on each relevant workday.
 const starts=[...new Map(relevant.filter(r=>overlaps(r.a,r.b,a-14*D,b+14*D)).map(r=>[day(r.a),r.a])).keys()].map(date=>Math.min(...relevant.filter(r=>day(r.a)===date).map(r=>r.a)));
 for(const x of starts){
  if(overlaps(x,x+D,a,b)){
   const r=maxRest(estimated,x,x+D),k=maxRest(certain,x,x+D);
   if(r<11*H)addFinding('daily-rest',k<8*H?'block':'review','Dagelijkse onafgebroken rust mogelijk onvoldoende.',day(x)+' · '+format(r/H)+' uur in 24 uur; standaard 11 uur, beperkte uitzondering minimaal 8 uur.',11*H-r);
  }
  if(overlaps(x,x+7*D,a,b)&&maxRest(estimated,x,x+7*D)<36*H)addFinding('weekly-rest','review','Geen aantoonbare 36 uur aaneengesloten rust in een betrokken 7×24-uursvenster.',day(x)+' · controleer of de wettelijke 14-daagse variant met 72 uur (blokken van minimaal 32 uur) wel voldoet.');
  if(overlaps(x,x+14*D,a,b)&&longRest(estimated,x,x+14*D,32*H)<72*H)addFinding('fortnight-rest','review','Mogelijk onvoldoende rust volgens de 14-daagse variant.',day(x)+' · controleer 72 uur rust in blokken van minimaal 32 uur; beoordeel samen met de 7-daagse variant.');
 }
 const adjacent=records.filter(r=>overlaps(r.a,r.b,a-15*D,b+15*D));
 let sequence=[],nightsInRow=0;
 for(let i=0;i<adjacent.length;i++){
  const r=adjacent[i],next=adjacent[i+1],previous=adjacent[i-1];
  if(!previous||day(r.a)>add(day(previous.a),1))sequence=[];
  sequence.push(r);
  nightsInRow=r.night?(previous?.night&&r.date===add(previous.date,1)?nightsInRow+1:1):0;
  if(sequence.length>7&&sequence.some(d=>d.night)&&sequence.includes(candidate))addFinding('night-series','review','Reeks van meer dan 7 diensten met nachtarbeid.','Controleer aaneengesloten diensten en een eventuele geldige collectieve afwijking.',sequence.length);
  if(!next||!(r===candidate||next===candidate||sequence.includes(candidate)))continue;
  const continues=next.night&&next.date===add(r.date,1);
  const gap=next.a-r.b,required=r.night?(nightsInRow>=3&&!continues?46:r.afterTwo?14:r.work>600?12:11):0;
  if(required&&gap<required*H)addFinding('after-night','review','Rust na nachtarbeid mogelijk onvoldoende.',format(gap/H)+' uur tussen diensten; '+required+' uur volgens betrokken standaard/nachtreeks.',required*H-gap);
 }
 if((!existing||shift.status==='draft')&&a>now){
  const days=(Date.parse(day(a))-Date.parse(day(now)))/D,contract=contractOn(state,employee,shift.date);
  if(days<28)addFinding('roster-notice','review','Nieuwe inzet minder dan 28 kalenderdagen van tevoren.','Controleer tijdige bekendmaking volgens ATW art. 4:2, toepasselijke collectieve afspraken of instemming; verwante 4-dagenregel alleen onder voorwaarden.');
  if(!contract)partial('contract','Contracttype niet vastgesteld.','Oproeptermijn kan niet betrouwbaar worden beoordeeld.');
  else if(contract.kind==='on-call'&&days<4)addFinding('call-notice','review','Oproepcontract: minder dan 4 kalenderdagen tot inzet.','Medewerker is onder de standaardtermijn niet verplicht te komen; controleer schriftelijke oproep, vrijwilligheid en eventuele geldige cao-termijn (minimaal één dag). Geen automatische verplichting.');
 }
 return {ruleset:WORK_TIME_RULESET,findings};
}
// Never reject a factual check-in/out, actual-hour correction, or historic cleanup.
// In the isolated simulation only, a new/changed published assignment cannot
// introduce a definite excess on the limited standard-rule bounds. Future
// pause-plan edits on published shifts are guarded too (no publish-then-remove bypass).
export function enforceWorkTimeTransition(before,after,command,now=new Date()){
 if(!after.hours?.complianceVersion)return;
 const published={...after,shifts:after.shifts.filter(s=>s.status==='published')};
 for(const shift of published.shifts){
  const old=before.shifts.find(s=>s.id===shift.id),changed=!old||old.status!=='published'||signature(shift)!==signature(old);
  let end;try{[,end]=shiftInterval(shift);}catch{
   const affected=people(after,shift).some(employee=>changed||!old||!assigned(before,old,employee));
   if(affected&&shift.date>=day(+now))throw Error('Arbeidstijdencontrole (proef): diensttijd is door zomertijd of ongeldige tijd niet eenduidig. Pas de diensttijd aan.');
   continue;
  }if(end<=+now)continue;
  for(const employee of people(after,shift)){
   const planChanged=command.kind==='hours-plan-breaks'&&command.value?.id===shift.id&&command.value?.employee===employee;
   if(!changed&&!planChanged&&assigned(before,old,employee))continue;
   const result=workTimeAssessment(published,employee,shift,{now,publishedOnly:true});
   const hard=result.findings.find(f=>f.level==='block');
   if(hard)throw Error('Arbeidstijdencontrole (proef): '+hard.message+' '+hard.detail+' Pas de planning aan.');
  }
 }
}
