import {useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';
import {noticeMeta} from '../lib/portal/notifications.mjs';
import type {WorkforceState} from './WorkforceAvailability';
type Notice=WorkforceState['notices'][number];
export type NoticeSnapshot={version:number;notices:Notice[];organizationActions?:Record<string,number>};
type ReadResult=NoticeSnapshot&{previousVersion:number;planningChanged:boolean};
type Call=(path:string,opts?:RequestInit)=>Promise<any>;
type Destination='planning'|'availability'|'requests'|'open-services';
const actionLabels:Record<string,string>={document:'Documenten en bevestigingen',certificate:'Certificaten met naderende einddatum',task:'Taken',material:'Materialen en kleding',expense:'Declaraties',absence:'Afwezigheid',training:'Opleidingen'};
const button='nvo-button nvo-button--outline';
const primary='nvo-button nvo-button--primary';
const format=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'medium',timeStyle:'short'});
const body=(value:unknown):RequestInit=>({headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
export default function PortalNotifications({version,notices,organizationActions,call,busy,onRead,onNavigate,onOrganization}:{version:number;notices:Notice[];organizationActions?:Record<string,number>;call:Call;busy:boolean;onRead:(result:ReadResult)=>void;onNavigate:(destination:Destination)=>void;onOrganization?:(kind:string)=>void}){
 const [snapshot,setSnapshot]=useState<NoticeSnapshot>({version,notices}),[open,setOpen]=useState(false),[filter,setFilter]=useState<'unread'|'all'>('unread'),[limit,setLimit]=useState(20),[working,setWorking]=useState(false),[feedback,setFeedback]=useState('');
 const [org,setOrg]=useState(organizationActions);
 useEffect(()=>{setOrg(organizationActions);},[organizationActions]);
 const ref=useRef({call,busy,working}),last=useRef(Date.now()),inFlight=useRef(false),mounted=useRef(true);
 ref.current={call,busy,working};
 const merge=(data:NoticeSnapshot)=>{if(mounted.current)setSnapshot(old=>data.version>=old.version?{version:data.version,notices:data.notices}:old);};
 useEffect(()=>{merge({version,notices});},[version,notices]);
 const refresh=async(manual=false)=>{
  if(inFlight.current||ref.current.busy||ref.current.working&&!manual||!manual&&document.visibilityState!=='visible')return;
  inFlight.current=true;last.current=Date.now();
  try{const data=await ref.current.call('notifications');merge(data);if(mounted.current){if(data.organizationActions!==undefined)setOrg(data.organizationActions);setFeedback('');}}
  catch{if(mounted.current)setFeedback('Meldingen tijdelijk niet bijgewerkt. Vernieuw indien nodig de planning.');}
  finally{inFlight.current=false;}
 };
 useEffect(()=>{
  mounted.current=true;
  const tick=()=>{if(Date.now()-last.current>=60000)void refresh();};
  const timer=window.setInterval(tick,60000);
  document.addEventListener('visibilitychange',tick);
  return()=>{mounted.current=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',tick);};
 },[]);
 const actionCount=Object.values(org??{}).reduce((a,b)=>a+b,0);
 const unread=snapshot.notices.filter(n=>!n.readAt).length;
 const rows=[...snapshot.notices].filter(n=>filter==='all'||!n.readAt).sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id)),shown=rows.slice(0,limit);
 const mark=async(ids:string[])=>{
  if(!ids.length||busy||working)return;
  setWorking(true);setFeedback('');
  try{const data:ReadResult=await call('notifications-read',body({version:snapshot.version,ids}));merge(data);if(mounted.current)onRead(data);}
  catch(e){if(mounted.current)setFeedback((e as Error).message);if((e as {status?:number}).status===409){await refresh(true);if(mounted.current)setFeedback('De meldingen zijn gewijzigd. Selecteer de gewenste melding opnieuw.');}}
  finally{if(mounted.current)setWorking(false);}
 };
 return <section className="nvo-card grid gap-3" aria-label="Meldingencentrum">
  <button className="flex items-center justify-between gap-3 text-left w-full" type="button" aria-expanded={open} aria-controls="portal-notifications-content" onClick={()=>setOpen(!open)}>
   <span className="flex items-center gap-2 font-semibold text-lg"><Bell aria-hidden="true" size={22}/> Meldingen</span>
   <span aria-live="polite" className={'rounded-full px-3 py-1 text-sm '+(unread?'bg-nvo-navy text-white':'border border-nvo-steel')}>{unread} ongelezen{actionCount>0?' · '+actionCount+' open acties':''}</span>
  </button>
  {feedback&&<p role="status" className="text-sm">{feedback}</p>}
  <div id="portal-notifications-content" hidden={!open} className={open?'grid gap-3':'hidden'}>
   <div className="flex flex-wrap gap-2">
    <button className={filter==='unread'?primary:button} aria-pressed={filter==='unread'} type="button" onClick={()=>{setFilter('unread');setLimit(20);}}>Ongelezen</button>
    <button className={filter==='all'?primary:button} aria-pressed={filter==='all'} type="button" onClick={()=>{setFilter('all');setLimit(20);}}>Alle meldingen</button>
    <button className={button} type="button" disabled={busy||working} onClick={()=>void refresh(true)}>Meldingen vernieuwen</button>
   </div>
   {!!actionCount&&<section aria-label="Open acties personeelszaken" className="grid gap-2 rounded-lg border p-3"><h3 className="font-semibold">Open acties personeelszaken</h3>{Object.entries(org??{}).map(([k,n])=><button type="button" key={k} className={button} onClick={()=>{setOpen(false);onOrganization?.(k);}}>{actionLabels[k]??k} · {n}</button>)}<p className="text-xs">Open acties blijven zichtbaar tot de betreffende handeling is afgehandeld.</p></section>}
   {shown.some(n=>!n.readAt)&&<button type="button" className={button} disabled={busy||working} onClick={()=>void mark(shown.filter(n=>!n.readAt).map(n=>n.id))}>Zichtbare meldingen als gelezen</button>}
   {!shown.length&&<p>{filter==='unread'?'Geen ongelezen meldingen.':'Nog geen persoonlijke meldingen.'}</p>}
   {shown.map(n=>{const meta=noticeMeta(n);return <article key={n.id} className={'grid gap-2 rounded-lg border p-3 break-words '+(!n.readAt?'border-nvo-teal':'border-nvo-steel')}>
    <div className="flex items-start justify-between gap-2 flex-wrap"><strong>{n.title}</strong><span className="text-xs">{meta.category}{meta.important?' · Belangrijk':''}{!n.readAt?' · Ongelezen':''}</span></div>
    <p>{n.message}</p><time dateTime={n.at} className="text-sm">{format.format(new Date(n.at))}</time>
    <div className="flex flex-wrap items-center gap-2"><button type="button" className="underline text-sm font-semibold" onClick={()=>{setOpen(false);onNavigate(meta.destination as Destination);}}>Naar {meta.destination==='availability'?'beschikbaarheid en vakantie':meta.destination==='requests'?'personeelsverzoeken':meta.destination==='open-services'?'open diensten':'diensten'}</button>
    {!n.readAt&&<button type="button" disabled={busy||working} className={button} onClick={()=>void mark([n.id])}>Markeer als gelezen</button>}</div>
   </article>;})}
   {rows.length>limit&&<button type="button" className={button} onClick={()=>setLimit(n=>n+20)}>Meer meldingen tonen</button>}
  </div>
 </section>;
}
