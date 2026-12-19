import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('contact and project demo forms '+viewport.width,async({browser})=>{
const page=await browser.newPage({viewport});const writes=[],errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||r.url().includes('test%40example.invalid'))writes.push(r.url())});
await page.goto(origin+'/contact/');
await expect(page.locator('main form')).toHaveCount(0);
const choices=page.getByRole('navigation',{name:'Contactmogelijkheden'});
await expect(choices.getByRole('link')).toHaveCount(3);
await page.screenshot({path:'test-results/contact-keuze-'+viewport.width+'.png',fullPage:true});
for(const type of ['algemeen','project']){
await page.getByRole('navigation',{name:'Contactmogelijkheden'}).getByRole('link',{name:type==='algemeen'?'Algemene vraag':'Project / offerte',exact:true}).click();
await expect(page).toHaveURL(origin+'/contact/'+type+'/');
await expect(page.locator('main form')).toHaveCount(1);
const form=page.locator('#'+type+' form');const submit=form.getByRole('button',{name:'Test formulier'});
await expect(submit).toBeEnabled();await submit.click();await expect(form.getByLabel('Naam',{exact:true})).toBeFocused();
await form.getByLabel('Naam',{exact:true}).fill('Test Persoon');await form.getByLabel('E-mailadres').fill('test@example.invalid');await form.getByLabel('Telefoonnummer (optioneel)').fill('0612345678');
if(type==='project'){await form.getByLabel('Organisatie').fill('Test BV');await form.getByLabel('Sector').selectOption({label:'Bouw & infra'});await form.getByLabel('Projectlocatie').fill('Haarlem');await form.getByLabel('Gewenste startdatum (optioneel)').fill('2027-01-15');await form.getByLabel('Projectomschrijving').fill('Fictieve aanvraag');}else{await form.getByLabel('Onderwerp').selectOption({label:'Diensten'});await form.getByLabel('Bericht',{exact:true}).fill('Fictieve vraag');}
await submit.click();await expect(form.getByRole('checkbox')).toBeFocused();await form.getByRole('checkbox').check();await page.screenshot({fullPage:true,path:'test-results/'+type+'-'+viewport.width+'.png'});await submit.click();await expect(form.getByRole('status')).toContainText('geen gegevens verzonden of opgeslagen');await expect(form.getByLabel('Naam',{exact:true})).toHaveValue('');
await page.getByRole('link',{name:'Alle contactmogelijkheden'}).click();await expect(page).toHaveURL(origin+'/contact/');
}
await page.getByRole('navigation',{name:'Contactmogelijkheden'}).getByRole('link',{name:'Sollicitatie',exact:true}).click();
await expect(page).toHaveURL(origin+'/contact/sollicitatie/');await expect(page.locator('main form')).toHaveCount(1);await expect(page.locator('#application-next')).toBeEnabled();
await page.locator('a[aria-label="NVO home"]').click();await expect(page).toHaveURL(origin+'/');await page.locator('a[href="/contact/project/"]').filter({visible:true}).first().click();await expect(page).toHaveURL(origin+'/contact/project/');await expect(page.locator('#project button[type=submit]')).toBeEnabled();
await page.goto(origin+'/contact/?type=project');await expect(page).toHaveURL(origin+'/contact/project/');
await page.goto(origin+'/contact/#algemeen');await expect(page).toHaveURL(origin+'/contact/algemeen/');
await page.goto(origin+'/contact/?type=sollicitatie&functie=Beroepsverkeersregelaar');await expect(page).toHaveURL(origin+'/contact/sollicitatie/?functie=Beroepsverkeersregelaar');await expect(page.locator('#application-role')).toHaveValue('Beroepsverkeersregelaar');
expect(writes).toEqual([]);expect(errors).toEqual([]);expect(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}))).not.toMatch(/Test Persoon|test@example|Fictieve/);await page.close();
});
test('forms disabled without JavaScript '+viewport.width,async({browser})=>{
const page=await browser.newPage({viewport,javaScriptEnabled:false});const posts=[];page.on('request',r=>{if(r.method()==='POST')posts.push(r.url())});
for(const [id,label] of [['algemeen','Algemene vraag'],['project','Project / offerte'],['sollicitatie','Sollicitatie']]){
 await page.goto(origin+'/contact/');await expect(page.locator('main form')).toHaveCount(0);
 await page.getByRole('navigation',{name:'Contactmogelijkheden'}).getByRole('link',{name:label,exact:true}).click();
 await expect(page).toHaveURL(origin+'/contact/'+id+'/');await expect(page.locator('main form')).toHaveCount(1);
 if(id==='sollicitatie'){await expect(page.locator('#application-next')).toBeDisabled();await expect(page.locator('#application-submit')).toBeDisabled();await expect(page.locator('#application-role')).toBeDisabled();}
 else{await expect(page.locator('#'+id+' button[type=submit]')).toBeDisabled();await expect(page.locator('#'+id+' input[name=naam]')).toBeDisabled();}
 await page.keyboard.press('Enter');
}
expect(posts).toEqual([]);await page.close();
});
}
