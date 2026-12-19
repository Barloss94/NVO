import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const dir='comparison-results';await mkdir(dir,{recursive:true});
const rows=JSON.parse(await readFile(dir+'/results.json','utf8'));const pairs=rows.filter(r=>r.width===1920&&r.status===200&&rows.some(s=>s.width===1920&&s.name===r.name&&s.site!==r.site&&s.status===200));
const results=[];
for(const r of pairs){for(const profile of ['mobile','desktop']){const path=dir+'/lh-'+r.site+'-'+r.name+'-'+profile+'.json';const args=['lighthouse',r.url,'--only-categories=performance','--chrome-flags=--headless --no-sandbox','--output=json','--output-path='+path,'--quiet'];if(profile==='desktop')args.push('--preset=desktop');const run=spawnSync('npx',args,{stdio:'inherit',timeout:120000});try{const j=JSON.parse(await readFile(path,'utf8'));results.push({site:r.site,name:r.name,profile,score:j.categories.performance.score*100,lcp:j.audits['largest-contentful-paint'].numericValue,cls:j.audits['cumulative-layout-shift'].numericValue,tbt:j.audits['total-blocking-time'].numericValue});}catch{results.push({site:r.site,name:r.name,profile,error:run.status??String(run.error)});}await writeFile(dir+'/performance-summary.json',JSON.stringify(results,null,2));}}
if(!pairs.length||results.some(r=>r.error!==undefined))process.exitCode=1;
