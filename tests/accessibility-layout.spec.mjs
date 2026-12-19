import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
const routes=['/','/diensten/','/projecten/','/over-nvo/','/werken-bij/','/nieuws/','/contact/','/contact/algemeen/','/contact/project/','/contact/sollicitatie/','/privacy/'];
for(const width of [320,640,1280]){
test('reflow and user text spacing '+width,async({browser})=>{
const context=await browser.newContext({viewport:{width,height:800}});const page=await context.newPage();
for(const path of routes){await page.goto(origin+path);await page.addStyleTag({content:'* {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important;} p {margin-bottom:2em !important;}'});await page.evaluate(()=>document.fonts.ready);expect(await page.evaluate(()=>document.documentElement.scrollWidth),path+' '+JSON.stringify(await page.evaluate(()=>Array.from(document.querySelectorAll('body *')).filter(e=>e.getBoundingClientRect().right>innerWidth+2).slice(0,20).map(e=>({tag:e.tagName,cls:String(e.className),right:e.getBoundingClientRect().right}))))).toBeLessThanOrEqual(width+2);await expect(page.locator('h1')).toBeVisible();}
await context.close();
});}
test('accessible names and image alternatives',async({page})=>{
for(const path of routes){await page.goto(origin+path);expect(await page.locator('img:not([alt])').count(),path).toBe(0);const snapshot=await page.locator('body').ariaSnapshot();expect(snapshot,path).toContain('main');expect(snapshot,path).toContain('heading');}
});
test('mobile primary navigation target sizes',async({browser})=>{
const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage();await page.goto(origin+'/');for(const el of await page.locator('#menu-toggle,.mobile-actions a').all()){const b=await el.boundingBox();expect(b.width).toBeGreaterThanOrEqual(24);expect(b.height).toBeGreaterThanOrEqual(24);}await context.close();
});

test('phase 6 header controls stay on one line and desktop avoids duplicate menu',async({browser})=>{
 for(const width of [320,390,768,1280,1920]){
  const context=await browser.newContext({viewport:{width,height:844}});
  const page=await context.newPage();await page.goto(origin+'/');await page.evaluate(()=>document.fonts.ready);
  const menu=page.locator('#menu-toggle');
  if(width<1024){
   await expect(menu).toBeVisible();
   expect(await menu.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length;})).toBe(1);
  }else await expect(menu).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
  await context.close();
 }
});

test('phase 6 reserved logo dimensions and responsive portrait source',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
 const page=await context.newPage();
 await page.goto(origin+'/werken-bij/');
 const logo=page.locator('#site-header img');
 await expect(logo).toHaveAttribute('width','640');
 await expect(logo).toHaveAttribute('height','368');
 const portrait=page.locator('.nvo-editorial-media img');
 await portrait.evaluate(img=>img.decode());
 const source=await portrait.evaluate(img=>({url:img.currentSrc,ratio:img.naturalWidth/img.naturalHeight}));
 expect(source.url).toMatch(/-hero-(480|640|756)\.webp$/);
 expect(source.ratio).toBeGreaterThan(1.55);
 expect(source.ratio).toBeLessThan(1.65);
 const response=await page.request.get(source.url);
 expect(response.ok()).toBe(true);
 expect((await response.body()).byteLength).toBeLessThan(95*1024);
 await page.goto(origin+'/');
 for(const photo of await page.locator('.nvo-sector-photo').all()){
  await expect(photo).toHaveAttribute('loading','lazy');
  await expect(photo).toHaveAttribute('alt','');
  await photo.scrollIntoViewIfNeeded();
  await photo.evaluate(img=>img.decode());
 }
 await context.close();
});
