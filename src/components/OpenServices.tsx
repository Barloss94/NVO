import {useStaffDirectory} from './StaffDirectory';
import {useState} from 'react';
import {functionLabels} from '../lib/portal/deployment-functions.mjs';
import {initialPlanning} from '../lib/portal/planning.mjs';

type Service={id:string;project:string;date:string;start:string;end:string;overnight:boolean};
type Vacancy=Service&{functions:{function:string;remaining:number}[];published?:boolean;started?:boolean;configured?:boolean};
type Interest={id:string;shift:string;employee?:string;function:string;service:Service;status:'active'|'withdrawn'|'selected'|'closed';at:string;closedAt:string|null;reason:string};
export type OpenServiceState={vacancies:Vacancy[];listings?:Record<string,{enabled:boolean;changedAt:string;changedBy:string}>;interests:Interest[]};
type State=ReturnType<typeof initialPlanning>&{openServices?:OpenServiceState};
type Shift=State['shifts'][number];
type Save=(kind:string,value:Record<string,unknown>)=>Promise<boolean>;
const field='block w-full border border-nvo-steel rounded-lg p-2.5 bg-white text-nvo-navy';
const button='nvo-button nvo-button--outline',primary='nvo-button nvo-button--primary';
const labels=functionLabels as Record<string,string>;
const statusLabels={active:'Wacht op planner',withdrawn:'Ingetrokken',selected:'Toegewezen',closed:'Gesloten'};
const time=(s:Service)=>s.date+' · '+s.start+'–'+s.end+(s.overnight?' (volgende dag)':'');
const whole=(s:Service)=>s.project+' · '+time(s);
export function EmployeeOpenServices({state,busy,save,appMode=false}:{state:State;busy:boolean;save:Save;appMode?:boolean}){
 const o=state.openServices!,[panel,setPanel]=useState('vacancies'),[search,setSearch]=useState('');
 const vacancies=o.vacancies.filter(v=>whole(v).toLowerCase().includes(search.toLowerCase()));
 return <section className="nvo-card grid gap-3" aria-label="Openstaande diensten"><h3 className="text-xl">Openstaande diensten</h3>
 <p>Je ziet alleen plaatsen voor functies waarvoor je bevoegd bent. Interesse is geen definitieve toewijzing: de planner beslist.</p>
 {appMode&&<nav aria-label="Open diensten onderdelen" className="planning-tabs portal-subtabs"><button type="button" aria-pressed={panel==='vacancies'} onClick={()=>setPanel('vacancies')}>Openstaande diensten ({o.vacancies.length})</button><button type="button" aria-pressed={panel==='interests'} onClick={()=>setPanel('interests')}>Mijn interesses ({o.interests.length})</button></nav>}
 <div hidden={appMode&&panel!=='vacancies'} className="grid gap-3">{appMode&&<label>Dienst zoeken<input type="search" className={field} value={search} onChange={e=>setSearch(e.target.value)}/></label>}{!vacancies.length&&<p>Geen passende openstaande diensten.</p>}
 {vacancies.map(v=><article key={v.id} className="border rounded-lg p-3 grid gap-2"><h4 className="font-bold">{v.project}</h4><p>{time(v)}</p>
 {v.functions.map(f=>{const current=o.interests.find(i=>i.shift===v.id&&i.function===f.function&&i.status==='active');return <div key={f.function} className="grid gap-2 border-t pt-2"><strong>{labels[f.function]} · {f.remaining} {f.remaining===1?'plaats':'plaatsen'} open</strong>
 {current?<><p>Interesse geregistreerd · wacht op planner</p><button className={button} type="button" disabled={busy} onClick={()=>void save('open-service-withdraw',{id:current.id})}>Interesse intrekken als {labels[f.function]}</button></>:<button className={primary} type="button" disabled={busy} onClick={()=>void save('open-service-interest',{id:crypto.randomUUID(),shift:v.id,function:f.function})}>Interesse aangeven als {labels[f.function]}</button>}
 </div>;})}</article>)}</div>
 <details hidden={appMode&&panel!=='interests'} open={appMode||undefined}><summary className="cursor-pointer font-semibold">Mijn interesses ({o.interests.length})</summary><div className="grid gap-2 mt-3">{!o.interests.length&&<p>Je hebt nog geen interesse aangegeven.</p>}
 {[...o.interests].reverse().map(i=><article key={i.id} className="border rounded-lg p-3"><strong>{whole(i.service)}</strong><p>{labels[i.function]} · {statusLabels[i.status]}</p>{i.reason&&<p>{i.reason}</p>}{i.status==='selected'&&<p>Deze dienst staat bij Mijn diensten.</p>}</article>)}</div></details>
 </section>;
}
export function PlannerOpenServices({state,busy,save,onPlan,onOpen,appMode=false}:{state:State;busy:boolean;save:Save;appMode?:boolean;onPlan:(s:Shift,employee:string,fn:string)=>void;onOpen:(s:Shift)=>void}){
 const employees=useStaffDirectory();
 const person=(id?:string)=>employees.find(e=>e.id===id)?.name??id;
 const o=state.openServices!,[selected,setSelected]=useState(appMode?'':o.vacancies.find(v=>v.published&&!v.started)?.id??o.vacancies[0]?.id??''),[search,setSearch]=useState(''),[filter,setFilter]=useState('all');
 const vacancy=o.vacancies.find(v=>v.id===selected),shift=state.shifts.find(s=>s.id===selected),listing=o.listings?.[selected];
 const canOpen=!!vacancy?.published&&!vacancy.started&&vacancy.configured&&vacancy.functions.some(f=>f.remaining>0);
 const interests=o.interests.filter(i=>i.shift===selected),active=interests.filter(i=>i.status==='active');
 return <section className="nvo-card grid gap-4" aria-label="Open diensten beheren"><h3 className="text-xl">Open diensten beheren</h3>
 <p>Stel per dienst de openstaande eigen functieplaatsen beschikbaar. Inhuur blijft apart. Kandidaten zijn niet automatisch ingepland. Je kunt ook rechtstreeks iemand inplannen die geen interesse heeft aangegeven.</p>
 {appMode&&!vacancy&&<><div className="planning-filters"><label>Dienst zoeken<input type="search" className={field} value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Openstelling<select className={field} value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Alle diensten</option><option value="open">Opengesteld</option><option value="closed">Niet opengesteld</option></select></label></div><div className="portal-record-list">{o.vacancies.filter(v=>whole(v).toLowerCase().includes(search.toLowerCase())&&(filter==='all'||!!o.listings?.[v.id]?.enabled===(filter==='open'))).map(v=><button type="button" className="planning-post-row" key={v.id} onClick={()=>setSelected(v.id)}><span><strong>{v.project}</strong><small>{time(v)} · {v.functions.reduce((sum,f)=>sum+f.remaining,0)} open</small></span><span className="portal-status-tag">{o.listings?.[v.id]?.enabled?'Opengesteld':'Gesloten'}</span></button>)}</div></>}
 {appMode&&vacancy&&<button type="button" className={button+' justify-self-start'} onClick={()=>setSelected('')}>Terug naar overzicht</button>}
 {!appMode&&<label>Dienst voor openstelling<select className={field} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Kies dienst</option>{o.vacancies.map(v=><option key={v.id} value={v.id}>{whole(v)}{!v.published?' · Concept':''}</option>)}</select></label>}
 {vacancy&&shift&&<><div className="border rounded-lg p-3 grid gap-2"><strong>{whole(vacancy)}</strong><p>{listing?.enabled?'Openstelling actief':'Niet opengesteld'}{listing?.enabled&&!vacancy.functions.some(f=>f.remaining>0)?' · geen open functieplaatsen':''}</p>
 {vacancy.functions.map(f=><p key={f.function}>{labels[f.function]} · {f.remaining} open</p>)}
 {!canOpen&&!listing?.enabled&&<p>Een dienst moet vrijgegeven zijn, nog niet begonnen zijn en minstens één open functieplaats hebben. Stel zo nodig eerst functieaantallen in.</p>}
 <div className="flex flex-wrap gap-2">{listing?.enabled?<button type="button" className={button} disabled={busy} onClick={()=>void save('open-service-visibility',{id:shift.id,enabled:false})}>Openstelling sluiten</button>:<button type="button" className={primary} disabled={busy||!canOpen} onClick={()=>void save('open-service-visibility',{id:shift.id,enabled:true})}>Dienst openstellen</button>}<button type="button" className={button} onClick={()=>onOpen(shift)}>Dienstbezetting openen</button></div>
 </div><h4 className="font-bold">Geïnteresseerde kandidaten ({new Set(active.map(i=>i.employee)).size} personen, {active.length} interesses)</h4>
 {!active.length&&<p>Geen actieve interesses.</p>}
 {active.map(i=><article key={i.id} className="border rounded-lg p-3 grid gap-2"><strong>{person(i.employee)} · {labels[i.function]}</strong><p>Interesse aangegeven op {new Date(i.at).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'})}</p><button type="button" className={button} disabled={busy||!i.employee} onClick={()=>i.employee&&onPlan(shift,i.employee,i.function)}>Kandidaat inplannen</button><p className="text-sm">Opent het bestaande planningsformulier. Alle toewijzingscontroles blijven gelden.</p></article>)}
 <details><summary className="cursor-pointer font-semibold">Afgehandelde interesses ({interests.length-active.length})</summary><div className="grid gap-2 mt-2">{interests.filter(i=>i.status!=='active').reverse().map(i=><article key={i.id} className="border rounded-lg p-2"><strong>{person(i.employee)} · {labels[i.function]} · {statusLabels[i.status]}</strong><p>{i.reason}</p></article>)}</div></details></>}
 </section>;
}
