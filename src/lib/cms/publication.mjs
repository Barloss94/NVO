import {siteMediaUrl,SITE_MEDIA} from './site-media.mjs';
import {publicMediaUrl,validMediaId} from './public-media.mjs';
import {readFileSync} from 'node:fs';
import {copyRegistry} from './copy-registry.ts';
import {sections,validate,projectLocation,isCustomSection} from './model.ts';
const knownSiteMedia=new Set(Object.keys(SITE_MEDIA).map(siteMediaUrl));
export const validDemoMedia=(src,id)=>typeof src==='string'&&(knownSiteMedia.has(src)||src.startsWith('https://vihbxfezjfzjlklwpdtl.supabase.co/storage/v1/object/public/nvo-demo-public-media/sha256/')&&/^https:\/\/vihbxfezjfzjlklwpdtl\.supabase\.co\/storage\/v1\/object\/public\/nvo-demo-public-media\/sha256\/[a-f0-9]{64}\/[a-f0-9-]{36}\.webp$/.test(src)&&src.endsWith('/'+id+'.webp'));
const supported=new Set(Object.keys(sections));
const dateString=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export const amsterdamDate=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
// Only a detached, immutable, reviewed snapshot is accepted. Never read drafts or connect to a DB in the public build.
export function parseSnapshot(input){
 if(!input||input.version!==1||!Array.isArray(input.entries)||input.entries.length>10000)throw new Error('Invalid CMS snapshot');
 if(input.mode!==undefined&&input.mode!=='demo')throw Error('Invalid snapshot mode');
 if(input.mode==='demo'&&input.mediaRelease!==undefined)throw Error('Production media cannot enter demo');
 if(input.mediaRelease!==undefined&&!validMediaId(input.mediaRelease))throw new Error('Invalid media release');
 const seen=new Set(), singleton=new Set();
 const entries=input.entries.map(entry=>{
  if(!entry||!supported.has(entry.kind)||!['approved','released'].includes(entry.status)||typeof entry.slug!=='string'||entry.slug.length>100||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.slug)||!entry.payload||typeof entry.payload!=='object'||Array.isArray(entry.payload))throw new Error('Unsupported or unapproved CMS entry');
  const key=entry.kind+':'+entry.slug;if(seen.has(key))throw new Error('Duplicate CMS slug');seen.add(key);
  const fields=new Map(sections[entry.kind].fields.map(f=>[f.key,f]));const p={};
  for(const [k,v] of Object.entries(entry.payload)){const f=fields.get(k);if(!f||(f.type==='checkbox'?typeof v!=='boolean':typeof v!=='string'))throw new Error('Invalid CMS field');if(f.type==='date'&&v!==''&&!dateString(v))throw new Error('Invalid CMS date');p[k]=v;}
  if(validate(entry.kind,p).length)throw new Error('Incomplete CMS entry');
  if(['page','company','legal'].includes(entry.kind)){const key=entry.kind+':'+(p.block||p.page||'company');if(entry.kind==='page'&&p.block&&entry.slug!==p.block)throw new Error('Invalid page block slug');if(singleton.has(key))throw new Error('Duplicate CMS page');singleton.add(key);}
  const asset=p.asset?entry.asset:null;
  if(p.asset&&(!asset||asset.id!==p.asset||typeof asset.alt!=='string'||!asset.alt.trim()||asset.alt.length>500||asset.cleared!==true))throw new Error('Uncleared CMS image');
  if(input.mode==='demo'&&asset&&!validDemoMedia(asset.demoSrc,asset.id))throw Error('Invalid demo media');
  return Object.freeze({kind:entry.kind,slug:entry.slug,payload:Object.freeze(p),asset:asset?Object.freeze({id:asset.id,alt:asset.alt,...(input.mode==='demo'?{src:asset.demoSrc}:input.mediaRelease?{src:publicMediaUrl(input.mediaRelease,asset.id)}:{})}):null});
 });
 for(const e of entries)if(e.kind==='photo'&&!entries.some(a=>a.kind==='album'&&a.slug===e.payload.album))throw new Error('Photo album not approved');
 return entries;
}
export function readSnapshot(path=process.env.NVO_CONTENT_SNAPSHOT){
 if(process.env.NVO_DEMO_CONTENT_SNAPSHOT){if(path||process.env.NVO_PAGES_DEMO!=='true')throw Error('Demo snapshot is isolated');const contents=readFileSync(process.env.NVO_DEMO_CONTENT_SNAPSHOT,'utf8');if(Buffer.byteLength(contents)>524288)throw Error('Demo snapshot too large');const input=JSON.parse(contents);if(input.mode!=='demo')throw Error('Not a demo snapshot');return parseSnapshot(input);}
 if(!path)return null;
 if(process.env.NVO_PAGES_DEMO==='true')throw new Error('Private snapshot cannot enter public GitHub Pages demo');
 const contents=readFileSync(path,'utf8');if(Buffer.byteLength(contents)>10*1024*1024)throw new Error('CMS snapshot too large');
 const input=JSON.parse(contents);if(input.mode==='demo')throw Error('Demo snapshot cannot enter production');return parseSnapshot(input);
}
export function snapshotNews(entries,today=amsterdamDate()){
 return entries.filter(e=>e.kind==='news'&&e.payload.date<=today).map(e=>({id:e.slug,title:e.payload.title,summary:e.payload.summary,category:e.payload.category,date:e.payload.date,body:e.payload.body,sections:[],demo:false,image:imageFor(e)})).sort((a,b)=>b.date.localeCompare(a.date));
}
export function snapshotJobs(entries,today=amsterdamDate()){
 return entries.filter(e=>e.kind==='vacancy').map(e=>({id:e.slug,title:e.payload.title,summary:e.payload.summary,region:e.payload.region,hours:e.payload.hours,requirements:e.payload.requirements,body:e.payload.body,tasks:e.payload.tasks.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),profile:[],terms:e.payload.terms||'',closed:e.payload.closed===true||Boolean(e.payload.expires&&e.payload.expires<today),demo:false,image:imageFor(e)}));
}

export function snapshotProjects(entries){
 return entries.filter(e=>e.kind==='project').map(e=>{const p=e.payload;const year=/^\d{4}$/.test(p.year||'')?Number(p.year):undefined;const location=projectLocation(p);return {id:e.slug,data:{title:p.title,summary:p.summary,sector:p.sector==='Bouw & Infra'?'bouw-infra':'mobiliteit-evenementen',region:p.precision==='Niet tonen'?undefined:p.region,year,services:(p.services||'').split(/[,\r\n]+/).map(x=>x.trim()).filter(Boolean),featured:p.featured===true,demo:false,showOnMap:!!location,...(location?{...location,locationName:p.locationName||p.region}:{}),image:e.asset?(e.asset.src||'cms-media/'+e.asset.id+'/1920.webp'):undefined,imageAlt:e.asset?.alt},situation:p.situation,deployment:p.deployment,result:p.result};});
}

export function resolvePageCopy(entries,key){if(!Object.hasOwn(copyRegistry,key))throw new Error('Unknown website copy');return entries?.find(e=>e.kind==='page'&&e.payload.block===key)?.payload.body??copyRegistry[key].text;}

export const imageFor=e=>e.asset?{src:e.asset.src||'/cms-media/'+e.asset.id+'/1920.webp',alt:e.asset.alt}:undefined;

export function snapshotPageSections(entries,page){
 return (entries??[]).filter(e=>e.kind==='page'&&isCustomSection(e.payload.block)&&e.payload.page===page&&e.payload.hidden!==true)
 .sort((a,b)=>(Number(a.payload.order||100)-Number(b.payload.order||100))||a.slug.localeCompare(b.slug))
 .map(e=>({id:e.slug,title:e.payload.title,body:e.payload.body}));
}
