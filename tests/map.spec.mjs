import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('map and filters '+viewport.width,async({browser})=>{
test.setTimeout(90000);const page=await browser.newPage({viewport});const consoleErrors=[];page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())});try{const errors=[];const external=[];let mapBytes=0;
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4321/')&&r.url().startsWith('http'))external.push(r.url())});
page.on('response',async r=>{if(r.url().endsWith('.pmtiles'))mapBytes+=Number(r.headers()['content-length']||0)});
await page.goto('http://127.0.0.1:4321/projecten/');
await expect(page.locator('.maplibregl-canvas')).toBeVisible({timeout:30000});
await expect(page.getByText('Kaart niet beschikbaar.')).toHaveCount(0);
await expect.poll(()=>mapBytes,{timeout:30000}).toBeGreaterThan(0);
await expect(page.getByRole('region',{name:'Interactieve werkgebiedkaart'})).toHaveAttribute('data-map-ready','true',{timeout:30000});
expect(mapBytes).toBeLessThan(25000000);
for(const name of ['Sector','Dienst','Regio','Jaar','Sorteren'])await expect(page.getByRole('combobox',{name,exact:true})).toBeVisible();
await page.getByRole('combobox',{name:'Sector',exact:true}).selectOption('bouw-infra');
await expect(page.getByRole('status')).toContainText('6 projecten');
await page.getByRole('button',{name:'Lijst',exact:true}).click();
await expect(page.locator('.maplibregl-canvas')).toHaveCount(0);
await page.getByRole('button',{name:'Kaart en lijst',exact:true}).click();
await expect(page.locator('.maplibregl-canvas')).toBeVisible();
await page.getByRole('button',{name:'Filters wissen'}).click();
await expect(page.getByRole('status')).toContainText('12 projecten');
await expect(page.getByRole('region',{name:'Interactieve werkgebiedkaart'})).toHaveAttribute('data-map-ready','true',{timeout:30000});
await page.screenshot({path:'test-results/map-'+viewport.width+'.png',fullPage:true});
console.log('Map bytes:',mapBytes,'browser console errors:',consoleErrors);
expect(errors).toEqual([]);expect(external).toEqual([]);}finally{await page.screenshot({path:'test-results/diagnostic-'+viewport.width+'.png',fullPage:true}).catch(()=>{});console.log('Browser console errors:',consoleErrors);await page.close();}
});}

for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('map interactions and dark theme '+viewport.width,async({browser})=>{
test.setTimeout(120000);
const page=await browser.newPage({viewport});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const map=page.getByRole('region',{name:'Interactieve werkgebiedkaart'});
const ready=()=>expect(map).toHaveAttribute('data-map-ready','true',{timeout:30000});
const canvas=map.locator('.maplibregl-canvas');
try{
await page.goto('http://127.0.0.1:4321/projecten/');
await map.scrollIntoViewIfNeeded();await ready();
await expect(map).toHaveAttribute('data-map-theme','dark');
await expect(map).toHaveAttribute('data-background','#263c4b');
await expect.poll(async()=>Number(await map.getAttribute('data-cluster-count'))).toBeGreaterThan(0);
const center=JSON.parse(await map.getAttribute('data-camera-center'));expect(center[0]).toBeGreaterThan(4.8);expect(center[0]).toBeLessThan(5.8);expect(center[1]).toBeGreaterThan(51.8);expect(center[1]).toBeLessThan(52.5);await map.screenshot({path:'test-results/netherlands-overview-'+viewport.width+'.png'});
const before=Number(await map.getAttribute('data-zoom'));
const cluster=JSON.parse(await map.getAttribute('data-clusters-position'));
await canvas.click({position:cluster});
await expect.poll(async()=>Number(await map.getAttribute('data-zoom')),{timeout:15000}).toBeGreaterThan(before);
for(let i=0;i<6;i++){
if(Number(await map.getAttribute('data-point-count'))>0)break;
const pos=await map.getAttribute('data-clusters-position');
if(!pos)break;
const z=Number(await map.getAttribute('data-zoom'));
await canvas.click({position:JSON.parse(pos)});
await expect.poll(async()=>Number(await map.getAttribute('data-zoom')),{timeout:15000}).toBeGreaterThan(z);
}
await expect.poll(async()=>Number(await map.getAttribute('data-point-count'))).toBeGreaterThan(0);
await canvas.click({position:JSON.parse(await map.getAttribute('data-points-position'))});
const popup=map.locator('.maplibregl-popup');
await expect(popup).toBeVisible();
await expect(popup.getByRole('link',{name:'Bekijk demonstratieproject'})).toHaveAttribute('href',/\/projecten\/.+\/$/);
await expect(popup).toContainText('indicatief');
await map.screenshot({path:'test-results/dark-popup-'+viewport.width+'.png'});
await page.goto('http://127.0.0.1:4321/projecten/');
await map.scrollIntoViewIfNeeded();await ready();
for(const sector of ['bouw-infra','mobiliteit-evenementen']){
await page.getByRole('combobox',{name:'Sector',exact:true}).selectOption(sector);
await expect(page.getByRole('status')).toContainText('6 projecten');
await map.scrollIntoViewIfNeeded();await ready();
await expect.poll(async()=>Number(await map.getAttribute('data-point-count'))+Number(await map.getAttribute('data-cluster-count'))).toBeGreaterThan(0);
for(let i=0;i<5;i++){
const icons=JSON.parse(await map.getAttribute('data-rendered-icons')||'[]');
if(icons.includes(sector))break;
const pos=await map.getAttribute('data-clusters-position');
if(!pos)break;
const z=Number(await map.getAttribute('data-zoom'));
await canvas.click({position:JSON.parse(pos)});
await expect.poll(async()=>Number(await map.getAttribute('data-zoom')),{timeout:15000}).toBeGreaterThan(z);
}
await expect.poll(async()=>JSON.parse(await map.getAttribute('data-rendered-icons')||'[]')).toContain(sector);
await map.screenshot({path:'test-results/icon-'+sector+'-'+viewport.width+'.png'});
await page.goto('http://127.0.0.1:4321/projecten/');
await map.scrollIntoViewIfNeeded();await ready();
}
await page.goto('http://127.0.0.1:4321/');
await map.scrollIntoViewIfNeeded();await ready();
await expect(map).toHaveAttribute('data-map-theme','dark');
await expect(map).toHaveAttribute('data-background','#263c4b');
await map.screenshot({path:'test-results/dark-map-'+viewport.width+'.png'});
expect(errors).toEqual([]);
}finally{await page.screenshot({path:'test-results/interactions-diagnostic-'+viewport.width+'.png',fullPage:true}).catch(()=>{});await page.close();}
});}
