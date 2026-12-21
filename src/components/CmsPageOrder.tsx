import {useEffect,useRef,useState,type PointerEvent,type KeyboardEvent} from 'react';
import {Menu,ChevronDown,LockKeyhole} from 'lucide-react';
import {pageCopyGroups} from '../lib/cms/page-copy-groups';
import {orderedPageBlocks,pageLayoutSections,isCustomSection,type Payload} from '../lib/cms/model';

type Drag={pointer:number;key:string;initial:string[];keys:string[];startY:number;y:number;moved:boolean};
export default function CmsPageOrder({page,payload,records,onChange,onEdit,onManageOrder,disabled=false,selectedBlock}:{page:string;payload:Payload;records:{payload:Payload;status?:string}[];onChange:(p:Payload)=>void;onEdit:(block:string)=>void;onManageOrder:()=>void;disabled?:boolean;selectedBlock?:string}){
 const custom=records.map(r=>r.payload).filter(p=>p.page===page&&isCustomSection(p.block)).sort((a,b)=>Number(a.order||100)-Number(b.order||100)||String(a.block).localeCompare(String(b.block)));
 const keys=orderedPageBlocks(page,custom.map(p=>String(p.block)),payload.body);
 const label=(key:string)=>pageLayoutSections[page]?.[key]??String(custom.find(p=>p.block===key)?.title||'Nieuwe tekstsectie');
 const list=useRef<HTMLOListElement>(null),drag=useRef<Drag|null>(null),raf=useRef(0);
 const [dragKeys,setDragKeys]=useState<string[]|null>(null),[active,setActive]=useState(''),[buttons,setButtons]=useState(false),[announcement,setAnnouncement]=useState('');
 const shown=dragKeys??keys;
 const commit=(next:string[],key:string)=>{onChange({...payload,body:next.join('\n')});setAnnouncement(label(key)+' staat op positie '+(next.indexOf(key)+1)+' van '+next.length+'.');};
 const move=(i:number,offset:number)=>{const target=i+offset;if(disabled||drag.current||target<0||target>=keys.length)return;const next=[...keys];const [key]=next.splice(i,1);next.splice(target,0,key);commit(next,key);};
 useEffect(()=>()=>{cancelAnimationFrame(raf.current);drag.current=null;},[page]);
 const update=()=>{
  const d=drag.current,node=list.current;if(!d||!node||!d.moved)return;
  // Only move after crossing a neighbouring item's midpoint. The captured
  // pointer stays on the list even when the keyed rows change DOM position.
  const rows=Array.from(node.querySelectorAll<HTMLElement>(':scope > [data-order-key]')),from=d.keys.indexOf(d.key);let to=from;
  for(let i=from-1;i>=0;i--){const rect=rows[i]?.getBoundingClientRect();if(rect&&d.y<rect.top+rect.height/2)to=i;else break;}
  for(let i=from+1;i<d.keys.length;i++){const rect=rows[i]?.getBoundingClientRect();if(rect&&d.y>rect.top+rect.height/2)to=i;else break;}
  if(to!==from){const next=[...d.keys];next.splice(from,1);next.splice(to,0,d.key);d.keys=next;setDragKeys(next);}
 };
 const tick=()=>{const d=drag.current;if(!d)return;if(d.moved){const edge=90,top=128,bottom=window.innerHeight;let speed=0;if(d.y<top+edge)speed=-Math.min(18,Math.max(0,(top+edge-d.y)/5));else if(d.y>bottom-edge)speed=Math.min(18,Math.max(0,(d.y-bottom+edge)/5));if(speed)window.scrollBy({top:speed,behavior:"instant"});update();}raf.current=requestAnimationFrame(tick);};
 const start=(event:PointerEvent<HTMLButtonElement>,key:string)=>{
  if(disabled||drag.current||!event.isPrimary||event.button!==0||keys.length<2||!list.current)return;
  event.preventDefault();event.currentTarget.focus({preventScroll:true});
  drag.current={pointer:event.pointerId,key,initial:[...keys],keys:[...keys],startY:event.clientY,y:event.clientY,moved:false};
  list.current.setPointerCapture(event.pointerId);setActive(key);setDragKeys([...keys]);raf.current=requestAnimationFrame(tick);
 };
 const pointerMove=(event:PointerEvent<HTMLOListElement>)=>{const d=drag.current;if(!d||d.pointer!==event.pointerId)return;d.y=event.clientY;if(Math.abs(d.y-d.startY)>4)d.moved=true;};
 const finish=(event:PointerEvent<HTMLOListElement>,cancel=false)=>{
  const d=drag.current;if(!d||d.pointer!==event.pointerId)return;
  if(!cancel){d.y=event.clientY;if(Math.abs(d.y-d.startY)>4)d.moved=true;update();}
  drag.current=null;cancelAnimationFrame(raf.current);setDragKeys(null);setActive('');
  if(list.current?.hasPointerCapture(d.pointer))list.current.releasePointerCapture(d.pointer);
  if(!cancel&&d.keys.join('\n')!==d.initial.join('\n'))commit(d.keys,d.key);
  else if(cancel)setAnnouncement('Verplaatsen geannuleerd.');
 };
 const keyboard=(event:KeyboardEvent<HTMLButtonElement>,i:number)=>{
  if(event.key==='ArrowUp'||event.key==='ArrowDown'||event.key==='Home'||event.key==='End'){event.preventDefault();move(i,event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:event.key==='Home'?-i:keys.length-1-i);}
 };
 const groups=pageCopyGroups[page]??{}, pageRecords=records.filter(r=>r.payload.page===page&&!isCustomSection(r.payload.block)&&String(r.payload.block)!==String(payload.block));
 const mapped=new Set(Object.values(groups).flat());
 const fieldsFor=(group:string)=>group==='fixed-other'?pageRecords.filter(r=>!mapped.has(String(r.payload.block))):pageRecords.filter(r=>(groups[group]??[]).includes(String(r.payload.block)));
 const editor=(block:string)=>{if(!disabled)onEdit(block);};
 const fieldGroup=(title:string,group:string)=>{
  const fields=fieldsFor(group);return fields.length?<details className="min-w-0 flex-1 group"><summary className="flex items-center justify-between gap-2 cursor-pointer list-none py-2 font-semibold">{title}<ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true"/></summary><div className="grid gap-1 mt-1 mb-2">{fields.map(r=><button type="button" disabled={disabled} key={String(r.payload.block)} aria-current={selectedBlock===r.payload.block?'true':undefined} className={'text-left p-2 rounded text-sm '+(selectedBlock===r.payload.block?'bg-nvo-navy text-white':'border border-nvo-steel')} onClick={()=>editor(String(r.payload.block))}>{String(r.payload.title)}{r.status?' · '+r.status:''}</button>)}</div></details>:<span className="min-w-0 flex-1 break-words py-2 font-semibold">{title}</span>;
 };
 const fixed=(title:string,group:string)=><li className="flex items-start gap-2 rounded-lg border border-nvo-steel p-2">{fieldGroup(title,group)}<span className="flex shrink-0 items-center justify-center min-w-11 min-h-11 text-nvo-navy" title="Vaste positie"><LockKeyhole size={18} aria-label="Vaste positie"/></span></li>;
 return <div id="cms-page-order" className="grid gap-3">
  <h3 className="font-bold">Paginaonderdelen</h3>
  <p className="text-sm" id="cms-order-help">Open een onderdeel om de teksten te bewerken. Pak de handgreep rechts vast om een heel onderdeel te verplaatsen.</p>
  <ol ref={list} className="grid gap-2" onPointerMove={pointerMove} onPointerUp={finish} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}>
   {fixed('Introductie','fixed-intro')}
   {shown.map((key,i)=><li key={key} data-order-key={key} className={'flex items-start gap-2 rounded-lg border border-nvo-steel p-2 '+(active===key?'ring-2 ring-nvo-teal bg-nvo-teal/10':'')}>
    {isCustomSection(key)?<button type="button" className="text-left min-w-0 flex-1 break-words py-2 font-semibold" aria-current={selectedBlock===key?'true':undefined} disabled={disabled} onClick={()=>editor(key)}>{label(key)}{custom.find(p=>p.block===key)?.hidden===true?' (verborgen)':''}</button>:fieldGroup(label(key),key)}
    {buttons&&<><button type="button" className="border rounded min-w-11 min-h-11" disabled={disabled||Boolean(active)||i===0} aria-label={label(key)+' omhoog'} onClick={()=>move(i,-1)}>↑</button><button type="button" className="border rounded min-w-11 min-h-11" disabled={disabled||Boolean(active)||i===shown.length-1} aria-label={label(key)+' omlaag'} onClick={()=>move(i,1)}>↓</button></>}
    <button type="button" className="touch-none select-none flex shrink-0 items-center justify-center min-w-11 min-h-11 rounded text-nvo-navy cursor-grab active:cursor-grabbing hover:bg-nvo-teal/10" disabled={disabled||shown.length<2} aria-label={label(key)+' slepen of verplaatsen met pijltoetsen'} aria-describedby="cms-order-help" onPointerDown={e=>start(e,key)} onKeyDown={e=>keyboard(e,i)} onClick={e=>{if(e.detail===0)setButtons(v=>!v);}}><Menu size={26} aria-hidden="true"/></button>
   </li>)}
   {fieldsFor('fixed-other').length>0&&fixed('SEO en overige teksten','fixed-other')}
  </ol>
  <div className="flex flex-wrap gap-3 items-center"><button type="button" className="nvo-button nvo-button--outline" disabled={disabled||Boolean(active)} onClick={onManageOrder}>Volgorde opslaan of goedkeuren</button><button type="button" className="underline text-sm min-h-11" disabled={Boolean(active)} aria-expanded={buttons} onClick={()=>setButtons(v=>!v)}>{buttons?'Verplaatsknoppen verbergen':'Verplaatsen met knoppen'}</button></div>
  <p className="sr-only" aria-live="polite">{announcement}</p>
 </div>;
}
