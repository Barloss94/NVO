import {useStaffDirectory} from './StaffDirectory';
import {useState,useEffect} from 'react';
import {activeFunctions,functionLabels,deploymentCounts,allocationFor} from '../lib/portal/deployment-functions.mjs';
import {initialPlanning} from '../lib/portal/planning.mjs';

export type FunctionProfile={functions:string[];validThrough:Record<string,string|null>;revision:number};
export type Allocation={shift:string;employee:string;primary:string;additional:string[];legacy:boolean};
export type DeploymentState={profiles:Record<string,FunctionProfile>;requirements:Record<string,Record<string,number>>;allocations:Record<string,Allocation>;history:any[];conflicts:{shift:string;employee:string}[]};
type State=ReturnType<typeof initialPlanning>&{deployment?:DeploymentState};
type Shift=State['shifts'][number];
type Save=(kind:string,value:Record<string,unknown>)=>Promise<boolean>;
const field='block w-full border border-nvo-steel rounded-lg p-2.5 bg-white text-nvo-navy';
const button='nvo-button nvo-button--outline',primary='nvo-button nvo-button--primary';
const labels=functionLabels as Record<string,string>;
const eligibleLabel=(p:FunctionProfile,f:string)=>labels[f]+(f==='brl'?' · nog niet inzetbaar':p.validThrough[f]?' · t/m '+p.validThrough[f]:' · zonder proefeinddatum');
export const assignmentFunctionNames=(a:Allocation|null|undefined)=>a?[a.primary,...a.additional].map(f=>labels[f]).join(' + '):'';
export function FunctionFields({lead=false,allocation,initialPrimary}:{lead?:boolean;allocation?:Allocation|null;initialPrimary?:string}){
 const options=activeFunctions.filter(f=>f!=='coordinator');
 const [main,setMain]=useState(lead?'coordinator':allocation?.primary??initialPrimary??'traffic'),[extra,setExtra]=useState<string[]>(allocation?.additional??[]);
 return <fieldset className="grid gap-2 border rounded-lg p-3"><legend className="font-semibold">Inzetfuncties voor deze dienst</legend>
 {lead?<><p>Primair: Coördinator</p><input type="hidden" name="primaryFunction" value="coordinator"/></>:<label>Primaire inzetfunctie<select name="primaryFunction" className={field} value={main} onChange={e=>{setMain(e.target.value);setExtra(old=>old.filter(f=>f!==e.target.value));}}>{options.map(f=><option key={f} value={f}>{labels[f]}</option>)}</select></label>}
 <p>Aanvullende inzetfuncties (optioneel)</p>
 {options.filter(f=>f!==main).map(f=><label key={f} className="flex items-center gap-2"><input type="checkbox" name="additionalFunctions" value={f} checked={extra.includes(f)} onChange={e=>setExtra(old=>e.target.checked?[...old,f]:old.filter(x=>x!==f))}/>{labels[f]}</label>)}
 <p className="text-sm">Dezelfde persoon telt één keer in de personeelsbezetting. De server controleert of alle gekozen functies zijn toegestaan.</p>
 </fieldset>;
}
export function FunctionsRegister({state,admin,busy,save,appMode=false}:{state:State;admin:boolean;busy:boolean;save:Save;appMode?:boolean}){
 const employees=useStaffDirectory();
 const name=(id:string)=>employees.find(e=>e.id===id)?.name??id;
 const d=state.deployment!,[employee,setEmployee]=useState(employees[0]?.id??''),[editing,setEditing]=useState(false),[query,setQuery]=useState('');
 const p=d.profiles[employee];
 const [selected,setSelected]=useState<string[]>(p?.functions??[]),[valid,setValid]=useState<Record<string,string|null>>(p?.validThrough??{});
 useEffect(()=>{setSelected(p?.functions??[]);setValid(p?.validThrough??{});},[employee,p?.revision]);
 const toggle=(f:string,checked:boolean)=>{
  setSelected(old=>{let next=checked?[...new Set([...old,f])]:old.filter(x=>x!==f);if(f==='coordinator'&&checked&&!next.includes('traffic'))next.push('traffic');if(f==='traffic'&&!checked)next=next.filter(x=>x!=='coordinator');return next;});
  setValid(old=>({...old,[f]:old[f]??null,...(f==='coordinator'&&checked?{traffic:old.traffic??null}:{})}));
 };
 return <section className="nvo-card grid gap-3" aria-label="Inzetfunctieregister">
 <h3 className="text-xl">Inzetfuncties medewerkers</h3><p>Functies staan los van portaalrechten. Gebruik alleen fictieve functiebevoegdheden; dit is geen controle van echte aanstellingen of certificaten.</p>
 {appMode&&!editing&&<><label>Medewerker zoeken<input type="search" className={field} value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="portal-record-list">{employees.filter(e=>e.name.toLowerCase().includes(query.toLowerCase())).map(e=><button type="button" className="planning-post-row" key={e.id} onClick={()=>{setEmployee(e.id);setEditing(true);}}><span><strong>{e.name}</strong><small>{d.profiles[e.id]?.functions.map(f=>labels[f]).join(' · ')||'Geen inzetfuncties geregistreerd'}</small></span><span>{admin?'Bewerken':'Bekijken'}</span></button>)}</div></>}
 {(!appMode||editing)&&<>{appMode&&<button type="button" className={button+' justify-self-start'} onClick={()=>setEditing(false)}>Terug naar register</button>}<label>Medewerker<select className={field} value={employee} onChange={e=>setEmployee(e.target.value)}>{employees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
 {admin?<form className="grid gap-3" aria-label="Functiebevoegdheden wijzigen" onSubmit={async e=>{e.preventDefault();if(await save('function-profile',{id:employee,functions:selected,validThrough:Object.fromEntries(selected.filter(f=>activeFunctions.includes(f)).map(f=>[f,valid[f]??null]))}))setEditing(false);}}>
 {Object.keys(labels).map(f=><div key={f} className="grid gap-2 border rounded-lg p-3"><label className="flex gap-2 items-center"><input type="checkbox" checked={selected.includes(f)} onChange={e=>toggle(f,e.target.checked)}/>{labels[f]}</label>{selected.includes(f)&&activeFunctions.includes(f)&&<label>Fictieve einddatum {labels[f]} (leeg = geen einddatum)<input className={field} type="date" value={valid[f]??''} onChange={e=>setValid(old=>({...old,[f]:e.target.value||null}))}/></label>}</div>)}
 <p>Coördinator vereist altijd ook verkeersregelaar. BRL blijft gereserveerd; er kan nog geen inzet als BRL worden toegewezen.</p><button className={primary} disabled={busy}>Inzetfuncties opslaan</button></form>:<><p>Alleen hoofdbeheerder/directie kan functiebevoegdheden wijzigen.</p>{p?.functions.length?p.functions.map(f=><p key={f}>{eligibleLabel(p,f)}</p>):<p>Geen inzetfuncties geregistreerd.</p>}</>}</>}
 {!!d.conflicts.length&&<section className="border rounded-lg p-3"><h4 className="font-bold">Bestaande inzet met te controleren functiebevoegdheid</h4>{d.conflicts.map(c=><p key={c.shift+c.employee}>{name(c.employee)} · {state.shifts.find(s=>s.id===c.shift)?.date} · dienst {c.shift}. Toewijzing blijft behouden; los het conflict op.</p>)}</section>}
 </section>;
}
export function ShiftFunctions({state,shift,planner,busy,save}:{state:State;shift:Shift;planner:boolean;busy:boolean;save:Save}){
 const employees=useStaffDirectory();
 const name=(id:string)=>employees.find(e=>e.id===id)?.name??id;
 const d=state.deployment!,summary=deploymentCounts(state,shift),[editing,setEditing]=useState(false),[person,setPerson]=useState('');
 const people=[...new Set([shift.coordinator,...state.assignments.filter(a=>a.shift===shift.id).map(a=>a.employee)].filter(Boolean))];
 return <section className="nvo-card grid gap-3" aria-label="Functiebezetting">
 <h3 className="text-xl">Functiebezetting</h3><p className="font-semibold">{summary.uniquePeople} unieke eigen {summary.uniquePeople===1?'medewerker':'medewerkers'} ingepland</p>
 {!summary.configured&&<p>Benodigde aantallen zijn nog niet ingesteld.</p>}
 <div className="grid gap-2">{activeFunctions.map(f=>{const c=summary.counts[f];return <div key={f} className="border rounded-lg p-2 flex flex-wrap justify-between gap-2"><strong>{labels[f]}</strong><span>{c.assigned} ingezet{summary.configured?' / '+c.required+' nodig · '+c.open+' open':''}</span></div>;})}</div>
 {planner&&<><button type="button" className={button} onClick={()=>setEditing(v=>!v)}>{editing?'Aantallen sluiten':'Benodigde aantallen instellen'}</button>{editing&&<form key={shift.id} className="grid gap-2" aria-label="Benodigde aantallen" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await save('function-requirements',{id:shift.id,counts:Object.fromEntries(activeFunctions.map(x=>[x,Number(f.get(x))]))}))setEditing(false);}}>
 {activeFunctions.map(f=><label key={f}>{labels[f]}<input required type="number" min="0" max={f==='coordinator'?1:100} step="1" defaultValue={d.requirements[shift.id]?.[f]??0} name={f} className={field}/></label>)}<button className={primary} disabled={busy}>Aantallen opslaan</button></form>}</>}
 {people.map(p=>{const a=allocationFor(state,shift,p) as Allocation;return <article key={p} className="border rounded-lg p-3 grid gap-2"><strong>{name(p)}</strong><p>{assignmentFunctionNames(a)}{a?.legacy?' · overgenomen proefinzet':''}</p>{planner&&d.conflicts.some(c=>c.shift===shift.id&&c.employee===p)&&<p className="font-semibold">Functiebevoegdheid controleren.</p>}{planner&&<button type="button" className={button} onClick={()=>setPerson(person===p?'':p)}>Inzetfuncties aanpassen</button>}{planner&&person===p&&<form className="grid gap-2" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await save('function-assignment',{id:shift.id,employee:p,primary:f.get('primaryFunction'),additional:f.getAll('additionalFunctions')}))setPerson('');}}><FunctionFields key={shift.id+p} lead={shift.coordinator===p} allocation={a}/><button className={primary} disabled={busy}>Functies voor dienst opslaan</button></form>}</article>;})}
 <p className="text-sm">Inhuur wordt apart bijgehouden; in deze proef wordt geen kwalificatie aan externe personen toegekend.</p>
 </section>;
}
export function OwnDeployment({state,employee,appMode=false}:{state:State;employee:string;appMode?:boolean}){
 const d=state.deployment!,p=d.profiles[employee];
 return <details className="nvo-card" open={appMode||undefined}><summary className="cursor-pointer font-semibold">Mijn inzetfuncties</summary><div className="grid gap-2 mt-3">{p?.functions.length?p.functions.map(f=><p key={f}>{eligibleLabel(p,f)}</p>):<p>Geen inzetfuncties geregistreerd.</p>}
 {state.shifts.filter(s=>d.allocations[s.id+':'+employee]).map(s=><p key={s.id}>{s.date} · {s.start}–{s.end} · {assignmentFunctionNames(d.allocations[s.id+':'+employee])}</p>)}
 {d.conflicts.length>0&&<p>Een bestaande toewijzing vereist controle door de planner. Neem contact op met de planner.</p>}</div></details>;
}
