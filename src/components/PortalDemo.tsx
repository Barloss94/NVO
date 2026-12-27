import './portal-dashboard.css';
import type {PortalTheme} from './PersonalDashboard';
import {useEffect,useMemo,useState} from 'react';
import PortalPlanning from './PortalPlanning';
import DemoIdentitySwitcher,{type DemoIdentity} from './DemoIdentitySwitcher';
import {createDemoIdentityClient} from '../lib/portal/demo-identity-client.mjs';
import {getCmsToken,setCmsToken,subscribeCmsSession,cmsSessionRequest,logoutCms} from '../lib/cms/browser-session';
import {allowedPosts,documentsFor,plans,routes,uploadContext} from '../lib/portal/model.mjs';
import {FileText,CalendarDays,FolderOpen,UploadCloud,ShieldCheck,ArrowUpRight,LogOut,LayoutDashboard,FlaskConical} from 'lucide-react';
type Route=keyof typeof routes;
type Item={id:string;name:string;bytes:number;route:Route;created_at:string;scan_status:string;reviewed:boolean;context:{type:string;links:Record<string,string>;review:boolean}};
const api='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-portal-demo/';
const labels:Record<string,string>={'vast-01':'Vaste post 01','vast-03':'Vaste post 03',meerdere:'Meerdere posten (01 en 03)',flex:'Flex – alle posten','flex-noord':'Beperkte flex – noord','niet-ingepland':'Niet ingepland'};
const status:Record<string,string>={waiting:'In quarantaine · wacht op scanner',clean:'Malwarescan schoon · vrijgave nog niet ingeschakeld',blocked:'Geblokkeerd',error:'Scan niet beschikbaar · in quarantaine'};
export default function PortalDemo(){
 const [theme,setTheme]=useState<PortalTheme|null>(null);
 const [section,setSection]=useState<'documents'|'planning'>('planning');
 const [token,setToken]=useState(''),[authorized,setAuthorized]=useState(false),[checking,setChecking]=useState(true),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [route,setRoute]=useState<Route>('dienst'),[plan,setPlan]=useState('flex'),[post,setPost]=useState('01'),[items,setItems]=useState<Item[]>([]),[query,setQuery]=useState(''),[selected,setSelected]=useState(''),[file,setFile]=useState<File|null>(null),[consent,setConsent]=useState(false),[notice,setNotice]=useState(''),[scanner,setScanner]=useState(false);
 const [mode,setMode]=useState<'loading'|'legacy'|'scoped'|'error'>('loading'),[identities,setIdentities]=useState<DemoIdentity[]>([]),[identity,setIdentity]=useState<DemoIdentity|null>(null),[switching,setSwitching]=useState(false),[retry,setRetry]=useState(0);
 const call=async(t:string,path:string,opts:RequestInit={})=>{
  const r=await fetch(api+path,{...opts,method:'POST',headers:{'X-NVO-Test-Session':t,...opts.headers},credentials:'omit',cache:'no-store',redirect:'error'});
  const data=await r.json();if(r.status===401&&getCmsToken('demo')===t)setCmsToken('demo','');if(!r.ok)throw Object.assign(Error(data.error||'Aanvraag mislukt.'),{status:r.status});return data;
 };
 const client=useMemo(()=>createDemoIdentityClient((operation:string,body:unknown)=>call(token,operation,{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})),[token]);
 const scopedCall=async(path:string,opts:RequestInit={})=>{
  const headers=new Headers(opts.headers);
  if(mode==='scoped'){
   if(!identity)throw Error('Kies een testaccount.');
   if(path==='notifications'||path==='profile'){
    // Silent reads must not renew the identity or extend the parent session.
    const current=client.current();
    if(!current||current.id!==identity.id||current.expiresAt<=Date.now())throw Error('Vernieuw de planning om het portaal opnieuw op te vragen.');
    headers.set('X-NVO-Demo-Identity',current.token);
   }else headers.set('X-NVO-Demo-Identity',await client.token(identity.id));
  }
  return call(token,path,{...opts,headers:Object.fromEntries(headers)});
 };
 const load=async(t:string)=>{const d=await scopedCall('list');if(getCmsToken('demo')===t){setItems(d.items||[]);setScanner(d.scanner===true);}};
 useEffect(()=>{
  let active=true;let serial=0;let expiry:ReturnType<typeof setTimeout>|undefined;
  const sync=async()=>{clearTimeout(expiry);const t=getCmsToken('demo'),seq=++serial;setToken(t);setAuthorized(false);setTheme(null);setItems([]);setFile(null);setSelected('');setConsent(false);setChecking(Boolean(t));
   if(!t)return;
   try{const r=await cmsSessionRequest('demo','session-status',t,{method:'POST'});const d=await r.json();if(!active||seq!==serial||getCmsToken('demo')!==t)return;if(!r.ok||d.role!=='demo-admin'){if(r.status===401||r.status===403)setCmsToken('demo','');throw Error('Geen toegang tot het oefenportaal.');}setAuthorized(true);if(Number.isFinite(Date.parse(d.expiresAt)))expiry=setTimeout(()=>{if(getCmsToken('demo')===t)setCmsToken('demo','');},Math.max(0,Date.parse(d.expiresAt)-Date.now()));}
   catch(e){if(active&&seq===serial)setError(String((e as Error).message));}finally{if(active&&seq===serial)setChecking(false);}
  };
  const unsubscribe=subscribeCmsSession(()=>void sync());void sync();return()=>{active=false;clearTimeout(expiry);unsubscribe();};
 },[]);
 useEffect(()=>{
  if(!authorized||!token)return;
  let active=true;setMode('loading');setIdentity(null);setIdentities([]);setError('');setSection('planning');
  (async()=>{try{
   const list=await client.list() as DemoIdentity[];
   if(!active)return;
   setIdentities(list);
   if(!list.length)throw Error('Er zijn geen actieve testaccounts.');
   const selected=list.find(i=>i.id==='admin')??list[0];
   await client.select(selected.id);
   if(active){setIdentity(selected);setMode('scoped');}
  }catch(e){if(active){
   if((e as {status?:number}).status===404){setMode('legacy');}
   else{setMode('error');setError((e as Error).message);}
  }}})();
  return()=>{active=false;client.clear();};
 },[authorized,token,client,retry]);
 const selectIdentity=async(next:DemoIdentity)=>{
  if(switching||busy)return;
  setSwitching(true);setError('');
  try{await client.select(next.id);if(getCmsToken('demo')!==token)return;setIdentity(next);setTheme(null);setSection('planning');setItems([]);setFile(null);setConsent(false);setSelected('');setNotice('');}
  catch(e){setError((e as Error).message);}
  finally{setSwitching(false);}
 };
 useEffect(()=>{if(authorized&&(mode==='legacy'||mode==='scoped'&&identity?.role==='admin')&&section==='documents')void load(token).catch(e=>setError(e.message));},[authorized,token,mode,identity,section]);
 const login=async()=>{setBusy(true);setError('');try{const r=await fetch('https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms-test/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'info@nvo.academy',password}),credentials:'omit',cache:'no-store',redirect:'error'});const d=await r.json();if(!r.ok||d.role!=='demo-admin'||typeof d.testToken!=='string')throw Error(d.error||'Inloggen mislukt.');setPassword('');setCmsToken('demo',d.testToken);}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 let context:ReturnType<typeof uploadContext>|null=null;
 try{context=uploadContext(route,plan,route==='post'?post:'');}catch{}
 const docs=documentsFor(plan,route).filter(d=>d.name.toLowerCase().includes(query.toLowerCase()));
 const doc=docs.find(d=>d.id===selected);
 const changeRoute=(r:Route)=>{setRoute(r);setSelected('');setFile(null);setConsent(false);setNotice('');};
 const upload=async(sample=false)=>{
  if(!context||busy||(!sample&&(!file||!consent)))return;
  const f=sample?new File(['NVO oefenbestand – fictieve gegevens.'], 'NVO-oefenbestand.txt',{type:'text/plain'}):file!;
  if(f.size>5*1024*1024||!f.size){setNotice('Kies een bestand van 1 byte tot 5 MB.');return;}
  setBusy(true);setNotice('');setError('');
  try{const params=new URLSearchParams({route,plan,post:route==='post'?post:'',name:f.name});const result=await scopedCall('upload?'+params,{headers:{'Content-Type':'application/octet-stream'},body:f});setNotice(result.scan_status==='waiting'?'Bestand privé opgeslagen in quarantaine. Er is nog geen scanner aangesloten.':status[result.scan_status]||'Bestand verwerkt.');setFile(null);setConsent(false);await load(token);}catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 };
 const base=import.meta.env.BASE_URL.replace(/\/$/,'');
 const header=<header className="portal-app-header"><div className="portal-brand"><a href={base+'/'} aria-label="NVO website"><img src={base+'/images/branding/NVO%20Logo%20Dark%20NB-320.webp'} alt="NVO" width="104" height="60"/></a><span>Medewerkersportaal</span></div><nav className="portal-app-actions" aria-label="Account en website"><a href={base+'/'} className="portal-header-link"><ArrowUpRight size={17} aria-hidden="true"/><span>Website</span></a>{authorized&&<><a className="portal-header-link" href={base+'/beheer/'}><span>Websitebeheer</span></a><button type="button" className="portal-header-link" onClick={async()=>{if(!await logoutCms('demo'))setError('Lokaal uitgelogd. De server kon de sessie niet direct beëindigen.');}}><LogOut size={18} aria-hidden="true"/><span>Uitloggen</span></button></>}</nav></header>;
 if(checking)return <div className="portal-app nvo-portal-theme" data-theme="light">{header}<p className="p-8" role="status">Beveiligde sessie controleren…</p></div>;
 if(!authorized)return <div className="portal-app nvo-portal-theme" data-theme="light">{header}<div className="portal-login"><section className="nvo-card portal-login-card grid gap-4"><span className="portal-test-label"><FlaskConical size={16}/> Oefenomgeving</span><h1>Inloggen</h1><p>Log in met het bestaande NVO-testaccount. U kunt daarna ook naar Websitebeheer zonder opnieuw in te loggen.</p><form className="grid gap-3" onSubmit={e=>{e.preventDefault();void login();}}><p className="font-semibold">info@nvo.academy</p><label>Wachtwoord<input className="block w-full border rounded p-3" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="nvo-button nvo-button--primary" disabled={busy}>Inloggen</button></form>{error&&<p role="status">{error}</p>}</section></div></div>;
 return <div className="portal-app nvo-portal-theme" data-theme={theme??'system'}>{header}<div className="portal-app-inner">
 <div className="portal-test-toolbar"><div className="portal-test-label"><FlaskConical size={18} aria-hidden="true"/><span>Oefenomgeving · uitsluitend fictieve gegevens</span></div>{mode==='scoped'&&<DemoIdentitySwitcher items={identities} selected={identity?.id??''} busy={switching||busy} onSelect={next=>void selectIdentity(next)}/>}</div>
 {mode==='loading'||mode==='error'?<section className="nvo-card"><p role="status">{mode==='loading'?'Testaccounts laden…':error}</p>{mode==='error'&&<button className="nvo-button nvo-button--outline" onClick={()=>setRetry(r=>r+1)}>Opnieuw proberen</button>}</section>:<>
 {mode==='scoped'&&error&&<p role="alert">{error}</p>}
 {(mode==='legacy'||identity?.role==='admin')&&<div className="portal-admin-tabs" aria-label="Oefenonderdelen"><button type="button" aria-pressed={section==='planning'} className="portal-admin-tab" onClick={()=>setSection('planning')}><LayoutDashboard size={18}/>Planning</button><button type="button" aria-pressed={section==='documents'} className="portal-admin-tab" onClick={()=>setSection('documents')}><FolderOpen size={18}/>Documenten en proefuploads</button></div>}
 {switching?<p role="status">Testaccount wisselen…</p>:section==='planning'?<PortalPlanning key={identity?.id??'legacy'} identity={identity??undefined} call={scopedCall} onTheme={setTheme}/>:<><p className="text-sm">Vaste oefenscenario’s voor documentroutes en veilige uploads. Bij Planning vindt u de dynamische project- en postinstructies. {scanner?'Scanner ingesteld; bestanden blijven afgeschermd.':'Geen VPS aangesloten: echte uploads blijven privé in quarantaine en zijn niet te openen.'} Gebruik uitsluitend fictieve gegevens.</p>
 <div className="grid gap-5 md:grid-cols-[235px_minmax(0,1fr)]"><aside className="nvo-card self-start"><h2 className="text-xl mb-3">Documenten</h2><nav aria-label="Portaalmenu" className="grid gap-2">{(Object.keys(routes) as Route[]).map(r=><button type="button" key={r} aria-current={r===route?'page':undefined} onClick={()=>changeRoute(r)} className={'text-left rounded-lg px-3 py-2 '+(r===route?'bg-nvo-navy text-white':'border border-nvo-steel')}>{routes[r].label}</button>)}</nav></aside>
 <div className="grid gap-5 min-w-0"><section className="nvo-card grid gap-4"><div className="flex gap-2 items-center"><CalendarDays size={23}/><h2 className="text-xl">Oefeninzet</h2></div><p>Oefenmedewerker 01 · Festival Haarlem · 12:00–22:00</p><label htmlFor="portal-plan">Inzet</label><select id="portal-plan" className="block w-full border rounded p-3" value={plan} onChange={e=>{const p=e.target.value;setPlan(p);setPost(allowedPosts(p)[0]?.id||'');setSelected('');setNotice('');}}>{plans.map(p=><option key={p} value={p}>{labels[p]}</option>)}</select></section>
 <section className="nvo-card grid gap-3"><div className="flex gap-2 items-center"><FolderOpen size={23}/><h2 className="text-xl">{routes[route].label}</h2></div><label>Document zoeken<input className="block w-full border rounded p-3" value={query} onChange={e=>setQuery(e.target.value)}/></label>{docs.length===0&&<p>Geen voorbeelddocumenten beschikbaar via deze route.</p>}{docs.map(d=><button className="border rounded-lg text-left p-3 flex items-center gap-3" key={d.id} type="button" onClick={()=>setSelected(d.id)}><FileText size={22} className="shrink-0"/><span>{d.name}<small className="block">Voorbeelddocument · {d.scope}</small></span></button>)}{doc&&<div className="rounded-lg border border-nvo-teal p-3"><strong>{doc.name}</strong><p>Dit is een fictieve documentverwijzing om de toegangsroute te demonstreren. Geen echte instructie of personeelsdocument.</p><button className="underline" onClick={()=>setSelected('')}>Sluiten</button></div>}</section>
 <section className="nvo-card grid gap-3"><div className="flex gap-2 items-center"><UploadCloud size={23}/><h2 className="text-xl">Bestand toevoegen</h2></div>{route==='post'&&allowedPosts(plan).length>0&&<label>Post<select className="block w-full border rounded p-3" value={post} onChange={e=>setPost(e.target.value)}>{allowedPosts(plan).map(p=><option key={p.id} value={p.id}>{p.id} – {p.name}</option>)}</select></label>}{context?<><p>Documenttype: <strong>{context.type}</strong></p><dl className="grid gap-1">{Object.entries(context.links).map(([k,v])=><div key={k} className="flex flex-wrap gap-2"><dt className="capitalize font-semibold">{k}:</dt><dd>{String(v)}</dd></div>)}</dl><p>{context.review?'Inhoudelijke goedkeuring vereist na veiligheidscontrole.':'Na veiligheidscontrole gelden de documentrechten.'}</p><button type="button" className="nvo-button nvo-button--primary" disabled={busy} onClick={()=>void upload(true)}>Ingebouwd oefenbestand uploaden</button><label>Eigen fictief testbestand (PDF, PNG, JPG, TXT; max. 5 MB)<input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" className="block max-w-full" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);e.target.value='';}}/></label>{file&&<p className="break-all">{file.name}</p>}<label className="flex items-start gap-2"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Ik gebruik geen echte personeels- of vertrouwelijke gegevens.</label><button className="nvo-button nvo-button--outline" disabled={!file||!consent||busy} onClick={()=>void upload()}>Testbestand uploaden</button></>:<p>Deze uploadroute is niet beschikbaar zonder geldige inzet of post.</p>}<p role="status">{busy?'Bezig…':notice}</p></section>
 <section className="nvo-card grid gap-3"><div className="flex gap-2 items-center"><ShieldCheck size={23}/><h2 className="text-xl">Mijn proefuploads</h2></div><button className="nvo-button nvo-button--outline" onClick={()=>void load(token).catch(e=>setError(e.message))}>Vernieuwen</button>{items.length===0&&<p>Nog geen uploads.</p>}{items.map(i=><div key={i.id} className="border rounded p-3 break-words"><strong>{i.name}</strong><p>{i.context.type} · {routes[i.route]?.label}</p><p>{Object.values(i.context.links).join(' · ')}</p><p>{status[i.scan_status]||'In quarantaine'}</p><small>{new Date(i.created_at).toLocaleString('nl-NL')} · {i.bytes} bytes</small></div>)}<p role="status">{error}</p></section></div></div></>}</>}</div></div>;
}
