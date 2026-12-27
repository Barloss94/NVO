import {useStaffDirectory} from './StaffDirectory';
import {useState,useEffect} from 'react';
import {initialPlanning,attendanceFor} from '../lib/portal/planning.mjs';
import {workTimeAssessment} from '../lib/portal/work-time-rules.mjs';
import {hoursSummary,hoursCandidatePayrollPreviews,hoursPlanningSignals} from '../lib/portal/work-hours.mjs';
import type {WorkforceState} from './WorkforceAvailability';
type Contract={id:string;employee:string;from:string;through:string|null;unit:'week'|'month'|'year';kind:'fixed'|'on-call';minutes:number;breakPayment?:'unknown'|'paid'|'unpaid'};
type Break={from:string;to:string};
export type HoursState={complianceVersion?:number;contracts:Contract[];plannedBreaks:Record<string,{shift:string;employee:string;scope:string;breaks:Break[]}>;actual:Record<string,{shift:string;employee:string;start:string;end:string;breaks:Break[];reason:string}>;leave:Record<string,{employee:string;date:string;minutes:number;statutoryCredit?:boolean}>;audit:any[];asOf:string};
type State=ReturnType<typeof initialPlanning>&{hours?:HoursState;workforce?:WorkforceState};
type Shift=State['shifts'][number];
type Save=(kind:string,value:Record<string,unknown>)=>Promise<boolean>;
const field='block w-full border border-nvo-steel rounded-lg p-2.5 bg-white text-nvo-navy';
const button='nvo-button nvo-button--outline',primary='nvo-button nvo-button--primary';
const paymentLabels={unknown:'Niet ingesteld',paid:'Doorbetaald',unpaid:'Onbetaald'};
const units:Record<string,string>={week:'Week',month:'Maand',year:'Jaar'};
const periodName=(unit:string)=>unit==='payroll'?'Verloningsperiode':units[unit];
const inclusiveEnd=(to:string)=>new Date(Date.parse(to+'T00:00:00Z')-86400000).toISOString().slice(0,10);
const periodRange=(p:{from:string;to:string})=>p.from+' t/m '+inclusiveEnd(p.to);
const format=(minutes:number|null|undefined)=>minutes==null?'—':new Intl.NumberFormat('nl-NL',{minimumFractionDigits:1,maximumFractionDigits:2}).format(minutes/60)+' u';
const signed=(minutes:number|null)=>minutes==null?'Onbekend':Math.abs(minutes)<0.001?'0,0 u':(minutes>0?'+':'−')+format(Math.abs(minutes));
const localDate=(at:string)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at));
const localTime=(at?:string|null)=>at?new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(at)).replace(' ','T'):'';
const assigned=(state:State,s:Shift,e:string)=>s.coordinator===e||state.assignments.some(a=>a.shift===s.id&&a.employee===e);
const minutes=(value:FormDataEntryValue|null)=>Math.round(Number(value)*60);
function BreakFields({breaks,setBreaks}:{breaks:Break[];setBreaks:(v:Break[])=>void}){
 return <fieldset className="grid gap-2 border rounded-lg p-3"><legend className="font-semibold">Pauzes</legend><p className="text-sm">Leg de werkelijke of geplande begin- en eindtijden vast; zonder invoer wordt niets automatisch afgetrokken.</p>
 {breaks.map((b,i)=><fieldset key={i} className="grid gap-2 border rounded-lg p-2"><legend>Pauze {i+1}</legend><label>Van<input type="datetime-local" className={field} required value={b.from} onChange={e=>setBreaks(breaks.map((x,j)=>i===j?{...x,from:e.target.value}:x))}/></label><label>Tot<input type="datetime-local" className={field} required value={b.to} onChange={e=>setBreaks(breaks.map((x,j)=>i===j?{...x,to:e.target.value}:x))}/></label><button type="button" className={button} onClick={()=>setBreaks(breaks.filter((_,j)=>i!==j))}>Pauze verwijderen</button></fieldset>)}
 <button type="button" className={button} onClick={()=>setBreaks([...breaks,{from:'',to:''}])}>Pauze toevoegen</button></fieldset>;
}
function BreakPaymentField({value='unknown'}:{value?:Contract['breakPayment']}){
 return <label>Pauzebetaling<select className={field} name="breakPayment" defaultValue={value}>{Object.entries(paymentLabels).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>;
}
function ContractEditor({state,employee,date,admin,busy,save}:{state:State;employee:string;date:string;admin:boolean;busy:boolean;save:Save}){
 const employees=useStaffDirectory();
 const person=(id:string)=>employees.find(e=>e.id===id)?.name??id;
 const contracts=state.hours!.contracts.filter(c=>c.employee===employee).sort((a,b)=>b.from.localeCompare(a.from));
 const [adding,setAdding]=useState(false),[closing,setClosing]=useState(''),[editingPayment,setEditingPayment]=useState('');
 return <section className="grid gap-2 border rounded-lg p-3" aria-label="Contracturen beheren"><h4 className="font-bold">Contracthistorie · {person(employee)}</h4>
 {!contracts.length&&<p>Geen contracturen geregistreerd.</p>}
 {contracts.map(c=><article key={c.id} className="grid gap-2 border rounded-lg p-2"><strong>{format(c.minutes)} per {units[c.unit].toLowerCase()} · {c.kind==='on-call'?'Oproepcontract':'Vaste contracturen'}</strong><p>{c.from} t/m {c.through??'onbepaald'}</p><p>Pauzebetaling: {paymentLabels[c.breakPayment??'unknown']}</p>
 {admin&&<button type="button" className={button} onClick={()=>setEditingPayment(editingPayment===c.id?'':c.id)}>Pauzebetaling corrigeren</button>}
 {admin&&editingPayment===c.id&&<form className="grid gap-2" aria-label="Pauzebetaling corrigeren" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await save('hours-contract-break-payment',{id:c.id,breakPayment:f.get('breakPayment'),reason:f.get('reason')}))setEditingPayment('');}}><p>Correctie geldt voor deze gehele contractperiode. Bij een nieuwe afspraak vanaf een andere datum voeg je een nieuwe contractperiode toe.</p><BreakPaymentField value={c.breakPayment}/><label>Reden<textarea className={field} name="reason" required maxLength={500}/></label><button className={primary} disabled={busy}>Pauzebetaling opslaan</button></form>}

 {admin&&<button type="button" className={button} onClick={()=>setClosing(closing===c.id?'':c.id)}>Contractperiode afsluiten</button>}
 {admin&&closing===c.id&&<form className="grid gap-2" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await save('hours-contract-end',{id:c.id,through:f.get('through'),reason:f.get('reason')}))setClosing('');}}><label>Geldig t/m<input className={field} type="date" name="through" required min={c.from} max={c.through??undefined}/></label><label>Reden<textarea className={field} name="reason" required maxLength={500}/></label><button className={primary} disabled={busy}>Einddatum opslaan</button></form>}
 </article>)}
 {!admin?<p>Alleen hoofdbeheerder/directie beheert de fictieve contractgegevens.</p>:<><button type="button" className={button} onClick={()=>setAdding(!adding)}>{adding?'Contractinvoer sluiten':'Contractperiode toevoegen'}</button>
 {adding&&<form className="grid gap-2" aria-label="Contractperiode toevoegen" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await save('hours-contract',{id:crypto.randomUUID(),employee,from:f.get('from'),through:f.get('through')||null,unit:f.get('unit'),kind:f.get('kind'),minutes:minutes(f.get('hours')),breakPayment:f.get('breakPayment'),reason:f.get('reason'),closePrevious:f.has('closePrevious')}))setAdding(false);}}>
 <label>Geldig vanaf<input className={field} type="date" name="from" required defaultValue={date}/></label><label>Geldig t/m (optioneel)<input className={field} type="date" name="through"/></label>
 <label>Contractperiode<select className={field} name="unit" aria-label="Contractperiode">{Object.entries(units).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
 <label>Contracttype<select className={field} name="kind"><option value="fixed">Vaste contracturen</option><option value="on-call">Oproepcontract</option></select></label>
 <label>Contracturen per periode<input className={field} type="number" step="0.01" min="0" name="hours" required/></label>
 <BreakPaymentField/>
 <label className="flex items-start gap-2"><input type="checkbox" name="closePrevious"/> Sluit een eerder open contract af op de dag vóór de nieuwe ingangsdatum.</label>
 <label>Reden<textarea className={field} name="reason" required maxLength={500}/></label><button className={primary} disabled={busy}>Contracturen opslaan</button></form>}</>}
 </section>;
}
function ServiceHours({state,employee,shift,busy,save}:{state:State;employee:string;shift:Shift;busy:boolean;save:Save}){
 const employees=useStaffDirectory();
 const person=(id:string)=>employees.find(e=>e.id===id)?.name??id;
 const k=shift.id+':'+employee,a=attendanceFor(state,shift.id,employee),record=state.hours!.actual[k],planned=state.hours!.plannedBreaks[k];
 const [mode,setMode]=useState<'actual'|'plan'>('actual');
 const [breaks,setBreaks]=useState<Break[]>([]);
 useEffect(()=>{const saved=mode==='actual'?record:planned;setBreaks(saved?.breaks.map(b=>({from:localTime(b.from),to:localTime(b.to)}))??[]);},[k,mode,record,planned]);
 const signals=hoursPlanningSignals(state,employee,shift);
 return <section className="grid gap-3 border rounded-lg p-3" aria-label="Uren per dienst"><h4 className="font-bold">Uren per dienst · {person(employee)}</h4><p>{shift.date} · {shift.start}–{shift.end}{shift.overnight?' (volgende dag)':''} · {state.projects.find(p=>p.id===shift.project)?.name}</p>
 <p>Check-in: {localTime(a?.checkIn)||'Niet geregistreerd'} · Check-out: {localTime(a?.checkOut)||'Niet geregistreerd'}</p>
 {a?.recordedEnd&&<p>Door coördinator geregistreerde eindtijd: {localTime(a.recordedEnd)}</p>}
 {record&&<p>Bevestigd: {localTime(record.start)} – {localTime(record.end)} · {record.reason}</p>}
 {state.hours?.complianceVersion?<WorkTimeFindings state={state} employee={employee} shift={shift}/>:!!signals.length&&<div className="grid gap-1"><strong>Indicatieve planningssignalen</strong>{signals.map(m=><p key={m}>{m}</p>)}</div>}
 <div className="flex flex-wrap gap-2"><button type="button" className={mode==='actual'?primary:button} onClick={()=>setMode('actual')}>Werkelijke uren bevestigen</button><button type="button" className={mode==='plan'?primary:button} onClick={()=>setMode('plan')}>Pauzeplan vastleggen</button></div>
 <form key={k+mode} className="grid gap-2" aria-label={mode==='actual'?'Werkelijke uren registreren':'Geplande pauzes registreren'} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void save(mode==='actual'?'hours-actual':'hours-plan-breaks',{id:shift.id,employee,start:f.get('start'),end:f.get('end'),breaks,reason:f.get('reason')});}}>
 {mode==='actual'?<><p>Bevestig uitsluitend daadwerkelijk gewerkte tijden; vertrek- en aankomstregistratie is een hulpmiddel en blijft ongewijzigd.</p><label>Werkelijk begin<input className={field} type="datetime-local" name="start" required defaultValue={localTime(record?.start??a?.checkIn)}/></label><label>Werkelijk einde<input className={field} type="datetime-local" name="end" required defaultValue={localTime(record?.end??a?.checkOut)}/></label></>:<p>Optioneel: leg alleen pauzes vast die vooraf bekend zijn. Zonder invoer wordt niets afgetrokken.</p>}
 <BreakFields breaks={breaks} setBreaks={setBreaks}/>
 <label>Motivering en bron (verplicht)<textarea className={field} name="reason" maxLength={500} required/></label>
 <button className={primary} disabled={busy}>{mode==='actual'?'Werkelijke uren opslaan':'Pauzeplan opslaan'}</button></form>
 </section>;
}
export function HoursOverview({state,admin,busy,save,appMode=false}:{state:State;admin:boolean;busy:boolean;save:Save;appMode?:boolean}){
 const employees=useStaffDirectory();
 const person=(id:string)=>employees.find(e=>e.id===id)?.name??id;
 const now=state.hours!.asOf,[date,setDate]=useState(localDate(now)),[period,setPeriod]=useState('payroll'),[employee,setEmployee]=useState(employees[0].id),[shiftId,setShift]=useState('');
 const [panel,setPanel]=useState('overview'),[query,setQuery]=useState('');
 const show=(name:string)=>!appMode||panel===name;
 const effectiveDate=/^20\d\d-\d\d-\d\d$/.test(date)?date:localDate(now);
 const summaries=employees.map(e=>({e,...hoursSummary(state,e.id,effectiveDate,period,new Date(now))}));
 const selected=summaries.find(s=>s.e.id===employee)??summaries[0];
 const shifts=state.shifts.filter(s=>assigned(state,s,employee)),shift=shifts.find(s=>s.id===shiftId)??shifts[0];
 return <section className="nvo-card grid gap-4" aria-label="Urenoverzicht"><h3 className="text-xl">Urenoverzicht per medewerker</h3>
 {appMode&&<nav aria-label="Urenonderdelen" className="planning-tabs portal-subtabs">{[['overview','Overzicht'],['detail','Medewerker'],['contract','Contracturen'],['services','Dienstregistratie'],['leave','Verlofuren']].map(([key,title])=><button type="button" key={key} aria-pressed={panel===key} onClick={()=>setPanel(key)}>{title}</button>)}</nav>}
 <details><summary>Toelichting urenberekening</summary><p>Diensturen zijn de totale dienstduur; arbeidsuren zijn de uren zonder geregistreerde pauzes. Betaalde uren volgen de contractafspraken en bepalen het verwachte contractsaldo. De NVO-verloningsperiode loopt van de 21e tot en met de 20e. Een maandcontract telt daarin één volledige contractmaand; bij wisselende contracten wordt naar rato gerekend.</p><p>Contracturen worden naar kalenderdagen naar rato berekend bij deelperiodes. Bij een onbekende pauzebetaalafspraak of ontbrekende uren kan het saldo onbekend zijn. Voorlopige en toekomstige uren blijven schattingen.</p></details>
 <div className="grid gap-3 sm:grid-cols-2"><label>Peildatum<input className={field} type="date" min="2000-01-01" max="2099-12-31" value={date} onChange={e=>setDate(e.target.value)}/></label><label>Toon periode<select className={field} aria-label="Toon periode" value={period} onChange={e=>setPeriod(e.target.value)}><option value="payroll">Verloningsperiode (21e t/m 20e)</option><option value="contract">Eigen contractperiode (kalender)</option>{Object.entries(units).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label></div>
 <div hidden={!show('overview')} className="grid gap-3">{appMode&&<label>Medewerker zoeken<input type="search" value={query} onChange={e=>setQuery(e.target.value)} className={field} placeholder="Zoek op naam"/></label>}{appMode&&<div className="portal-record-list">{summaries.filter(s=>s.e.name.toLowerCase().includes(query.toLowerCase())).map(s=><button type="button" className="planning-post-row portal-hours-row" key={s.e.id} onClick={()=>{setEmployee(s.e.id);setShift('');setPanel('detail');}}><span><strong>{s.e.name}</strong><small>Contract {format(s.contractMinutes)} · {periodRange(s.period)}</small></span><span><small>Gewerkt</small><strong>{format(s.confirmed)}{s.unknown?' + ?':''}</strong></span><span><small>Ingepland</small><strong>{format(s.planned)}</strong></span><span><small>Verschil</small><strong>{signed(s.delta)}</strong></span></button>)}</div>}<details open={!appMode}><summary className="font-semibold">Volledig urenoverzicht</summary><div className="overflow-x-auto border rounded-lg" role="region" aria-label="Overzicht contract en uren"><table className="w-full text-left text-sm whitespace-nowrap"><thead className="bg-nvo-navy text-white"><tr>{['Medewerker','Periode vanaf','Contract','Bevestigd gewerkt','Voorlopige aanwezigheid','Nog gepland','Diensturen totaal','Arbeidsuren totaal','Betaald bevestigd','Betaald voorlopig','Betaald gepland','Betaalde uren totaal','Verschil contract','Verlof apart'].map(t=><th key={t} className="p-2">{t}</th>)}</tr></thead><tbody>{summaries.filter(s=>s.e.name.toLowerCase().includes(query.toLowerCase())).map(s=><tr key={s.e.id} className="border-t"><th className="p-2"><button type="button" className="underline font-semibold" onClick={()=>{setEmployee(s.e.id);setShift('');setPanel('detail');}}>{s.e.name}</button></th><td className="p-2">{periodRange(s.period)} ({periodName(s.period.unit)})</td><td className="p-2">{format(s.contractMinutes)}</td><td className="p-2">{format(s.confirmed)}{s.unknown?' + onbekend':''}</td><td className="p-2">{format(s.estimated)}</td><td className="p-2">{format(s.planned)}{s.draft?' incl. '+format(s.draft)+' concept':''}</td><td className="p-2">{format(s.service.total)}</td><td className="p-2">{format(s.total)}{s.unknown?' + onbekend':''}</td><td className="p-2">{format(s.paid.confirmed)}</td><td className="p-2">{format(s.paid.estimated)}</td><td className="p-2">{format(s.paid.planned)}</td><td className="p-2">{format(s.paid.total)}{s.unknown?' + onbekend':''}</td><td className="p-2 font-semibold">{signed(s.delta)}</td><td className="p-2">{format(s.leave)}</td></tr>)}</tbody></table></div></details></div>
 <div hidden={appMode&&panel==='overview'}><label>Medewerker voor details<select className={field} aria-label="Medewerker voor details" value={employee} onChange={e=>{setEmployee(e.target.value);setShift('');}}>{employees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label></div>
 <section hidden={!show('detail')} className="grid gap-2 border rounded-lg p-3" aria-label="Uren en saldo medewerker"><h4 className="font-bold">{person(employee)} · {periodRange(selected.period)}</h4>
 <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[['Contracturen',format(selected.contractMinutes)],['Bevestigd gewerkt',format(selected.confirmed)],['Voorlopige aanwezigheid',format(selected.estimated)],['Nog gepland',format(selected.planned)],['Diensturen totaal',format(selected.service.total)],['Arbeidsuren totaal',format(selected.total)],['Betaald bevestigd',format(selected.paid.confirmed)],['Betaald voorlopig',format(selected.paid.estimated)],['Betaald gepland',format(selected.paid.planned)],['Betaalde uren totaal',format(selected.paid.total)],['Verwacht verschil',signed(selected.delta)]].map(([label,value])=><div key={label} className="border rounded-lg p-2"><p className="text-sm">{label}</p><strong className="text-lg">{value}</strong></div>)}</div>
 {selected.paid.unknownMinutes>0&&<p>Pauzebetaling niet ingesteld voor {format(selected.paid.unknownMinutes)} geregistreerde pauze. Laat hoofdbeheerder/directie de contractafspraak vastleggen.</p>}
 {selected.missingContractDays>0&&<p>{selected.missingContractDays} kalenderdagen zonder contractgegevens.</p>}{selected.unknown>0&&<p>Onvolledige werktijd: het totaal toont alleen de bekende en geschatte delen; er is geen betrouwbaar verschil te berekenen.</p>}
 <p>Verlof afzonderlijk: {format(selected.leave)} bevestigd · {selected.leaveDays} vastgestelde vakantiedagen · {selected.leaveUnconfirmed} zonder geregistreerde verlofuren. Verlof wordt niet automatisch als gewerkte tijd geteld.</p>
 {selected.issues.length>0&&<details><summary className="cursor-pointer font-semibold">Te controleren registraties ({selected.issues.length})</summary>{selected.issues.map((v,i)=><p key={i} className="mt-1">{state.shifts.find(s=>s.id===v.shift)?.date??''} {v.message}</p>)}</details>}
 <details><summary className="cursor-pointer font-semibold">Dienstberekening ({selected.rows.length})</summary>{selected.rows.map(r=><article className="border rounded-lg p-2 mt-2" key={r.shift}><strong>{r.date} · {r.project}</strong><p>{r.source}</p><p>Diensturen {format(r.serviceMinutes)} · arbeidsuren {format(r.confirmed+r.estimated+r.planned)} · betaald {format(r.paidMinutes)}{r.unknown?' · onvolledig':''}</p><p>Bevestigd {format(r.confirmed)} · voorlopig {format(r.estimated)} · gepland {format(r.planned)}</p></article>)}</details>
 </section>
 <div hidden={!show('contract')}><ContractEditor key={employee} state={state} employee={employee} date={date||localDate(now)} admin={admin} busy={busy} save={save}/></div>
 <div hidden={!show('services')} className="grid gap-3"><label>Dienst voor urenregistratie<select className={field} aria-label="Dienst voor urenregistratie" value={shift?.id??''} onChange={e=>setShift(e.target.value)}>{!shifts.length&&<option value="">Geen toegewezen diensten</option>}{shifts.map(s=><option key={s.id} value={s.id}>{s.date} · {s.start}–{s.end} · {state.projects.find(p=>p.id===s.project)?.name}</option>)}</select></label>
 {shift&&<ServiceHours key={employee+shift.id} state={state} shift={shift} employee={employee} busy={busy} save={save}/>}</div>
 <details hidden={!show('leave')} open={appMode||undefined} className="border rounded-lg p-3"><summary className="cursor-pointer font-semibold">Verlofuren afzonderlijk registreren</summary><form className="grid gap-2 mt-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void save('hours-leave',{id:crypto.randomUUID(),employee,date:f.get('date'),minutes:minutes(f.get('hours')),reason:f.get('reason'),statutoryCredit:f.has('statutoryCredit')});}}><p>Alleen voor vastgestelde vakantiedagen, volgens de werkelijk vastgelegde verlofuren.</p><label>Datum<input className={field} type="date" name="date" required defaultValue={date}/></label><label>Bevestigde verlofuren<input className={field} type="number" name="hours" min="0" max="24" step="0.01" required/></label>{state.hours?.complianceVersion&&<label className="flex gap-2 items-start"><input type="checkbox" name="statutoryCredit"/> Deze uren zijn de bedongen arbeid die door vakantie niet is verricht (ATW art. 5:2). Alleen dan meetellen voor de wettelijke urengrenzen.</label>}<label>Motivering<textarea className={field} name="reason" required maxLength={500}/></label><button className={primary} disabled={busy}>Verlofuren opslaan</button></form></details>
 </section>;
}
export function HoursCandidatePreview({state,employee,shift}:{state:State;employee:string;shift:Shift}){
 const employees=useStaffDirectory();
 const person=(id:string)=>employees.find(e=>e.id===id)?.name??id;
 const previews=hoursCandidatePayrollPreviews(state,employee,shift),signals=hoursPlanningSignals(state,employee,shift);
 return <section className="border rounded-lg p-3 grid gap-2" aria-label="Verwacht urensaldo"><h4 className="font-bold">Verwacht urensaldo bij inzet</h4>
 <p>{person(employee)}</p>{previews.map(preview=><div key={preview.after.period.from} className="grid gap-1"><p className="font-semibold">Verloningsperiode {periodRange(preview.after.period)}</p><p>Contract {format(preview.after.contractMinutes)} · extra geplande inzet {format(preview.added)} · extra betaald {format(preview.paidAdded)}</p><p>Verschil vóór inzet: {signed(preview.before.delta)} · na inzet: <strong>{signed(preview.after.delta)}</strong></p></div>)}
 {state.hours?.complianceVersion?<WorkTimeFindings state={state} employee={employee} shift={shift}/>:!!signals.length&&<div>{signals.map(v=><p key={v}>{v}</p>)}</div>}</section>;
}

// General model limitations belong in central documentation, not on every employee card.
const actionableFindings=(result:ReturnType<typeof workTimeAssessment>)=>result.findings.filter(f=>!['scope','credits','unconfirmed','break'].includes(f.code));
export function WorkTimeFindings({state,employee,shift,assessment}:{state:State;employee:string;shift:Shift;assessment?:ReturnType<typeof workTimeAssessment>}){
 const result=assessment??workTimeAssessment(state,employee,shift);
 const findings=actionableFindings(result) as {code:string;level:'block'|'review'|'incomplete';message:string;detail:string}[];
 const blocks=findings.filter(f=>f.level==='block'),reviews=findings.filter(f=>f.level==='review'),missing=findings.filter(f=>f.level==='incomplete');
 return <section aria-label="Arbeidstijdencontrole" className="grid gap-2 border rounded-lg p-3">
 <h4 className="font-bold">Arbeids- en rusttijden</h4>
 {blocks.length>0&&<div className="rounded-lg border border-red-500 p-2"><strong>{blocks.length} {blocks.length===1?'blokkadesignaal':'blokkadesignalen'} voor vrijgave</strong>{blocks.map(f=><div key={f.code} className="mt-2"><p className="font-semibold">{f.message}</p><p className="text-sm">{f.detail}</p></div>)}</div>}
 {reviews.length>0&&<div className="rounded-lg border border-amber-500 p-2"><strong>{reviews.length} te beoordelen</strong>{reviews.map(f=><div key={f.code} className="mt-2"><p className="font-semibold">{f.message}</p><p className="text-sm">{f.detail}</p></div>)}</div>}
 {!findings.length&&<p>Geen planningssignalen.</p>}
 {missing.length>0&&<div className="border rounded-lg p-2"><strong>Ontbrekende of afwijkende registraties</strong>{missing.map(f=><div key={f.code} className="mt-2"><p className="font-semibold">{f.message}</p><p className="text-sm">{f.detail}</p></div>)}</div>}
 </section>;
}
export function ShiftWorkTime({state,shift}:{state:State;shift:Shift}){
 const employees=useStaffDirectory();
 const persons=employees.filter(e=>assigned(state,shift,e.id));
 if(!persons.length)return null;
 return <section className="nvo-card grid gap-2" aria-label="Arbeidstijden dienst"><h3 className="text-xl">Arbeids- en rusttijden dienst</h3>{persons.map(e=>{const assessment=workTimeAssessment(state,e.id,shift),findings=actionableFindings(assessment),blocks=findings.filter(f=>f.level==='block').length,reviews=findings.filter(f=>f.level==='review').length,missing=findings.filter(f=>f.level==='incomplete').length;return <details key={e.id} className="border rounded-lg p-3"><summary className="cursor-pointer font-semibold"><span>{e.name}</span> <span className="text-sm font-normal">· {blocks?blocks+' blokkadesignaal'+(blocks===1?'':'en'):reviews?reviews+' te beoordelen':missing?missing+' registratie'+(missing===1?'':'s')+' te controleren':'Geen signalen'}</span></summary><WorkTimeFindings state={state} employee={e.id} shift={shift} assessment={assessment}/></details>;})}</section>;
}
