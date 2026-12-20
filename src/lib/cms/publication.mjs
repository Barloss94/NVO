import {readFileSync} from 'node:fs';
import {sections,validate} from './model.ts';
const supported=new Set(['news','vacancy','project']);
const dateString=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export const amsterdamDate=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
// Only a detached, immutable, reviewed snapshot is accepted. Never read drafts or connect to a DB in the public build.
export function parseSnapshot(input){
 if(!input||input.version!==1||!Array.isArray(input.entries)||input.entries.length>10000)throw new Error('Invalid CMS snapshot');
 const seen=new Set();
 return input.entries.map(entry=>{
  if(!entry||!supported.has(entry.kind)||!['approved','released'].includes(entry.status)||typeof entry.slug!=='string'||entry.slug.length>100||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.slug)||!entry.payload||typeof entry.payload!=='object'||Array.isArray(entry.payload))throw new Error('Unsupported or unapproved CMS entry');
  const key=entry.kind+':'+entry.slug;if(seen.has(key))throw new Error('Duplicate CMS slug');seen.add(key);
  const fields=new Map(sections[entry.kind].fields.map(f=>[f.key,f]));const p={};
  for(const [k,v] of Object.entries(entry.payload)){const f=fields.get(k);if(!f||(f.type==='checkbox'?typeof v!=='boolean':typeof v!=='string'))throw new Error('Invalid CMS field');if(f.type==='date'&&v!==''&&!dateString(v))throw new Error('Invalid CMS date');p[k]=v;}
  if(validate(entry.kind,p).length)throw new Error('Incomplete CMS entry');
  return Object.freeze({kind:entry.kind,slug:entry.slug,payload:Object.freeze(p)});
 });
}
export function readSnapshot(path=process.env.NVO_CONTENT_SNAPSHOT){
 if(!path)return null;
 if(process.env.NVO_PAGES_DEMO==='true')throw new Error('Private snapshot cannot enter public GitHub Pages demo');
 const contents=readFileSync(path,'utf8');if(Buffer.byteLength(contents)>10*1024*1024)throw new Error('CMS snapshot too large');
 return parseSnapshot(JSON.parse(contents));
}
export function snapshotNews(entries,today=amsterdamDate()){
 return entries.filter(e=>e.kind==='news'&&e.payload.date<=today).map(e=>({id:e.slug,title:e.payload.title,summary:e.payload.summary,category:e.payload.category,date:e.payload.date,body:e.payload.body,sections:[],demo:false})).sort((a,b)=>b.date.localeCompare(a.date));
}
export function snapshotJobs(entries,today=amsterdamDate()){
 return entries.filter(e=>e.kind==='vacancy').map(e=>({id:e.slug,title:e.payload.title,summary:e.payload.summary,region:e.payload.region,hours:e.payload.hours,requirements:e.payload.requirements,body:e.payload.body,tasks:e.payload.tasks.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),profile:[],terms:e.payload.terms||'',closed:e.payload.closed===true||Boolean(e.payload.expires&&e.payload.expires<today),demo:false}));
}

export function snapshotProjects(entries){
 return entries.filter(e=>e.kind==='project').map(e=>{const p=e.payload;const year=/^\d{4}$/.test(p.year||'')?Number(p.year):undefined;return {id:e.slug,data:{title:p.title,summary:p.summary,sector:p.sector==='Bouw & Infra'?'bouw-infra':'mobiliteit-evenementen',region:p.region,year,services:(p.services||'').split(/[,\r\n]+/).map(x=>x.trim()).filter(Boolean),featured:p.featured===true,demo:false,showOnMap:false},situation:p.situation,deployment:p.deployment,result:p.result};});
}
