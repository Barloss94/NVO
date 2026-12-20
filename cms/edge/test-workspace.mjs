import {sections} from '../../src/lib/cms/model.ts';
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
export function validateWorkspace(drafts,prior=[]){
 if(!Array.isArray(drafts)||drafts.length>250||JSON.stringify(drafts).length>350000)throw new Error('Te veel testinhoud.');
 const ids=new Set();
 return drafts.map(d=>{
  if(!d||typeof d.id!=='string'||!/^[-a-z0-9:]{1,140}$/i.test(d.id)||ids.has(d.id)||!Object.hasOwn(sections,d.kind)||!['Concept','Ter beoordeling','Goedgekeurd'].includes(d.status)||!d.payload||typeof d.payload!=='object'||Array.isArray(d.payload))throw new Error('Ongeldig concept.');
  ids.add(d.id);const fields=new Map(sections[d.kind].fields.map(f=>[f.key,f]));
  const payload={};for(const [k,v] of Object.entries(d.payload)){const f=fields.get(k);if(!f||(f.type==='checkbox'?typeof v!=='boolean':typeof v!=='string'||v.length>(f.type==='textarea'?25000:500)))throw new Error('Ongeldig veld.');payload[k]=v;}
  const old=prior.find(p=>p.id===d.id);
  if(old&&old.kind!==d.kind)throw new Error('Type wijzigen niet toegestaan.');
  // A demonstration label and imported provenance cannot be edited away.
  return {id:d.id,kind:d.kind,payload,status:d.status,demo:old?.demo===true||d.demo===true,source:old?.source===true};
 });
}
