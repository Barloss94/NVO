import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {env,identities,dashboardFixture} from '../portal/tests/fixtures/dashboard.mjs';
for(const width of [390,1440])test('organization: document publication, scoped acknowledgement, task and expense '+width,async({page})=>{
 test.setTimeout(120000);page.setDefaultTimeout(10000);await page.setViewportSize({width,height:900});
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

 await hub.getByRole('button',{name:'Materialen en kleding',exact:true}).click();
 await hub.getByRole('button',{name:'Artikel toevoegen',exact:true}).click();await hub.getByLabel('Artikelnaam').fill('Verkeersjas');await hub.getByRole('button',{name:'Opslaan',exact:true}).click();
 await hub.getByRole('button',{name:/Verkeersjas.*Kleding/}).click();await hub.getByRole('button',{name:'Uitgeven',exact:true}).click();
 await hub.getByRole('combobox',{name:'Medewerker',exact:true}).selectOption('m1');await hub.getByRole('textbox',{name:'Maat',exact:true}).fill('M');await hub.getByLabel('Kenmerk / serienummer').fill('J-01');await hub.getByRole('spinbutton',{name:'Aantal',exact:true}).fill('2');await hub.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(hub).toContainText('2 stuks bij 1 medewerker');
 await hub.getByRole('button',{name:'Uitgeven',exact:true}).click();await hub.getByRole('combobox',{name:'Medewerker',exact:true}).selectOption('m2');await hub.getByRole('textbox',{name:'Maat',exact:true}).fill('XL');await hub.getByRole('button',{name:'Opslaan',exact:true}).click();await expect(hub).toContainText('3 stuks bij 2 medewerkers');
 await hub.getByRole('button',{name:'Terug naar catalogus',exact:true}).click();await hub.getByRole('button',{name:'Per medewerker',exact:true}).click();
 await hub.getByRole('button',{name:/Oefenmedewerker 01.*2 stuks uitgegeven/}).click();await expect(hub).toContainText('J-01');await expect(hub).not.toContainText('XL');
 await switchTo('employee-1');await hub.getByRole('button',{name:'Materialen en kleding',exact:true}).click();await expect(hub).toContainText('Verkeersjas');await expect(hub).not.toContainText('XL');await expect(hub.getByRole('button',{name:'Catalogus',exact:true})).toHaveCount(0);await hub.getByRole('button',{name:/Verkeersjas/}).click();await hub.getByRole('button',{name:'Ontvangst bevestigen',exact:true}).click();await expect(hub).toContainText('Ontvangen');
 await hub.getByRole('button',{name:'Retour aanvragen',exact:true}).click();await expect(hub).toContainText('Retour aangevraagd');
 await switchTo('admin');await hub.getByRole('button',{name:'Materialen en kleding',exact:true}).click();await hub.getByRole('button',{name:/Oefenmedewerker 01.*2 stuks uitgegeven/}).click();await hub.getByRole('button',{name:/Verkeersjas/}).click();page.once('dialog',d=>d.accept());await hub.getByRole('button',{name:'Retour registreren',exact:true}).click();await expect(hub).toContainText('Retour ontvangen');
 expect(logins).toBe(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
