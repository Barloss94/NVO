import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('phase 3 integrated route and privacy audit '+viewport.width,async({browser})=>{
test.setTimeout(180000);const page=await browser.newPage({viewport});const errors=[],external=[],bad=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url())});page.on('response',r=>{if(r.status()>=400)bad.push(r.url()+': '+r.status())});
const pending=['/','/diensten/','/diensten/bouw-infra/','/diensten/mobiliteit-evenementen/','/projecten/','/over-nvo/','/werken-bij/','/nieuws/','/contact/','/privacy/'],seen=new Set();
while(pending.length){const path=pending.shift();if(seen.has(path))continue;seen.add(path);const res=await page.goto(origin+path);expect(res.status(),path).toBe(200);await expect(page.locator('h1'),path).toHaveCount(1);await expect(page.locator('meta[name=robots]')).toHaveAttribute('content',/noindex/);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),path).toBeTruthy();const links=await page.locator('a[href]').evaluateAll(as=>as.map(a=>a.href));for(const href of links){const u=new URL(href);if(u.origin===origin&&/^\/(projecten|nieuws|werken-bij)\/.+/.test(u.pathname)&&!seen.has(u.pathname))pending.push(u.pathname);}if(path==='/')await page.screenshot({path:'test-results/home-'+viewport.width+'.png',fullPage:true});}
expect(seen.size).toBeGreaterThanOrEqual(34);expect(errors).toEqual([]);expect(external).toEqual([]);expect(bad).toEqual([]);await page.close();
});}
