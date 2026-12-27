import {useEffect,useState} from 'react';
import type {DemoIdentity} from './DemoIdentitySwitcher';
type Kind='document'|'certificate'|'task'|'material'|'expense'|'absence'|'training';
type Revision={number:number;title:string;text:string;confirmation:'none'|'read'|'sign';at:string;actor:string};
type Entry={id:string;kind:Kind;title:string;status:string;person?:string;category?:string;scope?:{type:string;id:string};revisions?:Revision[];publishedVersion?:number|null;confirmations?:{actor:string;number:number;mode:string;at:string;name?:string}[];history:{actor:string;action:string;at:string;number?:number}[];start?:string;end?:string;due?:string;date?:string;note?:string;decisionNote?:string;quantity?:number;size?:string;cents?:number};
type View={version:number;asOf:string;manager:boolean;planner:boolean;employee:string|null;roster:{id:string;name:string}[];scopes:null|{projects:{id:string;name:string}[];shifts:{id:string;name:string}[];posts:{id:string;name:string}[]};records:Entry[]};
const kinds:Record<Kind,string>={document:'Documenten en kennisbank',certificate:'Certificaten',task:'Taken',material:'Materialen en kleding',expense:'Declaraties',absence:'Afwezigheid',training:'Opleidingen'};
const categories={personnel:'Personeelsdossier',contract:'Contract',payroll:'Loonstrook',certificate:'Certificaatdocument',knowledge:'Kennisbank',announcement:'Mededeling',instruction:'Werkinstructie',other:'Overig'};
const statuses:Record<string,string>={draft:'Concept',published:'Gepubliceerd',archived:'Gearchiveerd',active:'Geldig registeritem',revoked:'Ingetrokken',open:'Open',completed:'Afgerond',issued:'Uitgegeven',received:'Ontvangen','return-requested':'Retour aangevraagd',returned:'Retour ontvangen',pending:'Ter beoordeling',approved:'Goedgekeurd',rejected:'Afgewezen',withdrawn:'Ingetrokken',reported:'Gemeld',closed:'Afgesloten',planned:'Gepland',acknowledged:'Bevestigd',cancelled:'Geannuleerd'};
const actions:Record<string,string>={create:'Aangemaakt',revise:'Nieuwe versie',publish:'Publiceren',archive:'Archiveren',confirm:'Bevestigd',revoke:'Intrekken',complete:'Afronden',reopen:'Heropenen',acknowledge:'Ontvangst bevestigen',requestReturn:'Retour aanvragen',return:'Retour registreren',approve:'Goedkeuren',reject:'Afwijzen',withdraw:'Intrekken',close:'Afsluiten',cancel:'Annuleren'};
const field='block w-full border border-nvo-steel rounded-lg p-2.5 bg-white text-nvo-navy',btn='nvo-button nvo-button--outline',primary='nvo-button nvo-button--primary';
const currency=(n:number)=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n/100);
const fmt=(v:string)=>v.slice(0,10).split('-').reverse().join('-');
const dateField=(name:string,label:string,value:string,required=true)=><label>{label}<input className={field} type="date" name={name} defaultValue={value} required={required}/></label>;
function ConfirmField({value='none'}:{value?:string}){return <label>Bevestiging<select name="confirmation" className={field} defaultValue={value}><option value="none">Geen</option><option value="read">Gelezen bevestigen</option><option value="sign">Digitale proefondertekening</option></select></label>;}
function DocumentFields({revision}:{revision?:Revision}){return <><label>Titel<input name="title" className={field} required maxLength={120} defaultValue={revision?.title}/></label><label>Documenttekst<textarea name="text" className={field} rows={7} maxLength={6000} required defaultValue={revision?.text}/></label><ConfirmField value={revision?.confirmation}/></>;}
export default function OrganizationHub({call,identity}:{call:(path:string,opts?:RequestInit)=>Promise<any>;identity:DemoIdentity}){
 const [view,setView]=useState<View|null>(null),[tab,setTab]=useState<Kind>('document'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[create,setCreate]=useState(false),[scope,setScope]=useState('person'),[filter,setFilter]=useState(''),[edit,setEdit]=useState(''),[activeAction,setAction]=useState<{id:string;action:string}|null>(null);
 const refresh=async()=>{setBusy(true);setError('');try{setView(await call('organization-view'));}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 useEffect(()=>{void refresh();},[]);
 const change=async(action:string,record:Record<string,unknown>)=>{if(!view||busy)return false;setBusy(true);setError('');setNotice('');try{setView(await call('organization-change',{headers:{'Content-Type':'application/json'},body:JSON.stringify({version:view.version,action,record})}));setNotice('Wijziging opgeslagen.');setEdit('');setAction(null);return true;}catch(e){setError((e as Error).message);return false;}finally{setBusy(false);}};
 if(!view)return <section className="nvo-card grid gap-2"><p role="status">{busy?'Gegevens ophalen…':'Organisatie'}</p>{error&&<p role="alert">{error}</p>}<button onClick={()=>void refresh()} className={btn} disabled={busy}>Opnieuw ophalen</button></section>;
 const allowed=(Object.keys(kinds) as Kind[]).filter(k=>view.manager||view.planner?view.manager||['document','certificate'].includes(k):true);
 const canCreate=view.manager? !['expense','absence'].includes(tab):!!view.employee&&['expense','absence'].includes(tab);
 const records=view.records.filter(r=>r.kind===tab&&(!filter||r.person===filter||r.scope?.type==='person'&&r.scope.id===filter));
 const name=(id?:string)=>view.roster.find(p=>p.id===id)?.name??(id===view.employee?'Jezelf':id??'');
 const createRecord=(f:FormData)=>{const s=(k:string)=>String(f.get(k)??''),common={kind:tab,person:view.manager?s('person'):view.employee,title:s('title')};
  if(tab==='document')return {kind:tab,title:s('title'),category:s('category'),scope:{type:scope,id:scope==='company'?'':s('scopeId')},text:s('text'),confirmation:s('confirmation')};
  if(tab==='certificate')return {...common,start:s('start'),end:s('end')};
  if(tab==='task')return {...common,due:s('due'),note:s('note')};
  if(tab==='material')return {...common,size:s('size'),quantity:Number(s('quantity'))};
  if(tab==='expense')return {kind:tab,person:view.employee,category:s('category'),date:s('date'),cents:Math.round(Number(s('amount').replace(',','.'))*100),note:s('note')};
  if(tab==='absence')return {kind:tab,person:view.employee,start:s('start'),end:s('end')};
  return {...common,date:s('date'),note:s('note')};
 };
 const act=(r:Entry,a:string)=>{if(['approve','reject','close'].includes(a)){setAction({id:r.id,action:a});return;}void change(a,{id:r.id});};
 const transitions=(r:Entry):string[]=>{
  if(view.manager){if(r.kind==='certificate'&&r.status==='active')return ['revoke'];if(r.kind==='task'&&r.status==='completed')return ['reopen'];if(r.kind==='material'&&r.status==='return-requested')return ['return'];if(r.kind==='expense'&&r.status==='pending')return ['approve','reject'];if(r.kind==='absence'&&r.status==='reported')return ['close'];if(r.kind==='training'&&r.status==='acknowledged')return ['complete'];if(r.kind==='training'&&r.status==='planned')return ['cancel'];}
  if(r.person!==view.employee)return [];
  if(r.kind==='task'&&r.status==='open')return ['complete'];if(r.kind==='material'&&r.status==='issued')return ['acknowledge'];if(r.kind==='material'&&r.status==='received')return ['requestReturn'];if(r.kind==='expense'&&r.status==='pending')return ['withdraw'];if(r.kind==='training'&&r.status==='planned')return ['acknowledge'];return [];
 };
 return <section className="nvo-card grid gap-4" aria-label="Organisatie en personeelszaken">
 <p className="text-sm">Testomgeving – uitsluitend fictieve gegevens. Documenttekst en ondertekening zijn proefregistraties; geen uitbetaling of medische gegevens.</p>
 <nav className="flex flex-wrap gap-2" aria-label="Organisatieonderdelen">{allowed.map(k=><button key={k} className={tab===k?primary:btn} aria-pressed={tab===k} onClick={()=>{setTab(k);setCreate(false);setEdit('');setFilter('');setAction(null);}}>{kinds[k]}</button>)}</nav>
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xl">{kinds[tab]}</h3><button className={btn} disabled={busy} onClick={()=>void refresh()}>Vernieuwen</button></div>
 {error&&<p role="alert" className="font-semibold">{error}</p>}<p role="status">{busy?'Bezig…':notice}</p>
 {(view.manager||view.planner)&&<label>Filter op medewerker<select className={field} value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Alle medewerkers en algemene documenten</option>{view.roster.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
 {canCreate&&<button className={primary} onClick={()=>setCreate(!create)}>{create?'Invoer sluiten':'Nieuw toevoegen'}</button>}
 {canCreate&&create&&<form key={tab} className="border rounded-lg p-3 grid gap-3" onSubmit={async e=>{e.preventDefault();if(await change('create',createRecord(new FormData(e.currentTarget))))setCreate(false);}}>
 {tab==='document'?<><label>Categorie<select className={field} name="category">{Object.entries(categories).map(([v,n])=><option value={v} key={v}>{n}</option>)}</select></label><label>Bestemd voor<select className={field} value={scope} onChange={e=>setScope(e.target.value)}><option value="person">Eén medewerker</option><option value="company">Hele organisatie</option><option value="project">Project</option><option value="shift">Dienst</option><option value="post">Post binnen een dienst</option></select></label>{scope!=='company'&&<label>Ontvanger<select key={scope} className={field} name="scopeId" required><option value="">Kies</option>{(scope==='person'?view.roster:scope==='project'?view.scopes?.projects:scope==='shift'?view.scopes?.shifts:view.scopes?.posts)?.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}<DocumentFields/><p className="text-sm">Een document wordt eerst als concept opgeslagen. Publiceer daarna de juiste versie. Bestandsuploads blijven in de bestaande quarantaine.</p></>:<>
 {view.manager&&<label>Medewerker<select name="person" className={field} required defaultValue={filter}><option value="">Kies medewerker</option>{view.roster.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
 {!['expense','absence'].includes(tab)&&<label>Naam / omschrijving<input name="title" className={field} required maxLength={120}/></label>}
 {tab==='certificate'&&<>{dateField('start','Geldig vanaf',view.asOf)}{dateField('end','Geldig tot','')}</>}
 {tab==='task'&&<>{dateField('due','Uiterste datum',view.asOf)}<label>Toelichting<textarea className={field} name="note" maxLength={500}/></label></>}
 {tab==='material'&&<><label>Maat / kenmerk<input name="size" className={field} maxLength={40}/></label><label>Aantal<input name="quantity" className={field} type="number" min="1" max="100" defaultValue="1" required/></label></>}
 {tab==='expense'&&<><label>Categorie<select className={field} name="category"><option value="travel">Reiskosten</option><option value="parking">Parkeren</option><option value="meal">Maaltijd</option><option value="other">Overig</option></select></label>{dateField('date','Datum',view.asOf)}<label>Bedrag in euro<input type="number" step="0.01" min="0.01" max="10000" name="amount" className={field} required/></label><label>Zakelijke toelichting (geen bankgegevens)<textarea className={field} name="note" maxLength={500} required/></label></>}
 {tab==='absence'&&<>{dateField('start','Afwezig vanaf',view.asOf)}{dateField('end','Verwacht einde (optioneel)','',false)}<p>Vermeld geen medische reden. De melding verandert je diensten niet automatisch.</p></>}
 {tab==='training'&&<>{dateField('date','Opleidingsdatum',view.asOf)}<label>Instructie<textarea name="note" className={field} maxLength={500}/></label></>}
 </>}<button disabled={busy} className={primary}>Opslaan</button></form>}
 {!records.length&&<p>Geen onderdelen in deze selectie.</p>}
 {records.map(r=>{const revision=r.revisions?.at(-1),published=r.revisions?.find(v=>v.number===r.publishedVersion),confirm=published?.confirmation&&published.confirmation!=='none'&&!r.confirmations?.some(c=>c.actor===identity.id&&c.number===published.number);
 return <article className="border border-nvo-steel rounded-lg p-3 grid gap-3 min-w-0" key={r.id}>
 <div><h4 className="font-bold break-words">{r.title}</h4><p className="text-sm">{statuses[r.status]??r.status}{r.person?' · '+name(r.person):r.scope?.type==='person'?' · '+name(r.scope.id):''}</p></div>
 {r.kind==='document'&&revision&&<><p className="text-sm">{categories[r.category as keyof typeof categories]??r.category} · Versie {revision.number}{r.publishedVersion?' · gepubliceerd: '+r.publishedVersion:''}</p>
 <details><summary className="cursor-pointer">Document openen</summary><p className="whitespace-pre-wrap break-words mt-3">{revision.text}</p></details>
 {view.manager&&r.status!=='archived'&&<div className="flex flex-wrap gap-2"><button className={btn} onClick={()=>setEdit(edit===r.id?'':r.id)}>Nieuwe versie</button>{r.publishedVersion!==revision.number&&<button disabled={busy} className={primary} onClick={()=>void change('publish',{id:r.id,number:revision.number})}>Publiceren</button>}<button className={btn} disabled={busy} onClick={()=>{if(window.confirm('Document archiveren?'))void change('archive',{id:r.id});}}>Archiveren</button></div>}
 {edit===r.id&&<form className="grid gap-2" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void change('revise',{id:r.id,title:f.get('title'),text:f.get('text'),confirmation:f.get('confirmation')});}}><DocumentFields revision={revision}/><button className={primary} disabled={busy}>Nieuwe versie opslaan</button></form>}
 {!view.manager&&view.employee&&confirm&&published&&<button disabled={busy} className={primary} onClick={()=>{if(window.confirm(published.confirmation==='sign'?'Ik bevestig deze fictieve documentversie digitaal (geen juridische handtekening).':'Ik bevestig dat ik deze documentversie heb gelezen.'))void change('confirm',{id:r.id,number:published.number,mode:published.confirmation,accepted:true});}}>{published.confirmation==='sign'?'Proefondertekening bevestigen':'Gelezen bevestigen'}</button>}
 {!!r.confirmations?.length&&<details><summary>Bevestigingen ({r.confirmations.length})</summary>{r.confirmations.map(c=><p key={c.actor+':'+c.number}>{view.manager?(c.name??c.actor):'Jij'} · versie {c.number} · {c.mode==='sign'?'proefondertekend':'gelezen'} · {fmt(c.at)}</p>)}</details>}</>}
 {r.kind==='certificate'&&<p>{fmt(r.start!)} – {fmt(r.end!)}{r.status==='active'?' · '+(r.end!<view.asOf?'Verlopen':r.start!>view.asOf?'Nog niet geldig':Date.parse(r.end!)-Date.parse(view.asOf)<=30*86400000?'Verloopt binnen 30 dagen':'Geldig'):''}</p>}
 {r.kind==='task'&&<p>Uiterlijk {fmt(r.due!)}</p>}
 {r.kind==='material'&&<p>Aantal {r.quantity}{r.size?' · '+r.size:''}</p>}
 {r.kind==='expense'&&<p>{currency(r.cents!)} · {fmt(r.date!)}</p>}
 {r.kind==='absence'&&<p>Vanaf {fmt(r.start!)}{r.end?' tot '+fmt(r.end):''}</p>}
 {r.kind==='training'&&<p>{fmt(r.date!)}</p>}
 {r.note&&<p className="whitespace-pre-wrap break-words">{r.note}</p>}{r.decisionNote&&<p>Toelichting besluit: {r.decisionNote}</p>}
 <div className="flex flex-wrap gap-2">{transitions(r).map(a=><button key={a} className={btn} disabled={busy} onClick={()=>act(r,a)}>{actions[a]}</button>)}</div>
 {activeAction?.id===r.id&&<form className="grid gap-2" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void change(activeAction.action,{id:r.id,...(activeAction.action==='close'?{end:f.get('end')}:{note:f.get('note')})});}}>{activeAction.action==='close'?dateField('end','Einddatum',view.asOf):<label>Toelichting<textarea name="note" className={field} maxLength={500} required={activeAction.action==='reject'}/></label>}<button className={primary} disabled={busy}>{actions[activeAction.action]}</button></form>}
 {!!r.history.length&&<details><summary>Historie</summary>{r.history.map((h,n)=><p key={n}>{fmt(h.at)} · {actions[h.action]??h.action}{h.number?' · versie '+h.number:''}</p>)}</details>}
 </article>;})}
 </section>;
}
