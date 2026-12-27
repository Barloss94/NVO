import IdentitySecurity from './IdentitySecurity';
import PersonalDetails,{type Details,type ProfilePanel} from './PersonalDetails';
import {useEffect,useRef,useState} from 'react';
import {ShieldAlert,Phone} from 'lucide-react';
import type {DemoIdentity} from './DemoIdentitySwitcher';
type Call=(path:string,opts?:RequestInit)=>Promise<any>;
type Contact={name:string;phone:string;relation:string;planner:boolean;coordinator:boolean};
type Target={identity:string;name:string;shift:string|null};
type Account={reason:string;contacted:string;action:string;details:string;at?:string};
type Audit={id:string;actor:string;target:string;shift:string|null;at:string;own:boolean;requiresAccount:boolean;received?:boolean;account?:Account|null};
type Duty={id:string;date:string;start:string;end:string;project:string;closedAt:string|null;canClose:boolean;pending:Audit[]};
type Model={version:number;profile:Contact|null;targets:Target[];audit:Audit[];duties:Duty[];details?:Details;securityEnabled?:boolean};
type Reveal={id:string;name:string;phone:string;relation:string;expiresAt:string;target:Target};
const field='block w-full border border-nvo-steel rounded-lg p-2.5 bg-white text-nvo-navy',btn='nvo-button nvo-button--outline',primary='nvo-button nvo-button--primary';
const blank:Contact={name:'',phone:'',relation:'',planner:false,coordinator:false};
const stamp=(v:string)=>new Date(v).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'});
const post=(body:unknown)=>({headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function Closure({duty,busy,submit}:{duty:Duty;busy:boolean;submit:(shift:string,accounts:unknown[])=>Promise<void>}){
 return <section className="nvo-card grid gap-3"><h3 className="font-bold">Dienstafsluiting · {duty.project}</h3><p>{duty.date} · {duty.start}–{duty.end}</p>
 {duty.closedAt?<p role="status">Dienstadministratie afgesloten op {stamp(duty.closedAt)}.</p>:<form className="grid gap-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void submit(duty.id,duty.pending.map(a=>({id:a.id,reason:f.get(a.id+'-reason'),contacted:f.get(a.id+'-contacted'),action:f.get(a.id+'-action'),details:f.get(a.id+'-details')})));}}>
 {duty.pending.length>0?<p className="font-semibold">{duty.pending.length} noodraadpleging(en) verplicht verantwoorden. Uitchecken staat hier los van.</p>:<p>Geen openstaande noodraadplegingen.</p>}
 {duty.pending.map(a=><fieldset key={a.id} className="grid gap-2 border rounded-lg p-3"><legend className="font-bold">{a.target} · {stamp(a.at)}</legend>
 <label>Reden van raadpleging<textarea required maxLength={500} className={field} name={a.id+'-reason'}/></label>
 <label>Contact opgenomen?<select required className={field} name={a.id+'-contacted'} defaultValue=""><option value="">Maak een keuze</option><option value="yes">Ja</option><option value="no">Nee</option></select></label>
 <label>Ondernomen actie<textarea required maxLength={500} className={field} name={a.id+'-action'}/></label>
 <label>Aanvullende bijzonderheden (optioneel)<textarea maxLength={500} className={field} name={a.id+'-details'}/></label></fieldset>)}
 {!duty.canClose&&<p>Definitief afsluiten kan na uitchecken of einde dienst.</p>}
 <button type="submit" className={primary} disabled={busy||!duty.canClose}>Dienstadministratie definitief afsluiten</button></form>}
 </section>;
}
export default function EmergencyProfile({call,identity,profile,planning,shift,revision,onDashboard,onProfile}:{call:Call;identity:DemoIdentity;profile:boolean;planning:boolean;shift?:string;revision:number;onDashboard:()=>void;onProfile:()=>void}){
 const [model,setModel]=useState<Model|null>(null),[contact,setContact]=useState<Contact>(blank),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reveal,setReveal]=useState<Reveal|null>(null);
 const [panel,setPanel]=useState<ProfilePanel|null>(null);
 const generation=useRef(0),context=useRef(0),dirty=useRef(false),mounted=useRef(true);
 const load=async()=>{const token=++generation.current;try{const next=await call('profile') as Model;if(!mounted.current||token!==generation.current)return;setModel(next);if(!dirty.current&&next.profile)setContact(next.profile);setReveal(old=>old&&!next.targets.some(t=>t.identity===old.target.identity&&t.shift===old.target.shift)?null:old);}catch(e){if(mounted.current&&token===generation.current){setError((e as Error).message);setReveal(null);setModel(null);}}};
 useEffect(()=>{mounted.current=true;const visibility=()=>{context.current++;setReveal(null);if(!document.hidden)void load();};const timer=window.setInterval(()=>{if(!document.hidden)void load();},60000);document.addEventListener('visibilitychange',visibility);void load();return()=>{mounted.current=false;generation.current++;window.clearInterval(timer);document.removeEventListener('visibilitychange',visibility);};},[]);
 useEffect(()=>{context.current++;setReveal(null);void load();},[profile,planning,shift,revision]);
 useEffect(()=>{if(!reveal)return;const timeout=window.setTimeout(()=>setReveal(null),Math.max(0,Math.min(300000,Date.parse(reveal.expiresAt)-Date.now())));return()=>window.clearTimeout(timeout);},[reveal]);
 const change=(patch:Partial<Contact>)=>{dirty.current=true;setContact(old=>({...old,...patch}));};
 const run=async(operation:string,body:unknown,success:(data:any)=>void)=>{if(busy)return;setBusy(true);setError('');setNotice('');generation.current++;try{const data=await call(operation,post(body));if(mounted.current)success(data);}catch(e){if(mounted.current){setError((e as Error).message);setReveal(null);if(operation==='emergency-reveal')void load();}}finally{if(mounted.current)setBusy(false);}};
 const save=(value:Contact)=>{if(!model)return;void run('profile-save',{version:model.version,contact:value},next=>{dirty.current=false;setModel(next);setContact(next.profile??blank);setNotice('Noodcontactinstellingen opgeslagen.');});};
 const open=(target:Target)=>{if(!window.confirm('Ik raadpleeg deze gegevens vanwege een noodsituatie.'))return;const initialContext=context.current;setReveal(null);void run('emergency-reveal',{target:target.identity,shift:target.shift,confirmed:true},data=>{if(initialContext===context.current&&!document.hidden)setReveal({...data,target});void load();});};
 const close=async(shift:string,accounts:unknown[])=>{await run('emergency-close',{shift,accounts},next=>{setModel(next);setNotice('Dienstadministratie afgesloten.');});};
 const tabs:[ProfilePanel,string][]=[...(model?.details?.own?([['overview','Persoonsgegevens'],['contact','Contactgegevens']] as [ProfilePanel,string][]):[]),...(model?.details?.own||model?.details?.canReview?([['requests','Wijzigingsverzoeken']] as [ProfilePanel,string][]):[]),...(model?.profile||model?.targets.some(t=>t.shift===null)||identity.id==='admin'?([['emergency','Noodcontacten']] as [ProfilePanel,string][]):[]),...(model?.securityEnabled?([['security','Accountbeveiliging']] as [ProfilePanel,string][]):[]),...(model?.details?([['settings','Instellingen']] as [ProfilePanel,string][]):[])];
 const selected=tabs.some(([id])=>id===panel)?panel!:tabs[0]?.[0]??'emergency';
 const targets=model?.targets.filter(t=>t.shift===null?profile&&selected==='emergency'||planning:planning&&t.shift===shift)??[];
 const duties=model?.duties.filter(d=>planning&&d.id===shift||profile&&selected==='emergency'&&d.pending.length>0)??[];
 const relevantAudit=model?.audit.filter(a=>a.received||identity.id==='admin')??[];
 return <>
 {error&&<p role="alert" className="nvo-card">{error} <button type="button" className={btn} onClick={()=>void load()}>Profiel vernieuwen</button></p>}
 {notice&&<p role="status">{notice}</p>}
 {relevantAudit.length>0&&<details className="nvo-card" open><summary className="font-bold">Noodcontactmeldingen ({relevantAudit.length})</summary><div className="grid gap-2 mt-2">{relevantAudit.map(a=><article key={a.id} className="border rounded-lg p-3"><p>{stamp(a.at)} · {a.actor} raadpleegde het noodcontact van {a.target}.</p>{identity.id==='admin'&&a.shift&&<p>{a.account?<><strong>Verantwoording:</strong> {a.account.reason} · Contact: {a.account.contacted==='yes'?'ja':'nee'} · Actie: {a.account.action}{a.account.details?' · '+a.account.details:''}</>: 'Verantwoording dienstafsluiting nog niet ontvangen.'}</p>}</article>)}</div></details>}
 {!profile&&model?.details?.canReview&&model.details.requests.some(r=>r.status==='pending')&&<section className="nvo-card grid gap-2"><p role="status" className="font-semibold">{model.details.requests.filter(r=>r.status==='pending').length} openstaande profielwijziging(en)</p><button type="button" className={btn} onClick={onProfile}>Profielwijzigingen beoordelen</button></section>}
 {profile&&<section aria-label="Mijn profiel" className="nvo-card grid gap-4"><div className="portal-section-heading"><div><h2 className="text-xl">Mijn profiel</h2><p>{identity.label} · {identity.role==='admin'?'Management (hoofdbeheerder)':identity.role==='planner'?'Planner':identity.role==='coordinator'?'Coördinator':'Verkeersregelaar'}</p></div></div>{tabs.length>0&&<nav aria-label="Profielonderdelen" className="planning-tabs portal-subtabs">{tabs.map(([id,label])=><button type="button" key={id} aria-pressed={selected===id} onClick={()=>{setPanel(id);setReveal(null);context.current++;}}>{label}</button>)}</nav>}
 {model?.details&&<PersonalDetails details={model.details} version={model.version} busy={busy} submit={(op,body,success)=>run(op,body,next=>{setModel(next);success(next);})} onDashboard={onDashboard} panel={selected}/>}
 {model?.securityEnabled&&selected==='security'&&<IdentitySecurity call={call}/>}
 {!model?<p>Profiel wordt geladen…</p>:model.profile&&<form hidden={selected!=='emergency'} className="planning-editor-form" onSubmit={e=>{e.preventDefault();save(contact);}}><h3 className="font-bold">Noodcontact (vrijwillig)</h3><p>Gebruik in deze test uitsluitend fictieve gegevens. Management heeft automatisch toegang bij registratie.</p>
 <label>Naam noodcontact<input maxLength={100} className={field} value={contact.name} onChange={e=>change({name:e.target.value})}/></label>
 <label>Telefoonnummer noodcontact<input type="tel" maxLength={32} className={field} value={contact.phone} onChange={e=>change({phone:e.target.value})}/></label>
 <label>Relatie (optioneel)<input maxLength={60} className={field} value={contact.relation} onChange={e=>change({relation:e.target.value})}/></label>
 <fieldset className="grid gap-2"><legend className="font-bold">Toegang bij noodsituaties</legend><p>Management: altijd bevoegd wanneer je een noodcontact registreert.</p>
 <label className="flex items-center gap-2"><input type="checkbox" checked={contact.planner} onChange={e=>change({planner:e.target.checked})}/> Bevoegde planners</label>
 <label className="flex items-center gap-2"><input type="checkbox" checked={contact.coordinator} onChange={e=>change({coordinator:e.target.checked})}/> Mijn toegewezen coördinator tijdens mijn dienst</label></fieldset>
 <div className="flex flex-wrap gap-2"><button className={primary} disabled={busy}>Noodcontact opslaan</button>{model.profile.phone&&<button type="button" className={btn} disabled={busy} onClick={()=>{if(window.confirm('Noodcontact verwijderen?'))save(blank);}}>Noodcontact verwijderen</button>}</div></form>}
 </section>}
 {targets.length>0&&<section aria-label="Noodcontacten" className="nvo-card grid gap-3"><h3 className="text-xl flex items-center gap-2"><ShieldAlert size={20}/> Noodcontacten</h3>{targets.map(t=><article key={t.identity+':'+t.shift} className="border rounded-lg p-3 grid gap-2"><strong>{t.name}</strong><button type="button" className={btn} disabled={busy} onClick={()=>open(t)}>Noodcontact tonen · {t.name}</button>{reveal?.target.identity===t.identity&&reveal.target.shift===t.shift&&<div role="status" className="grid gap-2"><p>{reveal.name}{reveal.relation?' · '+reveal.relation:''}</p><p>{reveal.phone}</p><a className={primary} href={'tel:'+reveal.phone}><Phone size={18}/> Bellen</a><button type="button" className={btn} onClick={()=>setReveal(null)}>Gegevens verbergen</button><p className="text-sm">Maximaal vijf minuten zichtbaar. Alleen voor de noodsituatie.</p></div>}</article>)}</section>}
 {duties.map(d=><Closure key={d.id+':'+d.pending.map(a=>a.id).join(',')} duty={d} busy={busy} submit={close}/>)}
 </>;
}
