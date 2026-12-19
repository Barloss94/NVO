import { chromium } from 'playwright';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:4321';
const base='/NVO/';
const canonicalOrigin='https://barloss94.github.io';
let ready=false;
for(let i=0;i<60;i++){
  try{const response=await fetch(origin+base);if(response.ok){ready=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,1000));
}
assert(ready,'Preview did not start');
async function walk(dir){const files=[];for(const e of await readdir(dir,{withFileTypes:true})){const path=join(dir,e.name);if(e.isDirectory())files.push(...await walk(path));else files.push(path);}return files;}
const files=await walk('dist');
const routes=files.filter(path=>path.endsWith('/index.html')||path==='dist/index.html').map(path=>base+relative('dist',path).replace(/index\.html$/,''));
assert(routes.length>=37,'All listing and detail routes must be included');
assert((await readFile('dist/robots.txt','utf8')).includes('Disallow: /'));
assert(!(await readFile('dist/sitemap.xml','utf8')).includes('<loc>'));
assert(!files.some(path=>path.includes('/design-system/')));
function localPath(url,route){
  const u=new URL(url,origin+route);
  if(u.origin!==origin)return null;
  assert(u.pathname.startsWith(base),'Path escapes Pages prefix: '+u.pathname+' on '+route);
  return 'dist/'+decodeURIComponent(u.pathname.slice(base.length));
}
async function checkRef(url,route){
  if(!url||url.startsWith('#')||/^(?:data:|blob:|mailto:|tel:)/i.test(url))return;
  const path=localPath(url,route);
  if(!path)return;
  const data=await stat(path).catch(()=>null);
  assert(data,'Missing public asset or route: '+url+' on '+route);
  if(data.isDirectory())assert((await stat(join(path,'index.html')).catch(()=>null))?.isFile(),'Missing index: '+url);
}
const browser=await chromium.launch();
const result={pages:[],map:false,form:false,mobile:false};
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const failures=[];
 page.on('pageerror',e=>failures.push(e.message));
 page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)failures.push(r.status()+' '+r.url());});
 for(const route of routes){
   const response=await page.goto(origin+route,{waitUntil:'domcontentloaded'});
   assert(response?.ok(),'Route failed: '+route);
   const meta=await page.locator('meta[name=robots]').getAttribute('content');
   assert(meta?.includes('noindex')&&meta?.includes('nofollow'),'Missing preview robots meta: '+route);
   assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),canonicalOrigin+route);
   assert.equal(await page.locator('.demo-notice').count(),1,'Missing demo disclosure: '+route);
   const hrefs=await page.evaluate(()=>Array.from(document.querySelectorAll('a[href],link[href],script[src],img[src],source[src],video[poster],[srcset],[data-src]')).flatMap(el=>['href','src','poster','data-src'].map(attr=>el.getAttribute(attr)).concat((el.getAttribute('srcset')||'').split(',').map(s=>s.trim().split(/\s+/)[0])).filter(Boolean)));
   for(const href of new Set(hrefs))await checkRef(href,route);
   await page.evaluate(async()=>{
     // Gallery lightbox starts with no source; it is populated only when opened.
     const images=Array.from(document.querySelectorAll('img[src]:not([src=""]),img[srcset]'));
     for(const image of images)image.loading='eager';
     await Promise.all(images.map(async image=>{try{await image.decode();}catch{throw new Error('Image failed: '+(image.currentSrc||image.src));}}));
   });
   if(/^\/NVO\/werken-bij\/[^/]+\/$/.test(route)){
     assert.equal(await page.locator('main form').count(),1,'One application per vacancy');
     assert.equal(await page.locator('#application-role').inputValue(),(await page.locator('h1').textContent()).trim(),'Correct vacancy preselection');
     assert.equal(await page.getByRole('link',{name:'Bekijk demonstratieformulier'}).getAttribute('href'),'#sollicitatie');
   }
   result.pages.push(route);
 }
 await page.goto(origin+base+'over-nvo/');
 await page.locator('nvo-gallery [data-index="0"]').click();
 const gallery=page.getByRole('dialog',{name:'Fotogalerij'});
 await gallery.waitFor();
 await gallery.locator('img[data-photo]').evaluate(img=>img.decode());
 await gallery.getByRole('button',{name:'Sluiten'}).click();
 await page.goto(origin+base+'projecten/');
 const map=page.getByRole('region',{name:'Interactieve werkgebiedkaart'});
 await map.scrollIntoViewIfNeeded();
 await page.waitForSelector('[data-map-ready="true"]',{timeout:45000});
 await page.getByRole('combobox',{name:'Sector',exact:true}).selectOption('bouw-infra');
 await page.getByRole('status').filter({hasText:'6 projecten'}).waitFor();
 const range=await fetch(origin+base+'maps/netherlands.pmtiles',{headers:{Range:'bytes=0-127'}});
 assert.equal(range.status,206,'PMTiles byte ranges unavailable');
 assert.equal((await range.arrayBuffer()).byteLength,128);
 result.map=true;
 await page.goto(origin+base+'contact/');
 assert.equal(await page.locator('main form').count(),0,'Contact landing must only offer choices');
 const choices=page.getByRole('navigation',{name:'Contactmogelijkheden'});
 assert.equal(await choices.getByRole('link').count(),3);
 for(const [type,label] of [['project','Project / offerte'],['sollicitatie','Sollicitatie'],['algemeen','Algemene vraag']]){
  await choices.getByRole('link',{name:label}).click();
  await page.waitForURL(origin+base+'contact/'+type+'/');
  assert.equal(await page.locator('main form').count(),1,'One isolated form per contact page');
  if(type==='sollicitatie')assert.equal(await page.locator('#application-role').inputValue(),'','Standalone application must allow a free selection');
  if(type!=='algemeen'){await page.getByRole('link',{name:'Alle contactmogelijkheden'}).click();await page.waitForURL(origin+base+'contact/');}
 }
 const form=page.locator('#algemeen form');
 const sent=[];
 const onRequest=r=>{if(!['GET','HEAD'].includes(r.method()))sent.push(r.url());};
 page.on('request',onRequest);
 await form.locator('[name=naam]').fill('Demo Test');
 await form.locator('[name=email]').fill('demo@example.invalid');
 await form.locator('[name=onderwerp]').selectOption({label:'Algemene informatie'});
 await form.locator('[name=bericht]').fill('Fictieve test, geen echte aanvraag.');
 await form.locator('[name=confirm]').check();
 await form.getByRole('button',{name:'Test formulier'}).click();
 await form.getByRole('status').filter({hasText:'Er zijn geen gegevens verzonden of opgeslagen.'}).waitFor();
 assert.deepEqual(sent,[],'A demo form initiated an HTTP write');
 result.form=true;
 await page.close();
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await mobile.goto(origin+base);
 await mobile.locator('#menu-toggle').click();
 await mobile.locator('#mobile-menu').getByRole('link',{name:'Diensten',exact:true}).click();
 await mobile.waitForURL(origin+base+'diensten/');
 assert(await mobile.locator('h1').isVisible());
 assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile horizontal overflow');
 result.mobile=true;
 await mobile.close();
 assert.deepEqual(failures,[],'Browser errors or failed resources');
}finally{
 await browser.close();
 await writeFile('phase7-report.json',JSON.stringify(result,null,2));
}
console.log('Phase 7 passed:',result.pages.length,'pages, map, demo form, mobile navigation.');
