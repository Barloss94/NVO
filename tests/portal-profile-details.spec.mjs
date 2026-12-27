import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {env,identities,dashboardFixture} from '../portal/tests/fixtures/dashboard.mjs';
for(const width of [390,1440])test('B02b: private profile, exercise email and management review '+width,async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:900});
 const f=dashboardFixture(),handler=makeHandler({...env,NVO_PORTAL_PROFILE_TEST:'true',NVO_PORTAL_PROFILE_DETAILS_TEST:'true'},f.fetcher);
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
 const tab=name=>page.getByRole('navigation',{name:'Profielonderdelen'}).getByRole('button',{name,exact:true}).click();
 await switchTo('employee-1');
 await tab('Contactgegevens');await expect(page.getByRole('region',{name:'Persoonsgegevens'})).toHaveCount(0);
 await page.getByLabel('Roepnaam').fill('Oefenroepnaam');await page.getByLabel('Privételefoonnummer').fill('0600000001');await page.getByRole('button',{name:'Persoonlijke gegevens opslaan'}).click();await expect(page.getByText('Persoonlijke gegevens opgeslagen.',{exact:true})).toBeVisible();
 await page.getByLabel('Nieuw privé-e-mailadres').fill('oefen@example.invalid');await page.getByRole('button',{name:'Oefenverificatie starten'}).click();
 const code=page.getByText('Oefencode (alleen test):').locator('strong');await expect(code).toHaveText(/^\d{6}$/);await page.getByLabel('Oefencode',{exact:true}).fill(await code.textContent());await page.getByRole('button',{name:'Oefencode bevestigen'}).click();await expect(page.getByText('Fictief privé-e-mailadres opgeslagen.',{exact:true})).toBeVisible();
 await tab('Wijzigingsverzoeken');
 await page.getByLabel('Nieuwe officiële voornaam').fill('Nieuwe oefennaam');await page.getByRole('button',{name:'Wijzigingsverzoek indienen'}).click();await expect(page.getByText('Wijzigingsverzoek ingediend.',{exact:true})).toBeVisible();
 await tab('Persoonsgegevens');
 const own=page.getByRole('region',{name:'Persoonsgegevens'});await expect(own).toContainText('Oefenmedewerker 01');await expect(own).not.toContainText('Nieuwe oefennaam');
 await switchTo('employee-2');await tab('Contactgegevens');await expect(page.getByLabel('Roepnaam')).toHaveValue('');await tab('Wijzigingsverzoeken');await expect(page.getByRole('region',{name:'Profielwijzigingen'})).toContainText('Geen wijzigingsverzoeken.');
 await switchTo('planner');await expect(page.getByRole('region',{name:'Profielwijzigingen'})).toHaveCount(0);await expect(page.getByLabel('Privételefoonnummer')).toHaveCount(0);
 await switchTo('admin');await tab('Wijzigingsverzoeken');const review=page.getByRole('region',{name:'Profielwijzigingen'});await expect(review).toContainText('Nieuwe oefennaam');await expect(page.getByText('oefen@example.invalid',{exact:true})).toHaveCount(0);
 await review.getByRole('button',{name:'Goedkeuren',exact:true}).click();await expect(review).toContainText('Goedgekeurd');
 await switchTo('employee-1');await expect(own).toContainText('Nieuwe oefennaam 01');await tab('Contactgegevens');await expect(page.getByLabel('Privételefoonnummer')).toHaveValue('0600000001');await tab('Wijzigingsverzoeken');await expect(page.getByRole('region',{name:'Profielwijzigingen'})).toContainText('Goedgekeurd');
 await tab('Instellingen');await page.getByRole('button',{name:'Dashboardinstellingen openen'}).click();await expect(page.getByRole('region',{name:'Persoonlijk dashboard'})).toBeVisible();
 expect(logins).toBe(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
