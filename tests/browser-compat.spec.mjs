import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('browser navigation, gallery, filters and map '+viewport.width,async({browser})=>{
test.setTimeout(180000);
const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.type(),m.text())});
for(const path of ['/','/diensten/','/projecten/','/over-nvo/','/werken-bij/','/nieuws/','/contact/','/contact/algemeen/','/contact/project/','/contact/sollicitatie/']){
expect((await page.goto(origin+path)).status()).toBe(200);
await expect(page.locator('h1')).toBeVisible();
if(path==='/'||path==='/projecten/'){const region=page.getByRole('region',{name:'Interactieve werkgebiedkaart'});await expect(region).toBeVisible({timeout:15000});await region.scrollIntoViewIfNeeded();await expect(region).toHaveAttribute('data-map-ready','true',{timeout:45000});await expect(page.getByText('Kaart niet beschikbaar. Gebruik de projectlijst.')).toHaveCount(0);}
expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
}
await page.goto(origin+'/over-nvo/');const gallery=page.locator('nvo-gallery');await gallery.locator('[data-index]').first().click();await expect(gallery.getByRole('dialog')).toBeVisible();await page.keyboard.press('ArrowRight');await expect(gallery.locator('[data-count]')).toHaveText('2 / 6');await page.keyboard.press('Escape');await expect(gallery.getByRole('dialog')).not.toBeVisible();
await page.goto(origin+'/projecten/');await page.getByRole('combobox',{name:'Sector',exact:true}).selectOption('bouw-infra');await expect(page.getByRole('status')).toContainText('6 projecten');
const map=page.getByRole('region',{name:'Interactieve werkgebiedkaart'});await expect(map).toBeVisible({timeout:15000});await map.scrollIntoViewIfNeeded();await expect(map).toHaveAttribute('data-map-ready','true',{timeout:45000});await page.screenshot({path:'test-results/browser-map-'+viewport.width+'.png',fullPage:true});expect(errors).toEqual([]);await page.close();
});}
