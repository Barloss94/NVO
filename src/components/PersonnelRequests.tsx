import {useStaffDirectory} from './StaffDirectory';
import {HoursCandidatePreview,type HoursState} from './WorkHours';
import {useState,useEffect} from 'react';
import {initialPlanning} from '../lib/portal/planning.mjs';
import {functionLabels,eligibility,allocationFor} from '../lib/portal/deployment-functions.mjs';
import {staffingRequestFunctions} from '../lib/portal/personnel-requests.mjs';
import {availabilityForShift} from '../lib/portal/workforce-availability.mjs';
import type {DeploymentState} from './DeploymentFunctions';
import type {WorkforceState} from './WorkforceAvailability';

type RequestKind='extra'|'specific'|'replacement';
type RequestStatus='pending'|'approved'|'partial'|'rejected'|'withdrawn'|'closed';
type Service={id:string;project:string;date:string;start:string;end:string;overnight:boolean};
type RequestRecord={id:string;shift:string;requester:string;kind:RequestKind;function:string;count:number;preferred:string|null;target:{id:string;employee:string;functions?:{primary:string;additional:string[]}}|null;note:string;status:RequestStatus;createdAt:string;reviewedAt:string|null;internalNote?:string;result?:{employee:string;assignment:string}[];approvedCount?:number;service:Service};
export type PersonnelRequestState={requests:RequestRecord[]};
type State=ReturnType<typeof initialPlanning>&{personnelRequests?:PersonnelRequestState;deployment?:DeploymentState;workforce?:WorkforceState;hours?:HoursState};
type Shift=State['shifts'][number];
type Save=(kind:string,value:Record<string,unknown>)=>Promise<boolean>;
const field='block w-full border border-nvo-steel rounded-lg p-2.5 bg-white text-nvo-navy';
const button='nvo-button nvo-button--outline',primary='nvo-button nvo-button--primary';
const labels=functionLabels as Record<string,string>;
const types={extra:'Extra personeel',specific:'Specifieke medewerker',replacement:'Vervanging'};
const statuses={pending:'Wacht op planner',approved:'Goedgekeurd',partial:'Gedeeltelijk goedgekeurd',rejected:'Afgewezen',withdrawn:'Ingetrokken',closed:'Gesloten'};
const datetime=(s:Service)=>s.project+' · '+s.date+' · '+s.start+'–'+s.end+(s.overnight?' (volgende dag)':'');
const availableLabels={available:'Beschikbaar',consult:'In overleg',unavailable:'Onbeschikbaar',unknown:'Onbekend'} as Record<string,string>;

function CoordinatorRequestForm({state,shift,busy,save}:{state:State;shift:Shift;busy:boolean;save:Save}){
 const employees=useStaffDirectory();
 const person=(id?:string|null)=>employees.find(e=>e.id===id)?.name??'Onbekend';
 const [kind,setKind]=useState<RequestKind>('extra'),[preferred,setPreferred]=useState(''),[target,setTarget]=useState(''),[fn,setFn]=useState('traffic');
 const current=state.assignments.filter(a=>a.shift===shift.id);
 const options=employees.filter(e=>e.id!==shift.coordinator&&!current.some(a=>a.employee===e.id));
 const pick=(optional:boolean)=><label>{optional?'Voorkeursvervanger (optioneel)':'Gewenste medewerker'}<select className={field} aria-label={optional?'Voorkeursvervanger (optioneel)':'Gewenste medewerker'} required={!optional} value={preferred} onChange={e=>setPreferred(e.target.value)}><option value="">{optional?'Planner kiest':'Kies medewerker'}</option>{options.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>;
 return <form className="grid gap-3 border rounded-lg p-3" aria-label="Personeelsverzoek indienen" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);if(await save('personnel-request',{id:crypto.randomUUID(),shift:shift.id,kind,function:fn,count:kind==='extra'?Number(f.get('count')):1,preferred:preferred||null,target:target||null,note:String(f.get('note')??'')})){setPreferred('');setTarget('');form.reset();}}}>
 <label>Soort verzoek<select aria-label="Soort verzoek" className={field} value={kind} onChange={e=>{setKind(e.target.value as RequestKind);setPreferred('');setTarget('');}}>{Object.entries(types).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
 {kind!=='replacement'&&<label>Gewenste inzetfunctie<select aria-label="Gewenste inzetfunctie" className={field} value={fn} onChange={e=>setFn(e.target.value)}>{staffingRequestFunctions.map(f=><option key={f} value={f}>{labels[f]}</option>)}</select></label>}
 {kind==='extra'&&<label>Aantal extra medewerkers<input className={field} name="count" type="number" min="1" max="20" required defaultValue="1"/></label>}
 {kind==='specific'&&pick(false)}
 {kind==='replacement'&&<><label>Te vervangen medewerker<select aria-label="Te vervangen medewerker" className={field} required value={target} onChange={e=>setTarget(e.target.value)}><option value="">Kies toegewezen medewerker</option>{current.map(a=><option key={a.id} value={a.id}>{person(a.employee)}</option>)}</select></label>{pick(true)}<p>De oorspronkelijke inzet blijft staan totdat de planner een vervanging succesvol kan verwerken.</p></>}
 <label>Toelichting (geen persoonlijke omstandigheden)<textarea className={field} name="note" maxLength={500}/></label>
 <button className={primary} disabled={busy}>Verzoek indienen</button>
 </form>;
}
function RequestReview({state,request,busy,save,onAvailability}:{state:State;request:RequestRecord;busy:boolean;save:Save;onAvailability?:(s:Shift,employee:string)=>void}){
 const employees=useStaffDirectory();
 const person=(id?:string|null)=>employees.find(e=>e.id===id)?.name??'Onbekend';
 const s=state.shifts.find(s=>s.id===request.shift);
 const needed=request.target?.functions?[request.target.functions.primary,...request.target.functions.additional]:[request.function];
 const candidates=employees.filter(e=>s&&s.coordinator!==e.id&&!state.assignments.some(a=>a.shift===s.id&&a.employee===e.id)&&needed.every(f=>eligibility(state,e.id,f,s)));
 const max=Math.min(request.count,candidates.length);
 const preferred=candidates.some(e=>e.id===request.preferred)?request.preferred!:'';
 const [count,setCount]=useState(max),[chosen,setChosen]=useState<string[]>(preferred?[preferred]:[]),[note,setNote]=useState('');
 useEffect(()=>{setCount(max);setChosen(old=>old.filter(c=>candidates.some(e=>e.id===c)).slice(0,max));},[max,request.id,candidates.map(e=>e.id).join(',')]);
 const complete=count>0&&chosen.slice(0,count).length===count&&chosen.slice(0,count).every(Boolean)&&new Set(chosen.slice(0,count)).size===count;
 const attendance=request.kind==='replacement'&&state.attendance.some(r=>r.shift===request.shift&&r.person===request.target?.employee);
 return <div className="grid gap-3 border-t pt-3">
 <p>Alleen de planner bepaalt de definitieve bezetting. De server controleert onder meer beschikbaarheid, functiebevoegdheid en overlap opnieuw.</p>
 {attendance&&<p className="font-semibold">De te vervangen medewerker heeft al een tijdregistratie. Verwerk dit afzonderlijk; de geregistreerde inzet mag niet worden verwijderd.</p>}
 {request.kind==='extra'&&max>0&&<label>Aantal goed te keuren<input className={field} type="number" min="1" max={max} value={count} onChange={e=>{const n=Math.max(1,Math.min(max,Number(e.target.value)||1));setCount(n);setChosen(old=>old.slice(0,n));}}/></label>}
 {max===0?<p>Geen momenteel passend gekwalificeerde kandidaat in het personeelsregister.</p>:Array.from({length:count},(_,i)=><div key={i} className="grid gap-2"><label>{count===1?'Medewerker voor toewijzing':'Medewerker voor toewijzing '+(i+1)}<select className={field} aria-label={count===1?'Medewerker voor toewijzing':'Medewerker voor toewijzing '+(i+1)} value={chosen[i]??''} onChange={e=>setChosen(old=>{const next=[...old];next[i]=e.target.value;return next;})}><option value="">Kies medewerker</option>{candidates.filter(e=>!chosen.some((value,j)=>j!==i&&value===e.id)).map(e=><option key={e.id} value={e.id}>{e.name}{s&&state.workforce?' · '+availableLabels[availabilityForShift(state.workforce.profiles[e.id]??{weekly:[],exceptions:[]},s).status]:''}</option>)}</select></label>{s&&chosen[i]&&state.hours&&<HoursCandidatePreview state={state} employee={chosen[i]} shift={s}/>} {s&&chosen[i]&&onAvailability&&<button type="button" className={button} onClick={()=>onAvailability(s,chosen[i])}>Beschikbaarheidsoverleg voor {person(chosen[i])}</button>}</div>)}
 <label>Interne toelichting (niet zichtbaar voor coördinator)<textarea className={field} maxLength={500} required={count<request.count&&count>0} value={note} onChange={e=>setNote(e.target.value)}/></label>
 <div className="flex flex-wrap gap-2"><button type="button" className={primary} disabled={busy||!complete||attendance||(count<request.count&&!note.trim())} onClick={()=>void save('personnel-review',{id:request.id,decision:'approve',employees:chosen.slice(0,count),note})}>{count>0&&count<request.count?'Gedeeltelijk goedkeuren en inplannen':'Goedkeuren en inplannen'}</button>
 <button type="button" className={button} disabled={busy} onClick={()=>void save('personnel-review',{id:request.id,decision:'reject',note})}>Verzoek afwijzen</button></div>
 </div>;
}
export default function PersonnelRequests({state,shift,planner,busy,save,onOpenShift,onAvailability,appMode=false}:{state:State;shift?:Shift;planner:boolean;busy:boolean;save:Save;appMode?:boolean;onOpenShift?:(s:Shift)=>void;onAvailability?:(s:Shift,employee:string)=>void}){
 const employees=useStaffDirectory();
 const person=(id?:string|null)=>employees.find(e=>e.id===id)?.name??'Onbekend';
 const m=state.personnelRequests!,[filter,setFilter]=useState('pending'),[review,setReview]=useState(''),[newRequest,setNewRequest]=useState(false),[query,setQuery]=useState('');
 const items=m.requests.filter(r=>!shift||r.shift===shift.id),pending=items.filter(r=>r.status==='pending');
 const list=(filter==='pending'?pending:filter==='history'?items.filter(r=>r.status!=='pending'):items).filter(r=>!query||[r.service.project,types[r.kind],labels[r.function],r.note].some(v=>v?.toLowerCase().includes(query.toLowerCase())));
 return <section className="nvo-card grid gap-3" aria-label="Personeelsverzoeken"><h3 className="text-xl">Personeelsverzoeken</h3>
 {planner?<p>{pending.length} openstaand{pending.length!==1?'e verzoeken':' verzoek'}. Beoordeel en plan in via de normale servercontroles.</p>:<><p>Vraag extra personeel, een specifieke medewerker of vervanging aan. Alleen de planner wijzigt de bezetting. Wijs reeds toegewezen personeel zelf aan posten toe.</p>{shift&&appMode&&<button type="button" className={primary} onClick={()=>setNewRequest(v=>!v)}>{newRequest?'Invoer sluiten':'Nieuw verzoek'}</button>}{shift&&(!appMode||newRequest)&&<CoordinatorRequestForm key={shift.id} state={state} shift={shift} busy={busy} save={save}/>}</>}
 {(!appMode||!newRequest)&&<>{appMode&&<label>Verzoek zoeken<input type="search" className={field} value={query} onChange={e=>setQuery(e.target.value)}/></label>}<div className="flex flex-wrap gap-2">{[['pending','Openstaand'],['history','Afgehandeld'],['all','Alle verzoeken']].map(([value,label])=><button type="button" key={value} aria-pressed={filter===value} className={filter===value?primary:button} onClick={()=>setFilter(value)}>{label}</button>)}</div>
 {!list.length&&<p data-testid="personnel-empty">{'Geen '+(filter==='pending'?'openstaande ':filter==='history'?'afgehandelde ':'')+'verzoeken.'}</p>}
 {[...list].reverse().map(r=><article key={r.id} className="border rounded-lg p-3 grid gap-2"><strong>{types[r.kind]} · {labels[r.function]}{r.kind==='extra'?' · '+r.count+' gevraagd':''}</strong><p>{datetime(r.service)}</p><p>{statuses[r.status]}{r.status==='partial'?' · '+(r.result?.length??r.approvedCount)+' van '+r.count:''}</p>{planner&&<p>Door {person(r.requester)}</p>}
 {r.target&&<p>Te vervangen: {person(r.target.employee)}</p>}{r.preferred&&<p>Voorkeur: {person(r.preferred)}</p>}{r.note&&<p className="whitespace-pre-wrap">{r.note}</p>}
 {planner&&r.internalNote&&<p>Interne toelichting: {r.internalNote}</p>}
 {planner&&r.result?.length? <p>Ingepland: {r.result.map(x=>person(x.employee)).join(', ')}</p>:null}
 {planner&&onOpenShift&&state.shifts.some(s=>s.id===r.shift)&&<button type="button" className={button} onClick={()=>onOpenShift(state.shifts.find(s=>s.id===r.shift)!)}>Dienstbezetting openen</button>}
 {r.status==='pending'&&(planner?<><button type="button" className={button} onClick={()=>setReview(review===r.id?'':r.id)}>{review===r.id?'Beoordeling sluiten':'Verzoek beoordelen'}</button>{review===r.id&&<RequestReview key={r.id} state={state} request={r} busy={busy} save={save} onAvailability={onAvailability}/>}</>:<button type="button" className={button} disabled={busy} onClick={()=>void save('personnel-withdraw',{id:r.id})}>Verzoek intrekken</button>)}</article>)}</>}
 </section>;
}
