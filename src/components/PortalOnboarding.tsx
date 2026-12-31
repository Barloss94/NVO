import {useEffect,useRef,useState} from 'react';
import {AlertTriangle,ArrowLeft,CheckCircle2,FileText,Plus,RefreshCw,ShieldCheck,UploadCloud,X} from 'lucide-react';
import {onboardingFileError as fileError,selectOnboardingFiles} from '../lib/portal/onboarding-files.mjs';
import {onboardingCategoryLabels as categories,onboardingDocumentGroups,onboardingNewCategories} from '../lib/portal/onboarding-documents.mjs';

type Call=(path:string,opts?:RequestInit)=>Promise<any>;
type Dossier={id:string;name:string;role:string;created_at:string};
type SavedFile={id:string;dossier_id:string;name:string;category:string;bytes:number;created_at:string;scan_status:string;attempts:number;next_attempt_at:string;review_status:string;reviewed_at:string|null};
type QueueFile={id:string;file:File;category:string;state:'ready'|'uploading'|'failed'|'stored';error?:string;retry?:boolean};
const roles:Record<string,string>={verkeersregelaar:'Verkeersregelaar',coordinator:'Coördinator',planner:'Planner',management:'Management',brl:'BRL-inzet',overig:'Overig'};
const statuses:Record<string,string>={uploading:'Upload nog in verwerking',upload_error:'Upload niet voltooid',waiting:'In scanwachtrij',scanning:'Wordt gescand',clean:'Malwarescan schoon',blocked:'Geblokkeerd',error:'Scan niet beschikbaar'};
const field='block w-full border border-nvo-steel rounded-lg p-2.5 bg-white text-nvo-navy',btn='nvo-button nvo-button--outline',primary='nvo-button nvo-button--primary';
const sizeLabel=(bytes:number)=>bytes<1024?bytes+' B':bytes<1024*1024?(bytes/1024).toFixed(1)+' KiB':(bytes/1024/1024).toFixed(2)+' MiB';
const errorText=(e:unknown)=>e instanceof Error?e.message:'Aanvraag mislukt.';
const body=(x:unknown):RequestInit=>({headers:{'Content-Type':'application/json'},body:JSON.stringify(x)});

export default function PortalOnboarding({call,onEditing}:{call:Call;onEditing?:(editing:boolean)=>void}){
 const [dossiers,setDossiers]=useState<Dossier[]>([]),[saved,setSaved]=useState<SavedFile[]>([]),[configured,setConfigured]=useState(false);
 const [active,setActive]=useState(''),[creating,setCreating]=useState(false),[draftId,setDraftId]=useState(''),[name,setName]=useState(''),[role,setRole]=useState('verkeersregelaar');
 const [queue,setQueue]=useState<QueueFile[]>([]),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [rejectedFiles,setRejectedFiles]=useState<Record<string,{name:string;reason:string}[]>>({});
 const mounted=useRef(false),running=useRef(false),controller=useRef<AbortController|null>(null),refreshId=useRef(0),callRef=useRef(call);callRef.current=call;
 const refresh=async(signal?:AbortSignal)=>{
  const seq=++refreshId.current;
  const data=await callRef.current('onboarding-list',{signal});
  if(mounted.current&&!signal?.aborted&&seq===refreshId.current){setDossiers(data.dossiers??[]);setSaved(data.files??[]);setConfigured(data.scannerConfigured===true);}
 };
 useEffect(()=>{
  mounted.current=true;
  const c=new AbortController();controller.current=c;
  void refresh(c.signal).catch(e=>{if(mounted.current&&!c.signal.aborted)setError(errorText(e));}).finally(()=>{if(mounted.current&&!c.signal.aborted)setLoading(false);});
  return()=>{mounted.current=false;refreshId.current++;controller.current?.abort();};
 },[]);
 const dossier=dossiers.find(d=>d.id===active);
 const files=saved.filter(f=>f.dossier_id===active);
 const pending=files.some(f=>['waiting','scanning','uploading'].includes(f.scan_status));
 useEffect(()=>{
  if(!pending||busy||!active)return;
  const c=new AbortController();let polling=false;
  const timer=setInterval(()=>{if(polling||running.current)return;polling=true;void refresh(c.signal).catch(()=>{}).finally(()=>{polling=false;});},10000);
  return()=>{clearInterval(timer);c.abort();};
 },[pending,busy,active]);
 const dirty=busy||creating||queue.some(q=>q.state!=='stored');
 useEffect(()=>{onEditing?.(dirty);return()=>onEditing?.(false);},[dirty,onEditing]);
 const setItem=(id:string,changes:Partial<QueueFile>)=>{if(mounted.current)setQueue(old=>old.map(q=>q.id===id?{...q,...changes}:q));};
 const resetLocal=()=>{setQueue([]);setRejectedFiles({});setConsent(false);setError('');setNotice('');};
 const back=()=>{if(busy)return;if(dirty&&!window.confirm('Niet-geüploade bestanden verlaten? Opgeslagen bestanden blijven in het dossier.'))return;resetLocal();setCreating(false);setActive('');};
 const start=()=>{resetLocal();setDraftId(crypto.randomUUID());setName('');setRole('verkeersregelaar');setCreating(true);setActive('');};
 const addFiles=(incoming:File[],category:string)=>{
  if(!onboardingNewCategories.includes(category))return;
  const count=files.length+queue.filter(q=>q.state!=='stored'&&!files.some(f=>f.id===q.id)).length;
  const {accepted,rejected}=selectOnboardingFiles(incoming,count);
  const valid:QueueFile[]=accepted.map(file=>({id:crypto.randomUUID(),file,category,state:'ready'}));
  setQueue(old=>[...old,...valid]);setRejectedFiles(old=>({...old,[category]:rejected}));setError('');
 };
 const upload=async()=>{
  if(running.current||!consent||(!creating&&!queue.some(q=>q.state!=='stored')))return;
  if(creating&&!name.trim()){setError('Vul de fictieve naam in.');return;}
  if(queue.some(q=>q.state!=='stored'&&!categories[q.category])){setError('Kies voor elk bestand een categorie.');return;}
  running.current=true;setBusy(true);setError('');setNotice('');
  const c=new AbortController();controller.current=c;refreshId.current++;
  let id=active,succeeded=0,failed=0;
  try{
   if(creating){
    const res=await callRef.current('onboarding-create',{...body({id:draftId,name:name.trim(),role,fictional:true}),signal:c.signal});
    if(c.signal.aborted||!mounted.current)return;
    id=res.dossier.id;setActive(id);setDossiers(old=>[res.dossier,...old.filter(d=>d.id!==id)]);setCreating(false);
   }
   for(const q of queue){
    if(c.signal.aborted||!mounted.current)break;
    if(q.state==='stored')continue;
    setItem(q.id,{state:'uploading',error:undefined});
    try{
     const params=new URLSearchParams({dossier:id,id:q.id,name:q.file.name,category:q.category,fictional:'yes'});
     await callRef.current('onboarding-upload?'+params,{headers:{'Content-Type':'application/octet-stream'},body:q.file,signal:c.signal});
     setItem(q.id,{state:'stored'});succeeded++;
    }catch(e){
     if(c.signal.aborted)break;
     setItem(q.id,{state:'failed',error:errorText(e)});failed++;
     if([401,403,429].includes((e as {status?:number})?.status??0))break;
    }
   }
   if(mounted.current&&!c.signal.aborted){
    setQueue(old=>old.filter(q=>q.state!=='stored'));setNotice(failed?succeeded+' opgeslagen; '+failed+' niet voltooid. Probeer alleen de resterende bestanden opnieuw.':succeeded?succeeded+' bestand(en) opgeslagen in quarantaine. De scans verlopen automatisch.':'Conceptdossier opgeslagen.');
    await refresh(c.signal);
   }
  }catch(e){if(mounted.current&&!c.signal.aborted)setError(errorText(e));}
  finally{running.current=false;if(mounted.current&&!c.signal.aborted)setBusy(false);}
 };
 const retrieve=async()=>{if(running.current)return;setBusy(true);setError('');try{await refresh();}catch(e){setError(errorText(e));}finally{if(mounted.current)setBusy(false);}};
 const retryScan=async(f:SavedFile)=>{
  if(running.current||busy)return;
  running.current=true;setBusy(true);setError('');const c=new AbortController();controller.current=c;refreshId.current++;
  try{await callRef.current('onboarding-retry',{...body({dossier:active,id:f.id,fictional:true}),signal:c.signal});if(mounted.current&&!c.signal.aborted){setNotice('Bestand opnieuw ingepland voor een scan.');await refresh(c.signal);}}
  catch(e){if(mounted.current&&!c.signal.aborted)setError(errorText(e));}finally{running.current=false;if(mounted.current&&!c.signal.aborted)setBusy(false);}
 };
 const review=async(f:SavedFile,decision:'approved'|'rejected')=>{
  if(running.current||busy||!window.confirm(decision==='approved'?'Deze fictieve documentregistratie proefgoedkeuren? Er wordt geen document vrijgegeven.':'Deze fictieve documentregistratie afwijzen?'))return;
  running.current=true;setBusy(true);setError('');
  const c=new AbortController();controller.current=c;refreshId.current++;
  try{await callRef.current('onboarding-review',{...body({dossier:active,id:f.id,decision,fictional:true}),signal:c.signal});if(mounted.current&&!c.signal.aborted){setNotice('Proefbeoordeling opgeslagen.');await refresh(c.signal);}}
  catch(e){if(mounted.current&&!c.signal.aborted)setError(errorText(e));}finally{running.current=false;if(mounted.current&&!c.signal.aborted)setBusy(false);}
 };
 const renderQueueFile=(q:QueueFile)=><div key={q.id} className="border rounded-lg p-2 grid gap-2 min-w-0">
  <div className="flex items-start gap-2"><FileText size={17} className="shrink-0"/><div className="min-w-0 flex-1"><strong className="block break-all">{q.file.name}</strong><small className="block">{categories[q.category]??q.category} · {sizeLabel(q.file.size)} · {q.state==='uploading'?'Wordt geüpload':q.state==='failed'?'Niet voltooid':q.state==='stored'?'Opgeslagen':'Klaar voor upload'}</small></div><button type="button" className={btn} disabled={busy} aria-label={'Verwijder '+q.file.name+' uit '+(categories[q.category]??q.category)} onClick={()=>setQueue(old=>old.filter(x=>x.id!==q.id))}><X size={15}/></button></div>
  {q.error&&<p role="alert">{q.error}</p>}
 </div>;
 if(loading)return <p role="status">Personeelsintake ophalen…</p>;
 return <div className="grid gap-4">
  <div className="portal-section-heading"><div><h3 className="text-xl">{creating?'Nieuwe medewerker':dossier?.name??'Medewerkers aanmaken'}</h3>{dossier&&<p className="portal-muted">{roles[dossier.role]} · conceptdossier</p>}</div><div className="flex flex-wrap gap-2">
   {active||creating?<button type="button" className={btn} disabled={busy} onClick={back}><ArrowLeft size={17}/> Terug</button>:<button type="button" className={primary} onClick={start} disabled={busy||dossiers.length>=10}><Plus size={17}/> Nieuwe medewerker</button>}
   <button type="button" className={btn} disabled={busy} onClick={()=>void retrieve()}><RefreshCw size={17}/> Vernieuwen</button>
  </div></div>
  <p className="text-sm">Uitsluitend fictieve conceptdossiers. Er wordt nog geen personeelsaccount aangemaakt en er worden geen documenten vrijgegeven.</p>
  {!configured&&<p role="status">De scanwachtrij is nog niet geconfigureerd. Bestanden blijven in quarantaine.</p>}
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {!active&&!creating?<><p>{dossiers.length} van maximaal 10 proefdossiers</p>{dossiers.length===0&&<p className="portal-empty">Nog geen conceptdossiers.</p>}
   <div className="portal-record-list">{dossiers.map(d=>{const docs=saved.filter(f=>f.dossier_id===d.id);return <button key={d.id} type="button" className="planning-post-row portal-record-row" onClick={()=>{resetLocal();setActive(d.id);}}><span><strong>{d.name}</strong><small>{roles[d.role]} · {docs.length} documenten</small></span><span className="portal-status-tag">{docs.filter(f=>f.review_status==='approved').length} proefgoedgekeurd</span></button>;})}</div>
  </>:<>
   {creating&&<div className="grid gap-3 md:grid-cols-2"><label>Fictieve naam<input className={field} value={name} onChange={e=>setName(e.target.value)} maxLength={100} disabled={busy} required placeholder="Oefenmedewerker"/></label><label>Functie<select className={field} disabled={busy} value={role} onChange={e=>setRole(e.target.value)}>{Object.entries(roles).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label></div>}
   <div className="border rounded-lg p-3 grid gap-3"><h4 className="font-semibold flex items-center gap-2"><UploadCloud size={19}/> Documenten in één keer toevoegen</h4>
    <p className="text-sm">Selecteer fictieve bestanden per documenttype (PDF, PNG, JPG, TXT; maximaal 25 MiB per bestand). Alle geselecteerde bestanden worden met één actie geüpload.</p>
    <div className="grid gap-3 md:grid-cols-2">
     {onboardingDocumentGroups.map(group=><section key={group.id} aria-label={group.label} className={'border rounded-lg p-3 grid gap-2 min-w-0 '+(group.fields.length>1?'md:col-span-2':'')}>
      <h5 className="font-semibold">{group.label}</h5>
      {group.fields.length>1&&<p className="text-sm portal-muted">Kies de voor- en achterzijde apart, of één bestand met beide zijden.</p>}
      <div className={'grid gap-3 min-w-0 '+(group.fields.length>1?'lg:grid-cols-3':'')}>
       {group.fields.map(slot=>{
        const chosen=queue.filter(q=>q.category===slot.id),rejected=rejectedFiles[slot.id]??[],stored=files.filter(f=>f.category===slot.id).length;
        const label=group.fields.length>1?group.label+' – '+slot.label:group.label;
        return <div key={slot.id} className="grid gap-2 min-w-0 content-start">
         <label className="block min-w-0"><span className="block text-sm font-medium">{slot.label}</span><input type="file" multiple={slot.multiple} accept=".pdf,.png,.jpg,.jpeg,.txt" aria-label={'Upload '+label} disabled={busy} className="block w-full max-w-full" onChange={e=>{addFiles(Array.from(e.target.files??[]),slot.id);e.target.value='';}}/></label>
         {stored>0&&<small className="portal-muted">{stored} bestand(en) geregistreerd in dit dossier</small>}
         {rejected.length>0&&<div role="alert" className="rounded-lg border border-amber-500 p-3 bg-amber-500/10 grid gap-2 min-w-0">
          <div className="flex items-start gap-2"><AlertTriangle size={19} className="shrink-0" aria-hidden="true"/><strong className="flex-1">{rejected.length===1?'Bestand niet toegevoegd':rejected.length+' bestanden niet toegevoegd'}</strong><button type="button" className={btn} aria-label={'Melding sluiten: '+label} onClick={()=>setRejectedFiles(old=>({...old,[slot.id]:[]}))}><X size={15}/></button></div>
          <ul className="grid gap-2">{rejected.map((f,i)=><li key={i} className="min-w-0"><strong className="block break-all">{f.name}</strong><span className="block text-sm">{f.reason}</span></li>)}</ul>
          {queue.length>0&&<p className="text-sm">De overige geselecteerde bestanden blijven klaar voor upload.</p>}
         </div>}
         {chosen.map(renderQueueFile)}
        </div>;
       })}
      </div>
     </section>)}
    </div>
    {queue.filter(q=>!onboardingNewCategories.includes(q.category)).map(renderQueueFile)}
    {queue.length>0&&<p role="status">{queue.length} bestand(en) in de uploadlijst.</p>}
    <label className="flex items-start gap-2"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> Ik gebruik uitsluitend fictieve gegevens en proefdocumenten.</label>
    <button type="button" className={primary} disabled={busy||!consent||creating&&!name.trim()||!creating&&!queue.length} onClick={()=>void upload()}>{busy?'Bezig met opslaan…':creating?(queue.length?'Conceptdossier aanmaken en alle bestanden uploaden':'Conceptdossier aanmaken'):'Alle geselecteerde bestanden uploaden'}</button>
   </div>
   {active&&<section className="grid gap-3" aria-label="Opgeslagen proefdocumenten"><div className="flex items-center gap-2"><ShieldCheck size={20}/><h4 className="font-semibold">Documenten en scanstatus</h4></div>
    <p>{files.filter(f=>['clean','blocked','error'].includes(f.scan_status)).length} van {files.length} opgeslagen documenten hebben een definitief scanresultaat.</p>
    {!files.length&&<p className="portal-empty">Nog geen bestanden opgeslagen in dit dossier.</p>}
    {files.map(f=><div key={f.id} className="border rounded-lg p-3 grid gap-2 min-w-0"><div className="flex flex-wrap items-start gap-2"><FileText size={18}/><div className="flex-1 min-w-0"><strong className="break-all">{f.name}</strong><small className="block">{categories[f.category]} · {sizeLabel(f.bytes)}</small></div><span className="portal-status-tag">{statuses[f.scan_status]??'In quarantaine'}</span></div>
     {f.scan_status==='waiting'&&f.attempts>0&&<p className="text-sm">Tijdelijke scanfout. Nieuwe poging volgt automatisch ({f.attempts}/5).</p>}
     {f.scan_status==='upload_error'&&<label>Hetzelfde bestand opnieuw selecteren<input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" disabled={busy||queue.some(q=>q.id===f.id)} className="block max-w-full" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const issue=fileError(file);if(issue||file.name!==f.name||file.size!==f.bytes){setError(issue||'Selecteer exact hetzelfde bestand.');return;}setQueue(old=>[...old,{id:f.id,file,category:f.category,state:'ready',retry:true}]);}}/></label>}
     {f.scan_status==='clean'&&f.review_status==='pending'&&<div className="flex flex-wrap gap-2"><button type="button" className={btn} disabled={busy} onClick={()=>void review(f,'approved')}><CheckCircle2 size={16}/> Proefgoedkeuren</button><button type="button" className={btn} disabled={busy} onClick={()=>void review(f,'rejected')}>Afwijzen</button></div>}
     {f.review_status==='approved'&&<p className="text-sm">Proefgoedgekeurd · niet vrijgegeven</p>}
     {f.review_status==='rejected'&&<p className="text-sm">Afgewezen · voeg indien nodig alleen een vervangend document toe.</p>}
     {f.scan_status==='error'&&<button type="button" className={btn} disabled={busy} onClick={()=>void retryScan(f)}>Opnieuw scannen</button>}
     {['blocked','error'].includes(f.scan_status)&&<p className="text-sm">Niet vrijgegeven. Voeg indien nodig een nieuw document toe; andere bestanden blijven behouden.</p>}
    </div>)}
   </section>}
  </>}
 </div>;
}


