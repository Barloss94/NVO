import {test,expect} from '@playwright/test';

test('private website previews use actual layouts, safe text and private images',async({page})=>{
 test.setTimeout(90000);
 const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 const hostile='<img src="https://invalid.example/preview-leak" onerror="alert(1)"> & privé';
 const asset='11111111-1111-4111-8111-111111111111';
 const drafts=[
  {id:'page:home-001',kind:'page',status:'Concept',payload:{page:'Home',block:'home-001',title:'Kop · Mobiliteit met zekerheid.',body:'Nieuwe conceptkop'}},
  {id:'page:section-home-11111111-1111-4111-8111-111111111111',kind:'page',status:'Concept',payload:{page:'Home',block:'section-home-11111111-1111-4111-8111-111111111111',title:'Geschiedenis',body:'Test',order:'100'}},
  {id:'news:fixture',kind:'news',status:'Concept',payload:{title:'Privé nieuws',summary:'Nieuwsintro',category:'Bedrijfsnieuws',date:'2026-12-01',body:hostile,asset}},
  {id:'project:fixture',kind:'project',status:'Concept',payload:{title:'Projectconcept',summary:'Projectintro',sector:'Mobiliteit & Evenementen',region:'Haarlem',year:'2026',situation:'Situatieconcept',deployment:'Inzetconcept',result:'Resultaatconcept',services:'Dienst A\nDienst B',precision:'Niet tonen'}},
  {id:'legal:privacyverklaring',kind:'legal',status:'Concept',payload:{page:'Privacyverklaring',title:'Privédocument',body:'1. Conceptkop\n\n'+hostile}}
 ];
 let saves=0,mediaReads=0;const api='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms-test/';
 await page.route('**/*',async route=>{
  const url=route.request().url();
  if(url.startsWith(api)){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(url.endsWith('/login'))return route.fulfill({json:{ok:true,role:'demo-admin',testToken:'a'.repeat(64),version:1,drafts,media:[{id:asset,name:'Voorbeeldfoto',mime:'image/png',path:'Oefenfoto',bytes:100}]},headers});
   if(url.endsWith('/media')){mediaReads++;return route.fulfill({body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAD0lEQVQImWNgaGgAIQgFABoOBAF5E+7/AAAAAElFTkSuQmCC','base64'),contentType:'image/png',headers});}
   if(url.endsWith('/save'))saves++;
   return route.fulfill({status:400,headers});
  }
  if(!url.startsWith('http://127.0.0.1:4321/')&&/^https?:/.test(url)){external.push(url);return route.abort();}
  return route.continue();
 });
 await page.goto('http://127.0.0.1:4321/NVO/beheer/');
 await page.getByLabel('Wachtwoord').fill('browser-fixture');
 await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 await page.getByRole('button',{name:'Websiteteksten',exact:true}).click();
 await page.locator('#cms-page-order summary').filter({hasText:'Introductie'}).click();
 await page.getByRole('button',{name:/Kop · Mobiliteit met zekerheid/}).click();
 await page.locator('textarea').fill(hostile);
 await page.getByRole('button',{name:'Voorbeeld',exact:true}).click();
 const iframe=page.getByTitle('Privé websitevoorbeeld'),frame=page.frameLocator('iframe[title="Privé websitevoorbeeld"]');
 await expect(iframe).toHaveAttribute('sandbox','');
 await expect(frame.locator('h1')).toHaveText(hostile);
 await expect(frame.locator('script')).toHaveCount(0);
 await expect(frame.locator('a[href]')).toHaveCount(0);
 await expect(frame.locator('img[src*="invalid.example"]')).toHaveCount(0);
 await expect.poll(()=>frame.locator('h1').evaluate(e=>getComputedStyle(e).fontSize)).not.toBe('32px');
 await page.getByRole('button',{name:'Mobiel',exact:true}).click();
 await expect.poll(async()=>Math.round((await iframe.boundingBox()).width)).toBeLessThanOrEqual(390);
 await page.getByRole('button',{name:'Sluiten',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.locator('textarea').fill('Nieuwe conceptkop');
 await page.locator('#cms-page-order summary').filter({hasText:'Introductie'}).click();
 await expect(page.locator('#cms-page-order')).toHaveCount(1);
 const handle=page.getByRole('button',{name:'Geschiedenis slepen of verplaatsen met pijltoetsen',exact:true});
 await handle.scrollIntoViewIfNeeded();
 const first=page.locator('[data-order-key="diensten"]');
 const start=await handle.boundingBox(),destination=await first.boundingBox();
 await page.mouse.move(start.x+start.width/2,start.y+start.height/2);
 await page.mouse.down();
 await page.mouse.move(start.x+start.width/2,destination.y+3,{steps:16});
 await expect(page.locator('[data-order-key]').first()).toHaveAttribute('data-order-key','section-home-11111111-1111-4111-8111-111111111111');
 await page.mouse.up();
 // A real touch gesture at a mobile viewport must reorder the same list.
 await page.setViewportSize({width:390,height:844});
 const touch=await page.context().newCDPSession(page);
 await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await handle.scrollIntoViewIfNeeded();
 // Keep both adjacent rows clear of sticky header and mobile action bar.
 await handle.evaluate(el=>window.scrollBy({top:el.getBoundingClientRect().top-300,behavior:'instant'}));
 const touchStart=await handle.boundingBox(),touchTarget=await first.boundingBox();
 const tx=touchStart.x+touchStart.width/2,ty=touchStart.y+touchStart.height/2,downY=touchTarget.y+touchTarget.height-2;
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:tx,y:ty}]});
 for(let step=1;step<=8;step++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:tx,y:ty+(downY-ty)*step/8}]});
 await expect(page.locator('[data-order-key]').first()).toHaveAttribute('data-order-key','diensten');
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 await touch.detach();
 await page.setViewportSize({width:1280,height:720});
 await page.getByRole('button',{name:'Verplaatsen met knoppen',exact:true}).click();
 await page.getByRole('button',{name:'Geschiedenis omhoog',exact:true}).click();
 await page.getByRole('button',{name:'Geschiedenis omlaag',exact:true}).click();
 await page.getByRole('button',{name:'Geschiedenis omhoog',exact:true}).click();
 await page.getByRole('button',{name:'Voorbeeld',exact:true}).click();
 await expect(frame.locator('main > [data-cms-section]').first()).toHaveAttribute('data-cms-section','section-home-11111111-1111-4111-8111-111111111111');
 await page.getByRole('button',{name:'Sluiten',exact:true}).click();
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Geschiedenis',exact:true}).click();
 await expect(page.getByLabel('Titel')).toHaveValue('Geschiedenis');
 await page.getByRole('button',{name:'Nieuwe tekstsectie',exact:true}).click();
 await page.getByLabel('Titel').fill('Extra sectie');
 await page.locator('textarea').fill(hostile);
 await page.getByRole('button',{name:'Voorbeeld',exact:true}).click();
 await expect(frame.locator('main section[id^="section-"] h2').filter({hasText:'Extra sectie'})).toHaveText('Extra sectie');
 await expect(frame.locator('main section[id^="section-"] p').filter({hasText:hostile})).toHaveText(hostile);
 await expect(frame.locator('img[src*="invalid.example"]')).toHaveCount(0);
 await page.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.getByRole('button',{name:'Nieuws',exact:true}).click();
 await page.getByRole('button',{name:/Privé nieuws/}).click();
 await page.getByRole('button',{name:'Voorbeeld',exact:true}).click();
 await expect(frame.locator('h1')).toHaveText('Privé nieuws');
 await expect(frame.locator('main article')).toHaveText(hostile);
 await expect(frame.locator('main img[src^="data:image/png"]')).toHaveCount(1);
 await expect.poll(()=>frame.locator('main img[src^="data:image/png"]').evaluate(e=>e.naturalWidth)).toBeGreaterThan(0);
 await page.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.getByRole('button',{name:'Projecten',exact:true}).click();
 await page.getByRole('button',{name:/Projectconcept/}).click();
 await page.getByRole('button',{name:'Voorbeeld',exact:true}).click();
 await expect(frame.locator('h1')).toHaveText('Projectconcept');
 await expect(frame.locator('main article')).toContainText('Resultaatconcept');
 await expect(frame.locator('main aside')).toContainText('Niet vermeld');
 await expect(frame.locator('main aside')).not.toContainText('Haarlem');
 await page.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.getByRole('button',{name:'Juridische teksten',exact:true}).click();
 await page.getByRole('button',{name:/Privédocument/}).click();
 await page.getByRole('button',{name:'Voorbeeld',exact:true}).click();
 await expect(frame.locator('main article h2')).toHaveText('1. Conceptkop');
 await expect(frame.locator('main article p')).toHaveText(hostile);
 expect(saves).toBe(0);
 expect(mediaReads).toBeGreaterThan(0);
 expect(errors).toEqual([]);
 expect(external).toEqual([]);
});

test('CMS publication starts build, distinguishes queued from online, and retries current release',async({page})=>{
 const release='11111111-1111-4111-8111-111111111111',old='22222222-2222-4222-8222-222222222222';
 let current='',online=old,starts=0,retries=0;
 const drafts=[{id:'page:home-001',kind:'page',status:'Goedgekeurd',payload:{page:'Home',block:'home-001',title:'Kop',body:'Test'}}];
 const api='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms-test/';
 await page.route('**/*',async route=>{
  const url=route.request().url();
  if(url.startsWith(api)){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(url.endsWith('/login'))return route.fulfill({json:{ok:true,role:'demo-admin',testToken:'a'.repeat(64),version:1,drafts,media:[]},headers});
   if(url.endsWith('/demo-releases'))return route.fulfill({json:{current,releases:current?[{id:current,entry_count:1,created_at:'2026-12-21T12:00:00Z'}]:[]},headers});
   if(url.endsWith('/demo-publish')){starts++;current=release;return route.fulfill({json:{ok:true,id:release,dispatch:'started'},headers});}
   if(url.endsWith('/demo-retry')){retries++;return route.fulfill({json:{ok:true,id:release,dispatch:'started'},headers});}
   return route.fulfill({status:400,headers});
  }
  if(url.includes('/demo-release.json'))return route.fulfill({json:{id:online}});
  if(!url.startsWith('http://127.0.0.1:4321/')&&/^https?:/.test(url))return route.abort();
  return route.continue();
 });
 await page.goto('http://127.0.0.1:4321/NVO/beheer/');
 await page.getByLabel('Wachtwoord').fill('browser-fixture');
 await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Proefversie publiceren'}).click();
 await expect(page.getByText('Vrijgegeven, wacht op GitHub',{exact:false})).toBeVisible();
 expect(starts).toBe(1);
 await page.getByRole('button',{name:'Websitepublicatie opnieuw starten'}).click();
 await expect.poll(()=>retries).toBe(1);
 await expect(page.getByRole('button',{name:'Websitepublicatie opnieuw starten'})).toBeEnabled();
 online=release;
 await expect(page.getByText('De nieuwste proefversie staat online.',{exact:true})).toBeVisible({timeout:20000});
 await expect(page.getByText('1 onderdelen · Online',{exact:false})).toBeVisible();
});
