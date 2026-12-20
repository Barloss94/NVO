import type {Project} from '../../components/Portfolio';
import {news as demoNews,jobs as demoJobs} from '../../data/demo';
import {readSnapshot,snapshotNews,snapshotJobs,snapshotProjects} from './publication.mjs';
export type NewsItem={id:string;title:string;summary:string;category:string;date:string;body:string;sections:{title:string;body:string}[];demo:boolean};
export type JobItem={id:string;title:string;summary:string;region:string;hours:string;requirements:string;body:string;tasks:string[];profile:string[];demo:boolean;terms?:string;closed?:boolean};
const snapshot=readSnapshot();
export const usingCms=snapshot!==null;
export const news:NewsItem[]=snapshot===null?demoNews:snapshotNews(snapshot);
export const jobs:JobItem[]=snapshot===null?demoJobs:snapshotJobs(snapshot);
export const openJobs=jobs.filter(j=>!j.closed);

export type CMSProject={id:string;data:Omit<Project,'id'>;situation:string;deployment:string;result:string};
export const cmsProjects:CMSProject[]|null=snapshot===null?null:snapshotProjects(snapshot);
