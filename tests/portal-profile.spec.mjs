import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {env,identities,dashboardFixture} from '../portal/tests/fixtures/dashboard.mjs';
for(const width of [390,1440])test('B02: emergency permissions, immediate reveal, checkout and final accountability '+width,async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:900});
 const f=dashboardFixture(),handler=makeHandler({...env,NVO_PORTAL_PROFILE_TEST:'true'},f.fetcher),clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const a=clock.format(new Date(Date.now()-3600000)).split(' '),b=clock.format(new Date(Date.now()+3600000)).split(' ');
 Object.assign(f.planning.shifts[0],{date:a[0],start:a[1],end:b[1],overnight:a[0]!==b[0],coordinator:'m7'});
 f.planning.attendance.push({shift:'s1',person:'m7',checkIn:new Date(Date.now()-60000).toISOString(),checkOut:null,recordedStart:null,recordedEnd:null});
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
 const profile=page.getByRole('button',{name:'Mijn profiel',exact:true}),target=page.getByRole('button',{name:'Noodcontact tonen · Oefenmedewerker 01',exact:true});
 const switchTo=async id=>{await page.getByLabel('Testaccount').selectOption(id);await expect(page.getByText('Je bekijkt de planning als '+identities.find(i=>i.id===id).label+'.',{exact:true})).toBeVisible();await expect(profile).toBeVisible();};
 await switchTo('employee-1');await profile.click();
 await page.getByLabel('Naam noodcontact').fill('Oefencontact');await page.getByLabel('Telefoonnummer noodcontact').fill('0600000000');await page.getByRole('button',{name:'Noodcontact opslaan'}).click();await expect(page.getByText('Noodcontactinstellingen opgeslagen.')).toBeVisible();
 await switchTo('planner');await profile.click();await expect(target).toHaveCount(0);
 await switchTo('admin');await profile.click();await expect(target).toBeVisible();await expect(page.getByText('0600000000',{exact:true})).toHaveCount(0);
 await switchTo('coordinator-1');await page.getByRole('button',{name:'Diensten en planning',exact:true}).click();await expect(target).toHaveCount(0);
 await switchTo('employee-1');await profile.click();await page.getByLabel('Mijn toegewezen coördinator tijdens mijn dienst').check();await page.getByRole('button',{name:'Noodcontact opslaan'}).click();await expect(page.getByText('Noodcontactinstellingen opgeslagen.')).toBeVisible();
 await switchTo('coordinator-1');await page.getByRole('button',{name:'Diensten en planning',exact:true}).click();await expect(target).toBeVisible();
 page.once('dialog',dialog=>dialog.accept());await target.click();await expect(page.getByRole('link',{name:'Bellen',exact:true})).toHaveAttribute('href','tel:0600000000');
 await page.getByRole('button',{name:'Gegevens verbergen'}).click();await expect(page.getByRole('link',{name:'Bellen',exact:true})).toHaveCount(0);
 const close=page.getByRole('button',{name:'Dienstadministratie definitief afsluiten'});await expect(close).toBeDisabled();
 await page.getByRole('button',{name:'Uitchecken',exact:true}).click();await expect(page.getByText('Je bent uitgecheckt.',{exact:true})).toBeVisible();await expect(close).toBeEnabled();await expect(target).toHaveCount(0);
 await page.getByLabel('Reden van raadpleging').fill('Fictieve noodsituatie');await page.getByLabel('Contact opgenomen?').selectOption('no');await page.getByLabel('Ondernomen actie').fill('Oefenhulp ingeschakeld');await close.click();await expect(page.getByText('Dienstadministratie afgesloten.',{exact:true})).toBeVisible();
 await switchTo('admin');await profile.click();await expect(page.getByText(/Fictieve noodsituatie/)).toBeVisible();await expect(page.getByText('0600000000',{exact:true})).toHaveCount(0);
 expect(logins).toBe(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
