import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
for(const [width,height] of [[320,568],[360,800],[390,844],[568,320],[768,1024],[1024,768],[1280,800],[1920,1080]]){
test('responsive route audit '+width+'x'+height,async({browser})=>{
test.setTimeout(180000);
const page=await browser.newPage({viewport:{width,height}});
const pending=['/','/diensten/','/diensten/bouw-infra/','/diensten/mobiliteit-evenementen/','/projecten/','/over-nvo/','/werken-bij/','/nieuws/','/contact/','/contact/algemeen/','/contact/project/','/contact/sollicitatie/','/privacy/'],seen=new Set();
while(pending.length){const path=pending.shift();if(seen.has(path))continue;seen.add(path);
const res=await page.goto(origin+path);expect(res.status(),path).toBe(200);
await page.evaluate(()=>document.fonts.ready);
const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+2||e.scrollWidth>e.clientWidth+2&&e.clientWidth>0).slice(0,15).map(e=>({tag:e.tagName,cls:String(e.className),right:e.getBoundingClientRect().right}))}));
expect(overflow.scroll,path+' '+JSON.stringify(overflow)).toBeLessThanOrEqual(width+2);
await expect(page.locator('h1')).toBeVisible();
for(const href of await page.locator('a[href]').evaluateAll(as=>as.map(a=>a.href))){const u=new URL(href);if(u.origin===origin&&/^\/(projecten|nieuws|werken-bij)\/.+/.test(u.pathname)&&!seen.has(u.pathname))pending.push(u.pathname);}
if(['/','/projecten/','/contact/','/contact/algemeen/','/contact/project/','/contact/sollicitatie/','/werken-bij/'].includes(path))await page.screenshot({path:'test-results/responsive-'+width+'-'+height+'-'+(path.replaceAll('/','')||'home')+'.png',fullPage:true});
}
expect(seen.size).toBeGreaterThanOrEqual(37);await page.close();
});}
