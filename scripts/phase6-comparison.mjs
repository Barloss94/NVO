import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const out='comparison-results';await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox']});
const nvo='http://127.0.0.1:4321',venn='https://venn.nl/';
for(let i=0;i<30;i++){try{if((await fetch(nvo)).ok)break;}catch{}await new Promise(r=>setTimeout(r,1000));}
async function ready(page,site,name,width){
 await page.evaluate(async()=>{await document.fonts.ready;for(const img of document.images)if(img.getAttribute('src'))img.loading='eager';});
 // Full-page screenshot alone does not trigger client:visible hydration.
 if(site==='venn'){
  await page.waitForTimeout(1000);
  await page.screenshot({path:out+'/venn-'+name+'-'+width+'-initial.png',timeout:30000});
  const reject=page.getByText('Afwijzen',{exact:true}).first();
  if(await reject.isVisible()){await reject.click({timeout:8000});await page.waitForTimeout(800);}
 }
 if(site==='nvo'&&['home','projects'].includes(name)){
  const map=page.getByRole('region',{name:'Interactieve werkgebiedkaart'});
  await map.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('[data-map-ready="true"]'),{},{timeout:30000});
 }
 await page.evaluate(async()=>{
  const visible=[...document.images].filter(img=>img.getAttribute('src')&&img.getBoundingClientRect().width>0&&img.getBoundingClientRect().height>0);
  await Promise.race([Promise.allSettled(visible.map(img=>img.decode())),new Promise(r=>setTimeout(r,15000))]);
  window.scrollTo(0,0);
 });
 await page.waitForTimeout(1200);
 const unloaded=await page.evaluate(()=>[...document.images].filter(img=>img.getAttribute('src')&&img.getBoundingClientRect().width>0&&img.getBoundingClientRect().height>0&&(!img.complete||img.naturalWidth===0)).map(img=>img.currentSrc||img.src));
 if(site==='nvo'&&unloaded.length)throw Error('Visible images not loaded: '+unloaded.join(', '));
 return unloaded;
}
const rows=[];const vennPaths={about:'/over-venn/',infra:'/bouw-infra/',events:'/mobiliteit-evenementen/',jobs:'/werken-bij/',news:'/nieuws/',contact:'/contact/'};const routes=[['home','/','Home'],['about','/over-nvo/','Wie is VENN'],['infra','/diensten/bouw-infra/','Bouw & Infra'],['events','/diensten/mobiliteit-evenementen/','Evenementen'],['projects','/projecten/',null],['jobs','/werken-bij/','WERKEN BIJ'],['news','/nieuws/','NIEUWS UPDATES'],['contact','/contact/','Contact']];
try{
const discovery=await browser.newPage();await discovery.goto(venn,{waitUntil:'domcontentloaded',timeout:45000});const links=await discovery.locator('a[href]').evaluateAll(a=>a.map(x=>({text:x.textContent.trim(),url:x.href})));await discovery.close();await writeFile(out+'/venn-links.json',JSON.stringify(links,null,2));
for(const [width,height] of [[1920,1080],[768,1024],[390,844]]){for(const [name,path,label] of routes){for(const [site,url] of [['nvo',nvo+path],['venn',name==='home'?venn:vennPaths[name]?links.find(x=>new URL(x.url).hostname===new URL(venn).hostname&&new URL(x.url).pathname===vennPaths[name])?.url:null]]){if(!url){rows.push({site,name,width,status:'no equivalent discovered'});continue;}const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});const page=await context.newPage();try{const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});const unloadedImages=await ready(page,site,name,width);await page.screenshot({path:out+'/'+site+'-'+name+'-'+width+'.png',fullPage:true,timeout:30000});const info=await page.evaluate(()=>({title:document.title,h1:[...document.querySelectorAll('h1')].map(x=>x.innerText),overflow:document.documentElement.scrollWidth-innerWidth,description:document.querySelector('meta[name=description]')?.content,links:document.querySelectorAll('a[href]').length}));const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();rows.push({site,name,width,url,status:response?.status(),...info,unloadedImages,violations:axe.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length})),incomplete:axe.incomplete.map(v=>v.id)});}catch(e){console.error(site,name,width,e);rows.push({site,name,width,url,error:String(e)});}finally{await context.close();await writeFile(out+'/results.json',JSON.stringify(rows,null,2));}}}}
}finally{await browser.close();}
if(rows.some(r=>r.error||typeof r.status==='number'&&r.status>=400))process.exitCode=1;
