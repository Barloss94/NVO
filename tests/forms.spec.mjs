import {test,expect} from '@playwright/test';
const origin='http://127.0.0.1:4321';
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
test('contact and project demo forms '+viewport.width,async({browser})=>{
const page=await browser.newPage({viewport});const writes=[],errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method())||r.url().includes('test%40example.invalid'))writes.push(r.url())});
await page.goto(origin+'/contact/?type=project');await expect(page.locator('#project')).toBeVisible();
for(const type of ['algemeen','project']){
const form=page.locator('#'+type+' form');const submit=form.getByRole('button',{name:'Test formulier'});
await expect(submit).toBeEnabled();await submit.click();await expect(form.getByLabel('Naam',{exact:true})).toBeFocused();
await form.getByLabel('Naam',{exact:true}).fill('Test Persoon');await form.getByLabel('E-mailadres').fill('test@example.invalid');await form.getByLabel('Telefoonnummer (optioneel)').fill('0612345678');
if(type==='project'){await form.getByLabel('Organisatie').fill('Test BV');await form.getByLabel('Sector').selectOption({label:'Bouw & infra'});await form.getByLabel('Projectlocatie').fill('Haarlem');await form.getByLabel('Gewenste startdatum (optioneel)').fill('2027-01-15');await form.getByLabel('Projectomschrijving').fill('Fictieve aanvraag');}else{await form.getByLabel('Onderwerp').selectOption({label:'Diensten'});await form.getByLabel('Bericht',{exact:true}).fill('Fictieve vraag');}
await submit.click();await expect(form.getByRole('checkbox')).toBeFocused();await form.getByRole('checkbox').check();await page.screenshot({fullPage:true,path:'test-results/'+type+'-'+viewport.width+'.png'});await submit.click();await expect(form.getByRole('status')).toContainText('geen gegevens verzonden of opgeslagen');await expect(form.getByLabel('Naam',{exact:true})).toHaveValue('');
}
await page.locator('a[aria-label="NVO home"]').click();await expect(page).toHaveURL(origin+'/');await page.locator('a[href="/contact/?type=project"]').filter({visible:true}).first().click();await expect(page).toHaveURL(/type=project/);await expect(page.locator('#project button[type=submit]')).toBeEnabled();
expect(writes).toEqual([]);expect(errors).toEqual([]);expect(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}))).not.toMatch(/Test Persoon|test@example|Fictieve/);await page.close();
});
test('forms disabled without JavaScript '+viewport.width,async({browser})=>{const page=await browser.newPage({viewport,javaScriptEnabled:false});await page.goto(origin+'/contact/');await expect(page.locator('#algemeen button[type=submit]')).toBeDisabled();await expect(page.locator('#project button[type=submit]')).toBeDisabled();await expect(page.locator('#application-next')).toBeDisabled();await expect(page.locator('#application-submit')).toBeDisabled();await expect(page.locator('#application-role')).toBeDisabled();for(const id of ['algemeen','project']){await expect(page.locator('#'+id+' input[name=naam]')).toBeDisabled();}const posts=[];page.on('request',r=>{if(r.method()==='POST')posts.push(r.url())});await page.keyboard.press('Enter');expect(posts).toEqual([]);await page.close();});
}
