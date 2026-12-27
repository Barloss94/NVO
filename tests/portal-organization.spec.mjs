import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {env,identities,dashboardFixture} from '../portal/tests/fixtures/dashboard.mjs';
for(const width of [390,1440])test('organization: document publication, scoped acknowledgement, task and expense '+width,async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:900});
 const f=dashboardFixture(),handler=makeHandler({...env,NVO_PORTAL_PROFILE_TEST:'true',NVO_PORTAL_PROFILE_DETAILS_TEST:'true',NVO_PORTAL_PROFILE_SECURITY_TEST:'true',NVO_PORTAL_ORGANIZATION_TEST:'true'},f.fetcher);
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
 const hub=page.getByRole('region',{name:'Organisatie en personeelszaken'});
 const switchTo=async id=>{await page.getByLabel('Testaccount').selectOption(id);await expect(page.getByText('Je bekijkt de planning als '+identities.find(i=>i.id===id).label+'.',{exact:true})).toBeVisible();await page.getByRole('button',{name:['admin','planner'].includes(id)?'Organisatie':'Mijn documenten en zaken',exact:true}).click();await expect(hub).toBeVisible();};
 await switchTo('admin');
 await hub.getByRole('button',{name:'Nieuw toevoegen'}).click();await hub.getByLabel('Titel').fill('Niet opslaan');await hub.getByRole('button',{name:'Annuleren',exact:true}).click();await expect(hub).not.toContainText('Niet opslaan');
 await hub.getByRole('button',{name:'Nieuw toevoegen'}).click();await hub.getByLabel('Categorie',{exact:true}).selectOption('contract');
 await hub.getByLabel('Ontvanger').selectOption('m1');await hub.getByLabel('Titel').fill('Fictief contract');await hub.getByLabel('Documenttekst').fill('Proeftekst');await hub.getByLabel('Bevestiging',{exact:true}).selectOption('read');await hub.getByRole('button',{name:'Opslaan',exact:true}).click();
 await hub.getByRole('button',{name:/Fictief contract/}).click();
 await hub.getByRole('button',{name:'Publiceren',exact:true}).click();await expect(hub).toContainText('Gepubliceerd');
 await hub.getByRole('button',{name:'Taken',exact:true}).click();await hub.getByRole('button',{name:'Nieuw toevoegen'}).click();await hub.getByLabel('Medewerker',{exact:true}).selectOption('m1');await hub.getByLabel('Naam / omschrijving').fill('Testtaak');await hub.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(hub).toContainText('Testtaak');
 await switchTo('employee-2');await expect(hub).not.toContainText('Fictief contract');
 await switchTo('employee-1');await expect(hub).toContainText('Fictief contract');await hub.getByRole('button',{name:/Fictief contract/}).click();page.once('dialog',d=>d.accept());await hub.getByRole('button',{name:'Gelezen bevestigen'}).click();await expect(hub).toContainText('Bevestigingen (1)');
 await hub.getByRole('button',{name:'Taken',exact:true}).click();await expect(hub).toContainText('Testtaak');await hub.getByRole('button',{name:/Testtaak/}).click();await hub.getByRole('button',{name:'Afronden',exact:true}).click();await expect(hub).toContainText('Afgerond');
 await hub.getByRole('button',{name:'Declaraties',exact:true}).click();await hub.getByRole('button',{name:'Nieuw toevoegen'}).click();await hub.getByLabel('Bedrag in euro').fill('12.50');await hub.getByLabel('Zakelijke toelichting').fill('Fictieve declaratie');await hub.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(hub).toContainText('Ter beoordeling');
 await switchTo('planner');await expect(hub.getByRole('button',{name:'Declaraties'})).toHaveCount(0);await expect(hub).not.toContainText('Fictief contract');
 await switchTo('admin');await hub.getByRole('button',{name:'Declaraties',exact:true}).click();await hub.locator('button.portal-record-row').filter({hasText:'Ter beoordeling'}).click();await hub.getByRole('button',{name:'Goedkeuren',exact:true}).click();await hub.getByRole('button',{name:'Besluit opslaan',exact:true}).click();await expect(hub).toContainText('Goedgekeurd');
 expect(logins).toBe(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
