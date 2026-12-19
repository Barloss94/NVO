import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('map and filters '+viewport.width,async({browser})=>{
const page=await browser.newPage({viewport});const errors=[];const external=[];let mapBytes=0;
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4321/')&&r.url().startsWith('http'))external.push(r.url())});
page.on('response',async r=>{if(r.url().endsWith('.pmtiles'))mapBytes+=Number(r.headers()['content-length']||0)});
await page.goto('http://127.0.0.1:4321/projecten/');
await expect(page.locator('.maplibregl-canvas')).toBeVisible({timeout:30000});
await expect(page.getByText('Kaart niet beschikbaar.')).toHaveCount(0);
await expect.poll(()=>mapBytes,{timeout:30000}).toBeGreaterThan(0);
await page.waitForTimeout(1500);
expect(mapBytes).toBeLessThan(25000000);
await page.getByLabel('Sector',{exact:true}).selectOption('bouw-infra');
await expect(page.getByRole('status')).toContainText('6 projecten');
await page.getByRole('button',{name:'Lijst',exact:true}).click();
await expect(page.locator('.maplibregl-canvas')).toHaveCount(0);
await page.getByRole('button',{name:'Kaart en lijst',exact:true}).click();
await expect(page.locator('.maplibregl-canvas')).toBeVisible();
await page.getByRole('button',{name:'Filters wissen'}).click();
await expect(page.getByRole('status')).toContainText('12 projecten');
await page.screenshot({path:'test-results/map-'+viewport.width+'.png',fullPage:true});
expect(errors).toEqual([]);expect(external).toEqual([]);await page.close();
});}
