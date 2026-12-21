import {jobImage,newsImage,projectImage} from '../../src/data/media.ts';
import {copyRegistry} from '../../src/lib/cms/copy-registry.ts';
import {legalDocuments} from '../../src/lib/cms/legal-registry.ts';
import {sections,validPageBlock,isCustomSection,validate} from '../../src/lib/cms/model.ts';
const text=v=>typeof v==='string'?v:'';
const lines=v=>Array.isArray(v)?v.filter(x=>typeof x==='string').join('\n'):text(v);
const projectField=(body,field)=>text(body).split('\n').map(l=>l.trim()).find(l=>l.startsWith('- **'+field+':**'))?.slice(('- **'+field+':**').length).trim()||'';
export function seedWorkspace(rows){
 return rows.flatMap(r=>{
  const p=r.payload||{};let payload;
  if(r.kind==='news')payload={title:p.title,summary:p.summary,category:p.category,date:p.date,body:[p.body,...(Array.isArray(p.sections)?p.sections.flatMap(s=>[s.title,s.body]):[])].filter(Boolean).join('\n\n')};
  else if(r.kind==='vacancy')payload={title:p.title,region:p.region,hours:p.hours,summary:p.summary,body:p.body,tasks:lines(p.tasks),requirements:[p.requirements,lines(p.profile)].filter(Boolean).join('\n')};
  else if(r.kind==='project')payload={title:p.title,summary:p.summary,sector:p.sector==='bouw-infra'?'Bouw & Infra':'Mobiliteit & Evenementen',region:p.region,year:String(p.year||''),situation:projectField(p.body,'Situatie'),deployment:projectField(p.body,'Inzet'),result:projectField(p.body,'Resultaat (beoogd)'),services:lines(p.services),featured:p.featured===true,precision:'Alleen regio'};
  else if(r.kind==='album')payload={title:p.title,description:p.description};
  else if(r.kind==='photo')payload={title:p.alt,alt:p.alt,album:p.album,cleared:false};
  else if(r.kind==='company')payload=Object.fromEntries(sections.company.fields.map(f=>[f.key,text(p[f.key])]));
  else return [];
  return [{id:r.kind+':'+r.key,kind:r.kind,payload:Object.fromEntries(Object.entries(payload).map(([k,v])=>[k,typeof v==='boolean'?v:text(v)])),status:'Concept',demo:r.demo===true,source:true}];
 });
}
export function copyWorkspace(){
 const pages=Object.entries(copyRegistry).map(([block,copy])=>({id:'page:'+block,kind:'page',payload:{page:copy.page,block,title:copy.label,body:copy.text},status:'Concept',demo:false,source:true}));
 const legal=legalDocuments.map(doc=>({id:'legal:'+doc.page.toLowerCase().replaceAll(' ','-'),kind:'legal',payload:doc,status:'Concept',demo:false,source:true}));
 return [...pages,...legal];
}
export function validateWorkspace(drafts,prior=[]){
 if(!Array.isArray(drafts)||drafts.length>600||JSON.stringify(drafts).length>350000)throw new Error('Te veel testinhoud.');
 const ids=new Set();
 return drafts.map(d=>{
  if(!d||typeof d.id!=='string'||!/^[-a-z0-9:]{1,140}$/i.test(d.id)||ids.has(d.id)||!Object.hasOwn(sections,d.kind)||!['Concept','Ter beoordeling','Goedgekeurd'].includes(d.status)||!d.payload||typeof d.payload!=='object'||Array.isArray(d.payload))throw new Error('Ongeldig concept.');
  ids.add(d.id);const fields=new Map(sections[d.kind].fields.map(f=>[f.key,f]));
  const payload={};for(const [k,v] of Object.entries(d.payload)){const f=fields.get(k);if(!f||(f.type==='checkbox'?typeof v!=='boolean':typeof v!=='string'||v.length>(f.type==='textarea'?25000:500)))throw new Error('Ongeldig veld.');payload[k]=v;}
  const old=prior.find(p=>p.id===d.id);
  if(old&&old.kind!==d.kind)throw new Error('Type wijzigen niet toegestaan.');
  if(d.kind==='page'&&(!payload.block||!validPageBlock(payload.page,payload.block)||d.id!=='page:'+payload.block||old&&old.payload.block!==payload.block))throw new Error('Onbekend tekstonderdeel.');
  if(d.kind==='page'&&(!isCustomSection(payload.block)&&(payload.hidden===true||payload.order)||isCustomSection(payload.block)&&payload.order&&(!/^\d{1,3}$/.test(payload.order)||Number(payload.order)<1)))throw new Error('Ongeldige sectie-instellingen.');
  if(d.kind==='page'&&isCustomSection(payload.block)&&d.status!=='Concept'&&validate(d.kind,payload).length)throw new Error('Vul de verplichte velden in.');
  // A demonstration label and imported provenance cannot be edited away.
  return {id:d.id,kind:d.kind,payload,status:d.status,demo:old?.demo===true||d.demo===true,source:old?.source===true};
 });
}
const sourcePrefix='8ff8017032bb87e7d355a8888376f8714855d0c8/';
export function importedMedia(rows){
 return rows.flatMap(r=>{
  const p=r.payload||{},path=text(p.path),sha=text(p.sha256);
  if(r.kind!=='media-reference'||p.uploaded!==true||p.storage_bucket!=='nvo-cms-import-media'||!/^([a-z0-9-]+\/)+[a-z0-9-]+\.(jpg|png|mp4)$/i.test(path)||!path.startsWith('images/')&&!path.startsWith('videos/')||p.storage_path!==sourcePrefix+path||!['image/jpeg','image/png','video/mp4'].includes(p.mime)||!Number.isInteger(p.bytes)||p.bytes<1||p.bytes>26214400||!/^[a-f0-9]{64}$/.test(sha))return [];
  const h=sha.slice(0,32),id=[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
  return [{id,path,name:path.split('/').at(-1).replace(/\.[^.]+$/,'').replaceAll('-',' '),mime:p.mime,bytes:p.bytes,storagePath:p.storage_path}];
 });
}
export function attachImportedPhotos(drafts,sourcePhotos,media){
 return drafts.map(d=>{
  if(d.kind!=='photo'||!d.source||d.payload.asset)return d;
  const source=sourcePhotos.find(x=>'photo:'+x.key===d.id)?.payload?.path;
  const m=media.find(x=>x.mime.startsWith('image/')&&typeof source==='string'&&x.path.replace(/\.[^.]+$/,'')===source.replace(/\.[^.]+$/,''));
  return m?{...d,payload:{...d.payload,asset:m.id}}:d;
 });
}

// Existing website references, not guesses about which photo depicts a real project.
export function attachImportedDetailImages(drafts,media){
 return drafts.map(d=>{
  if(!d.source||!d.demo||d.payload.asset)return d;
  const key=d.id.slice(d.kind.length+1);
  const path=d.kind==='news'?newsImage(key):d.kind==='vacancy'?jobImage(key):d.kind==='project'?projectImage(d.payload.sector==='Bouw & Infra'?'bouw-infra':'mobiliteit-evenementen'):null;
  if(!path)return d;
  const stem=(path.startsWith('images/')?path:'images/'+path).replace(/\.[^.]+$/,'');
  const match=media.find(m=>m.mime.startsWith('image/')&&m.path.replace(/\.[^.]+$/,'')===stem);
  return match?{...d,payload:{...d.payload,asset:match.id}}:d;
 });
}
