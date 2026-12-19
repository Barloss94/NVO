import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('detail pages and application '+viewport.width,async({browser})=>{test.setTimeout(120000);
const page=await browser.newPage({viewport});
for(const route of ['projecten','werken-bij','nieuws']){
await page.goto('http://127.0.0.1:4321/'+route+'/');
const links=await page.locator('main a[href*="/'+route+'/"]').evaluateAll((as)=>[...new Set(as.map(a=>a.href).filter(h=>new URL(h).pathname.split('/').filter(Boolean).length===2))]);
expect(links.length).toBe(route==='projecten'?12:6);
for(const link of links){await page.goto(link);await expect(page.getByRole('heading',{level:1})).toBeVisible();await expect(page.getByRole('navigation',{name:'Broodkruimel'})).toBeVisible();await page.screenshot({path:'test-results/'+route+'-'+new URL(link).pathname.split('/').filter(Boolean).pop()+'-'+viewport.width+'.png',fullPage:true});}
}
await page.goto('http://127.0.0.1:4321/werken-bij/beroepsverkeersregelaar/');
await page.getByRole('link',{name:'Bekijk demonstratieformulier'}).click();
const wizard=page.locator('#application-wizard');
await expect(wizard.getByLabel('Functie',{exact:true})).toHaveValue('Beroepsverkeersregelaar');
await wizard.getByRole('button',{name:'Volgende'}).click();
await wizard.getByRole('button',{name:'Volgende'}).click();
await expect(wizard.getByLabel('Naam',{exact:true})).toBeVisible();
await wizard.getByLabel('Naam',{exact:true}).fill('Test Persoon');
await wizard.getByLabel('E-mailadres').fill('test@example.invalid');
await wizard.getByRole('button',{name:'Volgende'}).click();
await wizard.getByLabel('Motivatie',{exact:true}).fill('Fictieve motivatie');
await wizard.getByLabel('Beschikbaarheid').fill('Maandag');
await wizard.getByRole('button',{name:'Vorige'}).click();
await expect(wizard.getByLabel('Naam',{exact:true})).toHaveValue('Test Persoon');
await wizard.getByRole('button',{name:'Volgende'}).click();
await wizard.getByRole('button',{name:'Volgende'}).click();
await expect(wizard.locator('#application-review')).toContainText('Fictieve motivatie');await page.screenshot({path:'test-results/application-review-'+viewport.width+'.png',fullPage:true});
await wizard.getByRole('checkbox').check();
await wizard.getByRole('button',{name:'Test sollicitatie'}).click();
await expect(wizard.getByRole('status')).toContainText('geen gegevens verzonden');
await expect(wizard.getByLabel('Functie',{exact:true})).toHaveValue('');
await page.screenshot({path:'test-results/application-'+viewport.width+'.png',fullPage:true});
await page.close();
});}
