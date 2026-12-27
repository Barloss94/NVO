import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {env,identities,dashboardFixture} from '../portal/tests/fixtures/dashboard.mjs';
for(const width of [390,1440])test('B02c: photo privacy and session revocation '+width,async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:900});
 const f=dashboardFixture(),handler=makeHandler({...env,NVO_PORTAL_PROFILE_TEST:'true',NVO_PORTAL_PROFILE_DETAILS_TEST:'true',NVO_PORTAL_PROFILE_SECURITY_TEST:'true'},f.fetcher);
 let authorized=false,logins=0;
 const token='a'.repeat(64),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
 await page.route('**/functions/v1/nvo-cms-test/**',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const op=route.request().url().split('/').at(-1);
  if(op==='login'){authorized=true;logins++;return route.fulfill({json:{role:'demo-admin',testToken:token},headers});}
  return route.fulfill({status:authorized?200:401,json:{role:'demo-admin',expiresAt:new Date(Date.now()+3600000).toISOString()},headers});
 });
 await page.route('**/functions/v1/nvo-portal-demo/**',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const req=route.request(),body=req.postData(),r=await handler(new Request(req.url(),{method:req.method(),headers:{...req.headers(),origin:'https://barloss94.github.io'},...(body?{body}:{})}));return route.fulfill({status:r.status,headers:{...headers,'content-type':'application/json'},body:await r.text()});
 });
 await page.goto('http://127.0.0.1:4321/NVO/medewerkersportaal/');
 await page.getByLabel('Wachtwoord').fill('browser-fixture');await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 const profile=page.getByRole('button',{name:'Mijn profiel',exact:true});
 const switchTo=async id=>{await page.getByLabel('Testaccount').selectOption(id);await expect(page.getByText('Je bekijkt de planning als '+identities.find(i=>i.id===id).label+'.',{exact:true})).toBeVisible();await expect(profile).toBeVisible();await profile.click();};
 await switchTo('employee-1');

 const tab=name=>page.getByRole('navigation',{name:'Profielonderdelen'}).getByRole('button',{name,exact:true}).click();
 const photo=page.getByRole('img',{name:'Mijn profielfoto'}),security=page.getByRole('region',{name:'Accountbeveiliging'});
 const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=20;canvas.height=20;const ctx=canvas.getContext('2d');ctx.fillStyle='#008080';ctx.fillRect(0,0,20,20);return canvas.toDataURL('image/png').split(',')[1];});
 await page.getByLabel('Fictieve profielfoto kiezen').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await expect(photo).toBeVisible();
 await tab('Accountbeveiliging');await expect(photo).toHaveCount(0);
 await expect(security.getByText('Huidige testsessie',{exact:true})).toBeVisible();
 await switchTo('employee-2');await expect(photo).toHaveCount(0);
 await switchTo('admin');await expect(photo).toHaveCount(0);
 await switchTo('employee-1');await expect(photo).toBeVisible();
 await tab('Accountbeveiliging');
 await expect(security.getByText('Andere testsessie',{exact:true})).toBeVisible();
 page.once('dialog',d=>d.accept());await security.getByRole('button',{name:'Testsessie intrekken',exact:true}).click();
 await expect(security.getByText('Andere testsessie ingetrokken.',{exact:true})).toBeVisible();
 await expect(security.getByText('Andere testsessie',{exact:true})).toHaveCount(0);
 await tab('Persoonsgegevens');
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Profielfoto verwijderen',exact:true}).click();
 await expect(photo).toHaveCount(0);
 expect(logins).toBe(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
