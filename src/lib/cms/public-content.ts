import {layoutKey} from './model';
import type {Project} from '../../components/Portfolio';
import {news as demoNews,jobs as demoJobs} from '../../data/demo';
import {readSnapshot,snapshotNews,snapshotJobs,snapshotProjects,imageFor,resolvePageCopy,snapshotPageSections} from './publication.mjs';
export type NewsItem={id:string;title:string;summary:string;category:string;date:string;body:string;sections:{title:string;body:string}[];demo:boolean;image?:{src:string;alt:string}};
export type JobItem={id:string;title:string;summary:string;region:string;hours:string;requirements:string;body:string;tasks:string[];profile:string[];demo:boolean;terms?:string;closed?:boolean;image?:{src:string;alt:string}};
type SnapshotEntry={kind:string;slug:string;payload:Record<string,string>;asset:{id:string;alt:string}|null};
const snapshot:SnapshotEntry[]|null=readSnapshot();
export const usingCms=snapshot!==null;
export const usingDemoCms=import.meta.env.NVO_PAGES_DEMO==='true'&&!!import.meta.env.NVO_DEMO_CONTENT_SNAPSHOT;
export function mergeDemo<T extends {id:string}>(baseline:T[],updated:T[]):T[]{const map=new Map(baseline.map(e=>[e.id,e]));for(const e of updated)map.set(e.id,e);return [...map.values()];}
export const news:NewsItem[]=snapshot===null?demoNews:usingDemoCms?mergeDemo<NewsItem>(demoNews,snapshotNews(snapshot)).sort((a,b)=>b.date.localeCompare(a.date)):snapshotNews(snapshot);
export const jobs:JobItem[]=snapshot===null?demoJobs:usingDemoCms?mergeDemo<JobItem>(demoJobs,snapshotJobs(snapshot)):snapshotJobs(snapshot);
export const openJobs=jobs.filter(j=>!j.closed);

export type CMSProject={id:string;data:Omit<Project,'id'>;situation:string;deployment:string;result:string};
export const cmsProjects:CMSProject[]|null=snapshot===null?null:snapshotProjects(snapshot);
export function projectEntriesFor<T extends {id:string}>(baseline:T[]):(T|CMSProject)[]{return cmsProjects===null?baseline:usingDemoCms?mergeDemo<T|CMSProject>(baseline,cmsProjects):cmsProjects;}

export const cmsAlbums:{title:string;description:string;photos:{src:string;alt:string}[]}[]|null=(usingDemoCms&&!snapshot?.some(e=>e.kind==='album')?null:snapshot)?.filter(e=>e.kind==='album').map(e=>({title:e.payload.title,description:e.payload.description,photos:(snapshot??[]).filter(p=>p.kind==='photo'&&p.payload.album===e.slug).map(p=>imageFor(p)!)}))??null;
export const pageSections=(page:string):{id:string;title:string;body:string}[]=>snapshotPageSections(snapshot,page);
export const pageText=(page:string)=>snapshot?.find(e=>e.kind==='page'&&e.payload.page===page&&!e.payload.block)?.payload;
export const websiteCopy=(key:string):string=>import.meta.env.NVO_CMS_TEMPLATE_MODE==='true'?'NVO__COPY__'+key+'__END':resolvePageCopy(snapshot,key);
export const legalText=(page:string)=>snapshot?.find(e=>e.kind==='legal'&&e.payload.page===page)?.payload;
export const company={name:'Nederlandse Verkeersondersteuning B.V.',address:'Hulswitweg 89, 2031 BG Haarlem',kvk:'92933114',branch:'000058507205',phone:'06 23877795',email:'info@nvo.academy',availability:'Maandag t/m vrijdag: 08:00–17:00 uur. Tijdens drukte kunnen wij uw oproep niet altijd direct beantwoorden. Buiten deze tijden kunt u ook bellen, maar is bereikbaarheid niet gegarandeerd.',...snapshot?.find(e=>e.kind==='company')?.payload} as Record<string,string>;
export const phoneHref='tel:'+company.phone.replace(/[^+0-9]/g,'').replace(/^0/,'+31');
export const pageNames:Record<string,string>={'/':'Home','/diensten/':'Diensten','/diensten/bouw-infra/':'Bouw & Infra','/diensten/mobiliteit-evenementen/':'Mobiliteit & Evenementen','/over-nvo/':'Over NVO','/projecten/':'Projecten','/nieuws/':'Nieuws','/werken-bij/':'Werken bij','/contact/':'Contact'};


export const pageLayout=(page:string)=>!page?undefined:snapshot?.find(e=>e.kind==='page'&&e.payload.block===layoutKey(page)&&e.payload.page===page)?.payload.body;
