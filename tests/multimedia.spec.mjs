import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('multimedia and navigation '+viewport.width,async({browser})=>{
test.setTimeout(120000);
const page=await browser.newPage({viewport,hasTouch:viewport.width===390});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(origin+'/over-nvo/');
const gallery=page.locator('nvo-gallery');const dialog=gallery.getByRole('dialog');
await expect(gallery.locator('[data-index]')).toHaveCount(6);
await gallery.locator('[data-index]').first().click();await expect(dialog).toBeVisible();await expect(dialog.locator('[data-count]')).toHaveText('1 / 6');
await dialog.getByRole('button',{name:'Volgende'}).click();await expect(dialog.locator('[data-count]')).toHaveText('2 / 6');
await page.keyboard.press('ArrowLeft');await expect(dialog.locator('[data-count]')).toHaveText('1 / 6');
if(viewport.width===390){await dialog.locator('[data-photo]').evaluate(el=>{for(const [type,x] of [['touchstart',200],['touchend',50]]){const touch=new Touch({identifier:1,target:el,clientX:x,clientY:100});el.dispatchEvent(new TouchEvent(type,{bubbles:true,changedTouches:[touch],touches:type==='touchstart'?[touch]:[]}));}});await expect(dialog.locator('[data-count]')).toHaveText('2 / 6');}
await dialog.getByRole('button',{name:'Diavoorstelling starten'}).click();const before=await dialog.locator('[data-count]').textContent();await expect(dialog.locator('[data-count]')).not.toHaveText(before,{timeout:7000});await dialog.getByRole('button',{name:'Diavoorstelling pauzeren'}).click();const paused=await dialog.locator('[data-count]').textContent();await page.waitForTimeout(5200);await expect(dialog.locator('[data-count]')).toHaveText(paused);
await page.screenshot({path:'test-results/gallery-'+viewport.width+'.png'});await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(gallery.locator('[data-index]').first()).toBeFocused();
const video=page.locator('video');await expect(video).toHaveAttribute('controls','');await expect(video).not.toHaveAttribute('autoplay','');await video.evaluate(v=>{v.preload='metadata';v.load()});await expect.poll(()=>video.evaluate(v=>v.readyState),{timeout:20000}).toBeGreaterThan(0);await expect.poll(()=>video.evaluate(v=>v.duration)).toBeGreaterThan(0);
await page.getByLabel('Beweging op de website').selectOption('reduce');await expect(page.locator('html')).toHaveAttribute('data-motion','reduce');
await page.getByRole('navigation',{name:'Footernavigatie'}).getByRole('link',{name:'Projecten'}).click();await expect(page).toHaveURL(/projecten\/$/);await expect(page.locator('html')).toHaveAttribute('data-motion','reduce');
const map=page.getByRole('region',{name:'Interactieve werkgebiedkaart'});await map.scrollIntoViewIfNeeded();await expect(map).toHaveAttribute('data-map-ready','true',{timeout:30000});
await page.getByRole('combobox',{name:'Sector',exact:true}).selectOption('bouw-infra');await expect(page.getByRole('status')).toContainText('6 projecten');
if(viewport.width===390){await page.locator('#menu-toggle').click();await expect(page.locator('#mobile-menu')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#mobile-menu')).not.toBeVisible();}
await page.getByRole('navigation',{name:'Footernavigatie'}).getByRole('link',{name:'Werken bij'}).click();await page.locator('main a[href*="/werken-bij/beroepsverkeersregelaar/"]').first().click();await page.getByRole('link',{name:'Bekijk demonstratieformulier'}).click();await expect(page).toHaveURL(/\/werken-bij\/beroepsverkeersregelaar\/#sollicitatie$/);await expect(page.locator('#application-wizard').getByLabel('Functie',{exact:true})).toHaveValue('Beroepsverkeersregelaar');await page.locator('#application-wizard').getByRole('button',{name:'Volgende'}).click();await expect(page.locator('#application-wizard').getByLabel('Naam',{exact:true})).toBeVisible();
await page.getByLabel('Beweging op de website').selectOption('system');await page.emulateMedia({reducedMotion:'reduce'});await expect.poll(()=>page.locator('html').evaluate(e=>getComputedStyle(e).scrollBehavior)).toBe('auto');expect(errors).toEqual([]);await page.close();
});}
