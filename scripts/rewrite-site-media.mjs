import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {SITE_MEDIA,siteMediaUrl} from '../src/lib/cms/site-media.mjs';
export function rewriteMediaReferences(html,base){
 // Only exact allowlisted image/video paths at an attribute or srcset boundary.
 for(const path of Object.keys(SITE_MEDIA)){
  const encoded=path.split('/').map(encodeURIComponent).join('/');
  for(const candidate of new Set([base+'/'+path,base+'/'+encoded])){
   const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
   html=html.replace(new RegExp('(["\'\\s])'+escape(candidate)+'(?=["\'\\s,])','g'),(_,prefix)=>prefix+siteMediaUrl(path));
  }
 }
 return html;
}
export async function rewriteSiteMedia(dir,base=''){
 let count=0;async function walk(path){for(const e of await readdir(path,{withFileTypes:true})){const p=join(path,e.name);if(e.isDirectory())await walk(p);else if(e.name.endsWith('.html')){const html=await readFile(p,'utf8'),changed=rewriteMediaReferences(html,base);if(changed!==html){await writeFile(p,changed);count++;}}}}await walk(dir);return count;
}
if(process.argv[1]?.endsWith('/rewrite-site-media.mjs')&&process.env.NVO_SITE_MEDIA_REMOTE==='true')console.log('Remote media references in',await rewriteSiteMedia(process.argv[2]||'dist',process.env.NVO_PAGES_DEMO==='true'?'/NVO':''),'pages');
