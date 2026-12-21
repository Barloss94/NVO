import {test,expect} from '@playwright/test';

test.use({launchOptions:{args:['--enable-unsafe-swiftshader']}});
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
 test('CMS private project location '+viewport.width,async({browser})=>{
  test.setTimeout(90000);
  const page=await browser.newPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let saved=null,version=1;
  try{
   // Use a completely local fixture; no real authentication, email, data changes or production access.
   await page.route('https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms-test/**',async route=>{
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(route.request().url().endsWith('/login'))return route.fulfill({json:{ok:true,role:'demo-admin',testToken:'browser-fixture',version,drafts:[{id:'project:fixture',kind:'project',payload:{title:'Kaartproef',sector:'Bouw & Infra',region:'Noord-Holland',summary:'Test',situation:'Test',deployment:'Test',result:'Test',precision:'Alleen regio'},status:'Concept',demo:true}],media:[]},headers});
    if(route.request().url().endsWith('/save')){saved=route.request().postDataJSON();return route.fulfill({json:{version:++version,drafts:saved.drafts},headers});}
    return route.fulfill({status:404,headers});
   });
   await page.goto('http://127.0.0.1:4321/NVO/beheer/');
   await page.getByLabel('Wachtwoord').fill('browser-fixture');
   await page.getByRole('button',{name:'Inloggen',exact:true}).click();
   await page.getByRole('button',{name:'Projecten',exact:true}).click();
   await page.getByRole('button',{name:/Kaartproef/}).click();
   await page.getByLabel('Hoe wilt u de locatie tonen?').selectOption('Indicatief');
   await page.getByRole('button',{name:'Locatie op kaart kiezen'}).click();
   const map=page.getByRole('region',{name:'Kies projectlocatie'});
   await map.scrollIntoViewIfNeeded();
   await expect(map).toHaveAttribute('data-map-ready','true',{timeout:30000});
   await page.getByRole('button',{name:'Kies het midden van de kaart'}).click();
   await expect(page.getByText('Locatie gekozen.',{exact:false})).toBeVisible();
   await page.getByRole('button',{name:'Concept opslaan'}).click();
   await expect(page.getByText('Oefenconcept opgeslagen in Supabase.')).toBeVisible();
   expect(saved.drafts[0].payload.latitude).toMatch(/^\d{2}\.\d{2}$/);
   expect(saved.drafts[0].payload.precision).toBe('Indicatief');
   await page.getByLabel('Hoe wilt u de locatie tonen?').selectOption('Niet tonen');
   await page.getByRole('button',{name:'Concept opslaan'}).click();
   await expect.poll(()=>saved?.drafts[0].payload.precision).toBe('Niet tonen');
   expect(saved.drafts[0].payload.latitude).toBe('');
   expect(saved.drafts[0].payload.longitude).toBe('');
   expect(errors).toEqual([]);
  }finally{await page.close();}
 });
}
