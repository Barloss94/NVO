import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowDown,ArrowUp,CalendarDays,CalendarCheck,Settings2,Star,Cake,ShieldCheck,ClipboardList,ArrowRight} from 'lucide-react';
import type {DemoIdentity} from './DemoIdentitySwitcher';
import {defaultDashboardPreferences,nextOwnDuty,shortcutLabels,widgetLabels} from '../lib/portal/dashboard-model.mjs';
import {functionLabels} from '../lib/portal/deployment-functions.mjs';
import {initialPlanning} from '../lib/portal/planning.mjs';
import type {OpenServiceState} from './OpenServices';
import type {WorkforceState} from './WorkforceAvailability';
import type {DeploymentState} from './DeploymentFunctions';
export type PortalTheme='system'|'light'|'dark';
type Preferences={theme:PortalTheme;widgets:string[];favorites:string[];birthdayOptIn:boolean};
type Snapshot={version:number;preferences:Preferences;options:{widgets:string[];shortcuts:string[];birthday:boolean};birthdays:{name:string;date:string}[];ownBirthday:string|null;organization?:Record<string,number>};
type State=ReturnType<typeof initialPlanning>&{openServices?:OpenServiceState;workforce?:WorkforceState;deployment?:DeploymentState};
type Call=(path:string,opts?:RequestInit)=>Promise<any>;
const primary='nvo-button nvo-button--primary',button='nvo-button nvo-button--outline';
const widgetName=(key:string)=>(widgetLabels as Record<string,string>)[key]??key;
const shortcutName=(key:string)=>(shortcutLabels as Record<string,string>)[key]??key;
const dateLabel=(date:string)=>new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
const birthdayLabel=(date:string)=>new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date('2000-'+date+'T00:00:00Z'));
const payload=(data:unknown):RequestInit=>({headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
export default function PersonalDashboard({identity,state,active,reloadKey,call,onNavigate,onTheme}:{identity:DemoIdentity;state:State;active:boolean;reloadKey:number;call:Call;onNavigate:(key:string,shiftId?:string)=>void;onTheme:(theme:PortalTheme)=>void}){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[draft,setDraft]=useState<Preferences|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const current=useRef({call,onTheme});current.current={call,onTheme};
 const mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const load=async()=>{setBusy(true);setError('');setSnapshot(s=>s?{...s,birthdays:[]}:null);try{const data:Snapshot=await current.current.call('dashboard');if(!mounted.current)return;setSnapshot(data);current.current.onTheme(data.preferences.theme);}
 catch(e){if(mounted.current){setError((e as Error).message);setSnapshot(s=>s?{...s,birthdays:[]}:null);}}finally{if(mounted.current)setBusy(false);}};
 useEffect(()=>{if(active){setDraft(null);void load();}},[active,identity.id,reloadKey]);
 useEffect(()=>{if(!active)return;const refresh=()=>{if(document.visibilityState==='visible'&&!draft&&!busy)void load();};document.addEventListener('visibilitychange',refresh);return()=>document.removeEventListener('visibilitychange',refresh);},[active,draft,busy]);
 const persist=async()=>{if(!draft||!snapshot||busy)return;setBusy(true);setError('');setNotice('');try{const data:Snapshot=await current.current.call('dashboard-save',payload({version:snapshot.version,preferences:draft}));if(!mounted.current)return;setSnapshot(data);setDraft(null);current.current.onTheme(data.preferences.theme);setNotice('Dashboardinstellingen opgeslagen.');}catch(e){if(mounted.current)setError((e as Error).message);}finally{if(mounted.current)setBusy(false);}};
 const move=(index:number,delta:number)=>setDraft(d=>{if(!d)return d;const list=[...d.widgets],to=index+delta;if(to<0||to>=list.length)return d;[list[index],list[to]]=[list[to],list[index]];return {...d,widgets:list};});
 if(!active)return null;
 const navigate=(key:string,shiftId?:string)=>onNavigate(key,shiftId);
 const next=nextOwnDuty(state,identity);
 const employee=identity.employeeId;
 const profile=employee?state.workforce?.profiles?.[employee]:undefined;
 const funcs=employee?state.deployment?.profiles?.[employee]?.functions??[]:[];
 const widgets:Record<string,{icon:typeof CalendarDays;content:React.ReactNode}>={
  'next-duty':{icon:CalendarDays,content:next?<><p className="text-sm">{next.active?'Dienst in uitvoering':dateLabel(next.date)}</p><p className="text-lg font-bold">{next.project}</p><p>{next.start} – {next.end}{next.overnight?' (volgende dag)':''}</p><button className={button} onClick={()=>navigate('duties',next.id)}>Bekijk dienst <ArrowRight size={16}/></button></>:<><p>Geen aankomende vrijgegeven diensten.</p><button className={button} onClick={()=>navigate('duties')}>Bekijk mijn diensten</button></>},
  'open-services':{icon:CalendarCheck,content:<><p className="text-3xl font-semibold tabular-nums">{state.openServices?.vacancies?.length??0}</p><p>Passende openstaande diensten</p><button className={button} onClick={()=>navigate('open-services')}>Bekijk open diensten</button></>},
  'availability':{icon:CalendarCheck,content:<><p>{profile?.weekly?.length?'Standaardweek ingesteld':'Nog geen standaardweek ingesteld'}</p><button className={button} onClick={()=>navigate('availability')}>Mijn beschikbaarheid</button></>},
  'functions':{icon:ShieldCheck,content:<><p>{funcs.length?funcs.map(f=>(functionLabels as Record<string,string>)[f]??f).join(' · '):'Geen functies geregistreerd'}</p><button className={button} onClick={()=>navigate('functions')}>Bekijk inzetfuncties</button></>},
  'incidents':{icon:ClipboardList,content:<><p className="text-3xl font-semibold tabular-nums">{state.incidents?.filter(i=>i.reporter===employee).length??0}</p><button className={button} onClick={()=>navigate('incidents')}>Mijn meldingen bekijken</button></>},
  'birthdays':{icon:Cake,content:<>{snapshot?.birthdays.length?snapshot.birthdays.map((b,i)=><div key={i} className="flex items-center justify-between flex-wrap gap-1 border-b pb-2"><span>{b.name}</span><strong>{birthdayLabel(b.date)}</strong></div>):<p>Geen vrijwillig gedeelde verjaardagen.</p>}<p className="text-xs">Uitsluitend fictieve oefenverjaardagen.</p></>}
 };
 return <section aria-label="Persoonlijk dashboard" className="grid gap-4">
  {!draft&&<header className="portal-dashboard-settings flex items-center justify-end gap-3 flex-wrap"><button className={button} disabled={!snapshot||busy} onClick={()=>{setDraft(snapshot?structuredClone(snapshot.preferences):null);setNotice('');}}><Settings2 size={18}/> Dashboard aanpassen</button></header>}
  {error&&<div role="alert" className="nvo-card grid gap-2"><p>{error}</p><button className={button} disabled={busy} onClick={()=>{setDraft(null);void load();}}>Dashboard vernieuwen</button></div>}
  {notice&&<p role="status">{notice}</p>}
  {!snapshot?<p role="status">{busy?'Dashboard laden…':'Dashboardinstellingen zijn nog niet beschikbaar.'}</p>:<>
  {draft&&<section aria-label="Dashboard aanpassen" className="nvo-card grid gap-4"><div className="planning-editor-header"><button className={button} disabled={busy} onClick={()=>setDraft(null)}><ArrowLeft size={17}/> Terug</button><h3>Dashboard aanpassen</h3></div>
   <label>Weergavemodus <select aria-label="Weergavemodus" className="block border rounded-lg p-2 w-full" value={draft.theme} onChange={e=>setDraft({...draft,theme:e.target.value as PortalTheme})}><option value="system">Systeeminstelling</option><option value="light">Licht</option><option value="dark">Donker</option></select></label>
   {!!snapshot.options.widgets.length&&<div className="grid gap-2"><h4 className="font-bold">Zichtbare widgets</h4>{draft.widgets.map((key,i)=><div className="flex items-center flex-wrap gap-2 border rounded-lg p-2" key={key}><span className="flex-1 font-semibold">{widgetName(key)}</span><button aria-label={widgetName(key)+' omhoog'} type="button" className={button} disabled={i===0} onClick={()=>move(i,-1)}><ArrowUp size={18}/></button><button aria-label={widgetName(key)+' omlaag'} type="button" className={button} disabled={i===draft.widgets.length-1} onClick={()=>move(i,1)}><ArrowDown size={18}/></button><button type="button" aria-label={widgetName(key)+' verbergen'} className={button} onClick={()=>setDraft({...draft,widgets:draft.widgets.filter(x=>x!==key)})}>Verbergen</button></div>)}
   {snapshot.options.widgets.filter(key=>!draft.widgets.includes(key)).map(key=><button key={key} type="button" className={button} onClick={()=>setDraft({...draft,widgets:[...draft.widgets,key]})}>{widgetName(key)} toevoegen</button>)}</div>}
   <fieldset className="grid gap-2 border rounded-lg p-3"><legend className="font-bold">Favoriete snelkoppelingen</legend>{snapshot.options.shortcuts.map(key=><label key={key} className="flex gap-2 items-center"><input type="checkbox" checked={draft.favorites.includes(key)} onChange={e=>setDraft({...draft,favorites:e.target.checked?[...draft.favorites,key]:draft.favorites.filter(x=>x!==key)})}/>{shortcutName(key)}</label>)}</fieldset>
   {snapshot.options.birthday&&<fieldset className="grid gap-2 border rounded-lg p-3"><legend className="font-bold">Vrijwillige verjaardagsvermelding</legend><p className="text-sm">Je fictieve proefverjaardag is {snapshot.ownBirthday?birthdayLabel(snapshot.ownBirthday):'niet ingesteld'}. Alleen andere oefenmedewerkers zien je naam en dag/maand als je dit toestaat. Je kunt je toestemming altijd intrekken.</p><label className="flex items-start gap-2"><input type="checkbox" checked={draft.birthdayOptIn} onChange={e=>setDraft({...draft,birthdayOptIn:e.target.checked})}/>Mijn verjaardagsvermelding toestaan</label></fieldset>}
   <div className="flex gap-2 flex-wrap"><button className={primary} disabled={busy} onClick={()=>void persist()}>Instellingen opslaan</button><button className={button} disabled={busy} onClick={()=>setDraft(null)}>Annuleren</button><button className={button} disabled={busy} onClick={()=>setDraft({...defaultDashboardPreferences(identity),theme:'system',birthdayOptIn:draft.birthdayOptIn})}>Standaardindeling herstellen</button></div>
  </section>}
  {!draft&&<>{snapshot.organization&&<section className="nvo-card grid gap-3" aria-label="Personeelszaken actieoverzicht"><h3>Open acties personeelszaken</h3>{Object.keys(snapshot.organization).length?<div className="grid gap-2 sm:grid-cols-2">{Object.entries(snapshot.organization).map(([k,n])=><button key={k} className={button} onClick={()=>navigate('organization:'+k)}>{({document:'Documenten',certificate:'Certificaten met naderende einddatum',task:'Taken',material:'Materialen',expense:'Declaraties',absence:'Afwezigheid',training:'Opleidingen'} as Record<string,string>)[k]??k} · {n}</button>)}</div>:<p>Geen open acties.</p>}</section>}

  <div className="portal-dashboard-widgets grid sm:grid-cols-2 gap-3">{snapshot.preferences.widgets.map(key=>{const widget=widgets[key];if(!widget)return null;const Icon=widget.icon;return <article aria-label={widgetName(key)} key={key} className="nvo-card portal-dashboard-widget grid gap-2 content-start" data-widget={key}><h3 className="flex items-center gap-2"><Icon size={20} aria-hidden="true"/>{widgetName(key)}</h3>{widget.content}</article>;})}</div>
  <section className="nvo-card grid gap-3" aria-label="Snelkoppelingen"><h3 className="flex gap-2 items-center"><Star size={20}/> Favorieten</h3>{snapshot.preferences.favorites.length?<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">{snapshot.preferences.favorites.map(key=><button key={key} className={button} onClick={()=>navigate(key)}>{shortcutName(key)} <ArrowRight size={16}/></button>)}</div>:<p>Geen favorieten ingesteld.</p>}<details><summary className="cursor-pointer font-semibold">Alle snelkoppelingen</summary><div className="grid gap-2 mt-3 sm:grid-cols-2">{snapshot.options.shortcuts.map(key=><button key={key} className={button} onClick={()=>navigate(key)}>{shortcutName(key)}</button>)}</div></details></section></>}
  </>}
 </section>;
}
