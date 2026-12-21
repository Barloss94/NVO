import {useEffect,useRef,useState} from 'react';
import {imageAsDataUrl,previewAlbum,previewFile,renderPreview,type PreviewRecord,type PreviewIndex,type PreviewTemplate,type PreviewPhoto} from '../lib/cms/preview';
import type {Kind,Payload} from '../lib/cms/model';
import {copyRegistry} from '../lib/cms/copy-registry';

type Props={kind:Kind;id:string;payload:Payload;records:PreviewRecord[];mediaAlt?:Record<string,string>;loadImage:(id:string,signal:AbortSignal)=>Promise<Blob>;onClose:()=>void};
const base=import.meta.env.BASE_URL.replace(/\/$/,'');
const templateBase=base+'/beheer/voorbeelden/';
async function json<T>(name:string,signal:AbortSignal):Promise<T>{
 const response=await fetch(templateBase+name,{signal,credentials:'omit',cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('Websitesjabloon niet beschikbaar. Probeer opnieuw na een nieuwe sitebuild.');
 return response.json();
}
export default function CmsWebsitePreview({kind,id,payload,records,mediaAlt,loadImage,onClose}:Props){
 const ref=useRef<HTMLDialogElement>(null),[size,setSize]=useState<'desktop'|'mobile'>('desktop'),[html,setHtml]=useState(''),[error,setError]=useState(''),[note,setNote]=useState('');
 const current=useRef({kind,id,payload,records,mediaAlt,loadImage});current.current={kind,id,payload,records,mediaAlt,loadImage};
 // The preview is a snapshot of unsaved form state when opened, not a second save operation.
 useEffect(()=>{
  const dialog=ref.current;dialog?.showModal();const abort=new AbortController();
  const data=current.current;
  (async()=>{
   const index=await json<PreviewIndex>('index.json',abort.signal);
   const name=previewFile(index,data.kind,data.payload);
   const template=await json<PreviewTemplate>(name,abort.signal);
   if(!template||typeof template.html!=='string'||template.html.length>2_000_000)throw Error('Ongeldig websitesjabloon.');
   const gallery=['album','photo'].includes(data.kind)?previewAlbum(data.kind,data.id,data.payload,data.records):null;
   const requested=gallery?gallery.photos:data.payload.asset?[{id:String(data.payload.asset),alt:String(data.payload.alt||data.mediaAlt?.[String(data.payload.asset)]||data.payload.title||'Gekozen foto')}]:[];
   const photos:PreviewPhoto[]=[];let failed=0,total=0;
   // Limit preview memory; it does not affect the actual album contents.
   for(const p of requested.slice(0,20)){
    if(abort.signal.aborted)return;
    try{const blob=await data.loadImage(p.id,abort.signal);total+=blob.size;if(total>40*1024*1024){failed++;break;}photos.push({...p,src:await imageAsDataUrl(blob)});}catch{if(abort.signal.aborted)return;failed++;}
   }
   if(abort.signal.aborted)return;
   setNote([requested.length>20?'De eerste 20 foto’s worden getoond.':'',failed?'Niet alle foto’s konden worden geladen.':''].filter(Boolean).join(' '));
   setHtml(renderPreview({template,kind:data.kind,payload:data.payload,records:data.records,photos,album:gallery?.album,origin:window.location.origin,base}));
  })().catch(e=>{if(!abort.signal.aborted)setError(e instanceof Error?e.message:'Voorbeeld laden mislukt.');});
  return()=>{abort.abort();if(dialog?.open)dialog.close();};
 },[]);
 const key=String(payload.block||'');const seo=kind==='page'&&copyRegistry[key]?.kind==='meta';
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();onClose();}} aria-labelledby="cms-preview-title" className="m-auto w-[min(96vw,1280px)] max-w-none max-h-[94dvh] rounded-xl bg-nvo-ice text-nvo-navy p-0 backdrop:bg-nvo-navy/70">
  <div className="sticky top-0 z-10 bg-white border-b border-nvo-steel p-4 grid gap-2">
   <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="cms-preview-title" className="text-xl">Websitevoorbeeld · niet gepubliceerd</h2><button type="button" className="nvo-button nvo-button--outline" onClick={onClose}>Sluiten</button></div>
   <p className="text-sm">Dezelfde paginasjablonen en huisstijl als de website. Conceptwijzigingen blijven privé. Overige en dynamische inhoud is voorbeeldinhoud; formulieren, links en kaartbediening zijn niet actief.</p>
   <div className="flex flex-wrap gap-2"><button type="button" className="nvo-button nvo-button--outline" aria-pressed={size==='desktop'} onClick={()=>setSize('desktop')}>Desktop</button><button type="button" className="nvo-button nvo-button--outline" aria-pressed={size==='mobile'} onClick={()=>setSize('mobile')}>Mobiel</button></div>
   {seo&&<p className="text-sm"><strong>{copyRegistry[key].label}:</strong> {String(payload.body||'')}</p>}
   {note&&<p role="status">{note}</p>}
  </div>
  {error?<p role="alert" className="p-5">{error}</p>:html?<div className="p-2 sm:p-4 overflow-auto"><iframe title="Privé websitevoorbeeld" sandbox="" referrerPolicy="no-referrer" srcDoc={html} className="block mx-auto border border-nvo-steel rounded bg-white" style={{width:size==='mobile'?'min(100%, 390px)':'max(1100px, 100%)',height:'68dvh'}}/></div>:<p role="status" className="p-6">Websitevoorbeeld laden…</p>}
 </dialog>;
}
