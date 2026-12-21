import {copyRegistry} from './copy-registry';
import {legalParts} from './legal-registry';
import {isCustomSection,validPageBlock,isPageLayout,orderedPageBlocks,type Kind,type Payload} from './model';
export type PreviewRecord={id:string;kind:Kind;payload:Payload};
export type PreviewPhoto={id:string;alt:string;src:string};
export type PreviewTemplate={html:string;mode:string;route:string};
export type PreviewIndex={copy:Record<string,string>;detail:Record<string,string>;unavailable:string[]};
export const previewCompany={name:'Nederlandse Verkeersondersteuning B.V.',address:'Hulswitweg 89, 2031 BG Haarlem',kvk:'92933114',branch:'000058507205',phone:'06 23877795',email:'info@nvo.academy',availability:'Maandag t/m vrijdag: 08:00–17:00 uur. Tijdens drukte kunnen wij uw oproep niet altijd direct beantwoorden. Buiten deze tijden kunt u ook bellen, maar is bereikbaarheid niet gegarandeerd.'};
const marker=/NVO__(COPY|FIELD|COMPANY)__([a-zA-Z0-9-]+)__END/g;
const fixtureImage='11111111-1111-4111-8111-111111111111';
export function previewFile(index:PreviewIndex,kind:Kind,payload:Payload){
 const pageKey=(isCustomSection(payload.block)||isPageLayout(payload.page,payload.block))&&validPageBlock(payload.page,payload.block)?Object.keys(copyRegistry).find(k=>copyRegistry[k].page===payload.page&&copyRegistry[k].kind==='meta'&&index.copy[k]):undefined;
 const key=kind==='page'?index.copy[pageKey??String(payload.block||'')]:index.detail[kind==='photo'?'album':kind==='legal'?payload.page==='Algemene voorwaarden'?'terms':'privacy':kind];
 if(!key||!/^(copy|detail|empty)-[a-z0-9-]+\.json$/.test(key))throw Error('Voor dit onderdeel is geen websitesjabloon beschikbaar.');
 return key;
}
export function previewAlbum(kind:Kind,id:string,payload:Payload,records:PreviewRecord[]){
 const key=kind==='album'?id.replace(/^album:/,''):String(payload.album||'');
 const album=kind==='album'?payload:records.find(r=>r.kind==='album'&&r.id.replace(/^album:/,'')===key)?.payload??{};
 const photos=kind==='photo'?[payload]:records.filter(r=>r.kind==='photo'&&r.payload.album===key).map(r=>r.payload);
 return {album,photos:photos.filter(p=>typeof p.asset==='string'&&p.asset).map(p=>({id:String(p.asset),alt:String(p.alt||p.title||'Foto')}))};
}
export function imageAsDataUrl(blob:Blob):Promise<string>{
 if(!['image/jpeg','image/png','image/webp'].includes(blob.type)||blob.size<1||blob.size>25*1024*1024)return Promise.reject(Error('Foto niet geschikt voor preview.'));
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Foto lezen mislukt.'));reader.onload=()=>resolve(String(reader.result));reader.readAsDataURL(blob);});
}
function text(value:unknown,fallback=''){return typeof value==='string'?value:fallback;}
function el(doc:Document,tag:string,cls:string,value:string){const element=doc.createElement(tag);element.className=cls;element.textContent=value;return element;}
// A detached DOM contains only repository-owned template HTML until every unsafe URL/action
// has been removed. Draft values are assigned as textContent/text nodes, never HTML or URLs.
export function renderPreview({template,kind,payload,records,photos,album,origin,base}:{template:PreviewTemplate;kind:Kind;payload:Payload;records:PreviewRecord[];photos:PreviewPhoto[];album?:Payload;origin:string;base:string}){
 const doc=new DOMParser().parseFromString(template.html,'text/html');
 const copy:Record<string,string>=Object.fromEntries(Object.entries(copyRegistry).map(([k,v])=>[k,v.text]));
 for(const r of records)if(r.kind==='page'&&Object.hasOwn(copyRegistry,String(r.payload.block))&&typeof r.payload.body==='string')copy[String(r.payload.block)]=r.payload.body;
 if(kind==='page'&&Object.hasOwn(copyRegistry,String(payload.block)))copy[String(payload.block)]=text(payload.body);
 const company:Record<string,string>={...previewCompany};
 for(const r of records)if(r.kind==='company')for(const k of Object.keys(company))if(typeof r.payload[k]==='string')company[k]=String(r.payload[k]);
 if(kind==='company')for(const k of Object.keys(company))if(typeof payload[k]==='string')company[k]=String(payload[k]);
 const fields:Record<string,string>={title:'Voorbeeldtitel',summary:'Voorbeeldsamenvatting',body:'Voorbeeldtekst',region:'Regio',hours:'Uren per week',tasks:'Werkzaamheden',requirements:'Functie-eisen',terms:'Arbeidsvoorwaarden',situation:'Situatie',deployment:'Inzet',result:'Resultaat',services:'Diensten',alt:'Foto',albumTitle:'Fotoalbum',albumDescription:''};
 if(['news','vacancy','project','legal'].includes(kind))for(const k of Object.keys(fields))if(typeof payload[k]==='string')fields[k]=String(payload[k]);
 if(album){fields.albumTitle=text(album.title,'Fotoalbum');fields.albumDescription=text(album.description);}
 fields.services=fields.services.split(/[,\r\n]+/).map(x=>x.trim()).filter(Boolean).join(', ');
 if(kind==='project'&&payload.precision==='Niet tonen')fields.region='Niet vermeld';
 const selectedPhoto=photos[0];if(selectedPhoto)fields.alt=selectedPhoto.alt;
 const replace=(s:string)=>s.replace(marker,(_,type,key)=>type==='COPY'?copy[key]??'':type==='COMPANY'?company[key]??'':fields[key]??'');
 // Remove all active content (including Astro island hydration data).
 doc.querySelectorAll('script,iframe,object,embed,base,template,meta[http-equiv],link:not([rel="stylesheet"]),video,audio').forEach(n=>n.remove());
 // Match resource paths only from trusted template (never from draft payload).
 const staticUrl=(raw:string|null,style=false)=>{
  if(!raw||!/^\/(?:_astro|images|videos|maps)\/[a-zA-Z0-9%._/ -]+$/.test(raw)||raw.includes('..'))return null;
  if(style){if(!/^\/_astro\/[a-zA-Z0-9._-]+\.css$/.test(raw))return null;return origin+base+'/beheer/voorbeelden/styles/'+raw.split('/').at(-1);}
  return origin+base+raw;
 };
 for(const node of doc.querySelectorAll('*')){
  for(const a of [...node.attributes])if(/^on/i.test(a.name)||['srcdoc','action','formaction','ping','data','target','poster','srcset','download','xlink:href','integrity','nonce','autofocus'].includes(a.name))node.removeAttribute(a.name);
  if(node.tagName==='LINK'){const url=staticUrl(node.getAttribute('href'),true);if(url)node.setAttribute('href',url);else node.remove();continue;}
  if(node.tagName==='IMG'){const src=node.getAttribute('src');if(src?.includes(fixtureImage)){if(selectedPhoto)node.setAttribute('src',selectedPhoto.src);else node.remove();}else{const url=staticUrl(src);if(url)node.setAttribute('src',url);else node.removeAttribute('src');}}
  else node.removeAttribute('src');
  if(node.tagName!=='LINK')node.removeAttribute('href');
  if(['INPUT','BUTTON','SELECT','TEXTAREA'].includes(node.tagName))node.setAttribute('disabled','');
  for(const key of ['alt','title','aria-label','placeholder','value','content'])if(node.hasAttribute(key))node.setAttribute(key,replace(node.getAttribute(key)!));
 }
 // Keep original text nodes separate from subsequently inserted draft text.
 const walker=doc.createTreeWalker(doc.documentElement,NodeFilter.SHOW_TEXT);
 const nodes:Text[]=[];while(walker.nextNode())nodes.push(walker.currentNode as Text);
 // Legal pages: the same headings and paragraph classes as the public Astro route.
 if(kind==='legal'){
  const article=doc.querySelector('main article');
  if(article){article.replaceChildren(el(doc,'h1','',text(payload.title,'Document')));for(const part of legalParts(text(payload.body)))article.append(el(doc,part.heading?'h2':'p',part.heading?'text-2xl mt-8':'mt-3 whitespace-pre-wrap',part.text));}
 }
 if(kind==='vacancy'){
  const task=doc.querySelector('main li');if(task&&task.textContent?.includes('NVO__FIELD__tasks__END')){const ul=task.parentElement;ul?.replaceChildren(...text(payload.tasks).split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(t=>el(doc,'li','',t)));}
  if(payload.closed===true||(typeof payload.expires==='string'&&payload.expires&&payload.expires<new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))){
   doc.querySelector('#application-wizard')?.closest('div.mt-10')?.remove();
   const cta=[...doc.querySelectorAll('main a')].find(a=>a.textContent?.includes('Bekijk sollicitatieformulier'));
   cta?.replaceWith(el(doc,'p','nvo-card mt-6',copy['vacaturedetail-009']||'Deze vacature is gesloten.'));
  }
 }
 if(kind==='news'){
  const time=doc.querySelector('main time');
  if(time){const date=new Date(text(payload.date)+'T12:00:00Z');time.textContent=Number.isFinite(date.getTime())?date.toLocaleDateString('nl-NL',{dateStyle:'long',timeZone:'UTC'}):'Datum nog niet gekozen';time.removeAttribute('datetime');if(time.parentElement){for(const node of [...time.parentElement.childNodes])if(node.nodeType===Node.TEXT_NODE&&node.textContent?.includes('Bedrijfsnieuws'))node.textContent=text(payload.category,'Categorie')+' · ';}}
 }
 if(kind==='project'){
  const dd=doc.querySelectorAll('main aside dd');if(dd.length>=4){dd[0].textContent=text(payload.sector,'Sector');dd[2].textContent=text(payload.year,'Niet vermeld')||'Niet vermeld';}
 }
 if(kind==='album'||kind==='photo'){
  const title=[...doc.querySelectorAll('main h2')].find(h=>h.textContent?.includes('NVO__FIELD__albumTitle__END'));
  const grid=title?.parentElement?.querySelector('.grid');
  if(grid){grid.replaceChildren();for(const photo of photos){const img=doc.createElement('img');img.className='rounded-lg w-full aspect-video object-cover';img.alt=photo.alt;img.src=photo.src;grid.append(img);}if(!photos.length)grid.append(el(doc,'p','','Nog geen foto’s geselecteerd.'));}
 }
 // Replace text markers in the original DOM; never evaluate markup supplied by a user.
 for(const node of nodes)if(!['STYLE','SCRIPT'].includes(node.parentElement?.tagName||''))node.data=replace(node.data);
 if(kind==='page'){
  const byBlock=new Map<string,Payload>();
  for(const p of [...records.filter(r=>r.kind==='page').map(r=>r.payload),payload])if(p.page===payload.page&&isCustomSection(p.block)&&validPageBlock(p.page,p.block))byBlock.set(p.block,p);
  for(const [key,p] of [...byBlock.entries()].filter(([,p])=>p.hidden!==true).sort(([ak,a],[bk,b])=>Number(a.order||100)-Number(b.order||100)||ak.localeCompare(bk))){
   const section=el(doc,'section','nvo-section','');section.id=key;section.dataset.cmsSection=key;
   const container=el(doc,'div','nvo-container',''),content=el(doc,'div','max-w-3xl','');
   content.append(el(doc,'h2','',text(p.title,'Nieuwe tekstsectie')),el(doc,'p','mt-5 whitespace-pre-wrap',text(p.body)));
   container.append(content);section.append(container);doc.querySelector('main')?.append(section);
  }
  const layout=[...records.filter(r=>r.kind==='page').map(r=>r.payload),payload].filter(p=>p.page===payload.page&&isPageLayout(p.page,p.block)).at(-1);
  const main=doc.querySelector('main');
  if(main){const nodes=new Map([...main.querySelectorAll<HTMLElement>(':scope > [data-cms-section]')].map(node=>[node.dataset.cmsSection!,node]));for(const key of orderedPageBlocks(String(payload.page),[...byBlock.entries()].sort(([ak,a],[bk,b])=>Number(a.order||100)-Number(b.order||100)||ak.localeCompare(bk)).map(([key])=>key),layout?.body)){const node=nodes.get(key);if(node)main.append(node);}}
 }
 for(const d of doc.querySelectorAll('details'))d.setAttribute('open','');
 if(kind==='page'&&payload.block==='site-spoed-intro')doc.querySelector('#mobile-menu')?.removeAttribute('hidden');
 // The iframe has no script, navigation, same-origin or form permission. CSP is defense in depth.
 const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline' "+origin+"; img-src "+origin+" data:; font-src "+origin+"; form-action 'none'; base-uri 'none'; connect-src 'none'; object-src 'none'; frame-src 'none'";
 doc.head.prepend(csp);
 const style=doc.createElement('style');style.textContent='*{animation:none!important;transition:none!important} a,button{cursor:default!important} img{max-width:100%} [disabled]{pointer-events:none}';doc.head.append(style);
 return '<!doctype html>'+doc.documentElement.outerHTML;
}

