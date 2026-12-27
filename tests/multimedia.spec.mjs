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
await expect(page.getByLabel('Beweging op de website')).toHaveCount(0);await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.nvo-button').first()).toHaveCSS('transition-duration','0s');
await page.getByRole('navigation',{name:'Footernavigatie'}).getByRole('link',{name:'Projecten'}).click();await expect(page).toHaveURL(/projecten\/$/);await expect.poll(()=>page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);await expect(page.locator('.nvo-button').first()).toHaveCSS('transition-duration','0s');
const map=page.getByRole('region',{name:'Interactieve werkgebiedkaart'});await map.scrollIntoViewIfNeeded();await expect(map).toHaveAttribute('data-map-ready','true',{timeout:30000});
await page.getByRole('combobox',{name:'Sector',exact:true}).selectOption('bouw-infra');await expect(page.getByRole('status')).toContainText('6 projecten');
if(viewport.width===390){await page.locator('#menu-toggle').click();await expect(page.locator('#mobile-menu')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#mobile-menu')).not.toBeVisible();}
await page.getByRole('navigation',{name:'Footernavigatie'}).getByRole('link',{name:'Werken bij'}).click();await page.locator('main a[href*="/werken-bij/beroepsverkeersregelaar/"]').first().click();await page.getByRole('link',{name:'Bekijk demonstratieformulier'}).click();await expect(page).toHaveURL(/\/werken-bij\/beroepsverkeersregelaar\/#sollicitatie$/);await expect(page.locator('#application-wizard').getByLabel('Functie',{exact:true})).toHaveValue('Beroepsverkeersregelaar');await page.locator('#application-wizard').getByRole('button',{name:'Volgende'}).click();await expect(page.locator('#application-wizard').getByLabel('Naam',{exact:true})).toBeVisible();
await expect(page.getByLabel('Beweging op de website')).toHaveCount(0);await expect.poll(()=>page.locator('html').evaluate(e=>getComputedStyle(e).scrollBehavior)).toBe('auto');expect(errors).toEqual([]);await page.close();
});}

// A scroll reveal must never move headings, even indirectly through photo cards.
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
 test('headings remain stable on scroll '+viewport.width,async({browser})=>{
  const page=await browser.newPage({viewport,hasTouch:viewport.width===390,reducedMotion:'no-preference'});
  try{
   await page.addInitScript(()=>{
    // A previous website-specific preference must no longer override the device.
    try{localStorage.setItem('nvo-motion','reduce');}catch{}
    const seen={headings:0,cards:0,moved:[]};
    window.__headingMotionCheck=seen;
    const observe=IntersectionObserver.prototype.observe;
    IntersectionObserver.prototype.observe=function(target){
     if(target.matches('main h1,main h2,main h3'))seen.headings++;
     if(target.matches('main .nvo-photo-sector'))seen.cards++;
     return observe.call(this,target);
    };
    new MutationObserver(records=>{
     for(const {target} of records){
      if(!(target instanceof HTMLElement)||!target.matches('main h1,main h2,main h3,main .nvo-photo-sector'))continue;
      if(target.style.transform&&target.style.transform!=='none')seen.moved.push(target.tagName+': '+target.style.transform);
     }
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['style']});
   });
   await page.goto(origin+'/over-nvo/');
   await page.evaluate(()=>document.fonts.ready);
   const heading=page.locator('main .nvo-section:not(:first-child) h2').first();
   await expect(heading).toBeVisible();
   await heading.scrollIntoViewIfNeeded();
   await page.waitForTimeout(850);
   expect(await page.evaluate(()=>window.__headingMotionCheck)).toMatchObject({headings:0,moved:[]});
   await expect(heading).toHaveCSS('transform','none');
   await page.goto(origin+'/');
   const card=page.locator('main .nvo-photo-sector').first();
   await expect(card).toBeVisible();
   await card.scrollIntoViewIfNeeded();
   await expect.poll(()=>page.evaluate(()=>window.__headingMotionCheck.cards)).toBeGreaterThan(0);
   await page.waitForTimeout(850);
   expect(await page.evaluate(()=>window.__headingMotionCheck)).toMatchObject({headings:0,moved:[]});
   await expect(card).toHaveCSS('transform','none');
   await expect(page.getByLabel('Beweging op de website')).toHaveCount(0);
   await page.emulateMedia({reducedMotion:'reduce'});
   await expect(card).toHaveCSS('transition-duration','0s');
   await expect(card).toHaveCSS('opacity','1');
   await page.goto(origin+'/');
   await expect(page.getByLabel('Beweging op de website')).toHaveCount(0);
   await card.scrollIntoViewIfNeeded();
   await page.waitForTimeout(600);
   expect(await page.evaluate(()=>window.__headingMotionCheck)).toMatchObject({headings:0,cards:0,moved:[]});
   await expect(card).toHaveCSS('opacity','1');
   await expect(card).toHaveCSS('transform','none');
  }finally{await page.close();}
 });
}
