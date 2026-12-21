import {test,expect} from '@playwright/test';
const site='http://127.0.0.1:4321/NVO/';
const token='a'.repeat(64);
for(const mobile of [false,true])test('CMS menu login, navigation, logout and reload: '+(mobile?'mobile':'desktop'),async({page})=>{
 await page.setViewportSize(mobile?{width:390,height:844}:{width:1440,height:900});
 let authorized=false,logins=0,resumes=0,logouts=0;
 const privateData={ok:true,role:'demo-admin',version:1,drafts:[],media:[]};
 await page.route('**/functions/v1/nvo-cms-test/**',async route=>{
  const req=route.request(),op=req.url().split('/').at(-1),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(op==='login'){authorized=true;logins++;return route.fulfill({json:{...privateData,testToken:token},headers});}
  if(!authorized||req.headers()['x-nvo-test-session']!==token)return route.fulfill({status:401,json:{error:'Log opnieuw in.'},headers});
  if(op==='session-status')return route.fulfill({json:{ok:true,role:'demo-admin',expiresAt:new Date(Date.now()+3600000).toISOString()},headers});
  if(op==='resume'){resumes++;return route.fulfill({json:privateData,headers});}
  if(op==='logout'){authorized=false;logouts++;return route.fulfill({json:{ok:true},headers});}
  return route.fulfill({json:{releases:[],current:null},headers});
 });
 await page.route('**/functions/v1/nvo-portal-demo/**',async route=>{
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(!authorized||route.request().headers()['x-nvo-test-session']!==token)return route.fulfill({status:401,json:{error:'Log opnieuw in.'},headers});
  return route.fulfill({json:{items:[],scanner:false},headers});
 });
 const nav=page.getByRole('navigation',{name:mobile?'Mobiele navigatie':'Hoofdnavigatie'});
 const open=async()=>{if(mobile&&!(await nav.isVisible()))await page.getByRole('button',{name:'Menu',exact:true}).click();};
 await page.goto(site);await open();
 await expect(nav.getByRole('link',{name:'Inloggen',exact:true})).toBeVisible();
 await expect(nav.getByRole('link',{name:'Inloggen',exact:true})).toHaveCSS('border-top-style','solid');
 await expect(nav.getByRole('link',{name:'Websitebeheer',exact:true})).toHaveCount(0);
 await nav.getByRole('link',{name:'Inloggen',exact:true}).click();
 await page.getByLabel('Wachtwoord').fill('browser-fixture');
 await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Websitebeheer',exact:true})).toBeVisible();
 await open();await expect(nav.getByRole('link',{name:'Websitebeheer',exact:true})).toBeVisible();
 await nav.getByRole('link',{name:'Home',exact:true}).click();
 await expect(page).toHaveURL(site);await open();
 await expect(nav.getByRole('link',{name:'Websitebeheer',exact:true})).toBeVisible();
 await nav.getByRole('link',{name:'Websitebeheer',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Websitebeheer',exact:true})).toBeVisible();
 expect(logins).toBe(1);expect(resumes).toBeGreaterThan(0);
 await open();await nav.getByRole('link',{name:'Medewerkersportaal',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Oefeninzet'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Post 04 – Calamiteitenroute',exact:false})).toBeVisible();
 await page.getByLabel('Inzet',{exact:true}).selectOption('vast-01');
 await expect(page.getByRole('button',{name:'Post 04 – Calamiteitenroute',exact:false})).toHaveCount(0);
 await page.getByRole('link',{name:'Websitebeheer',exact:true}).last().click();
 await expect(page.getByRole('heading',{name:'Websitebeheer',exact:true})).toBeVisible();
 expect(logins).toBe(1);
 await open();await nav.getByRole('button',{name:'Uitloggen',exact:true}).click();
 await expect(page.getByLabel('Wachtwoord')).toBeVisible();await expect.poll(()=>logouts).toBe(1);
 if(mobile&&await nav.isVisible())await page.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.getByLabel('Wachtwoord').fill('browser-fixture');await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Websitebeheer',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>[...Object.values(localStorage),document.cookie].some(s=>s.includes('a'.repeat(64))))).toBe(false);
 await page.reload();await expect(page.getByRole('heading',{name:'Websitebeheer',exact:true})).toBeVisible();
 expect(logins).toBe(2);
 await open();await expect(nav.getByRole('link',{name:'Websitebeheer',exact:true})).toBeVisible();
 await nav.getByRole('button',{name:'Uitloggen',exact:true}).click();
 await page.reload();await expect(page.getByLabel('Wachtwoord')).toBeVisible();
 expect(await page.evaluate(()=>sessionStorage.getItem('nvo.cms.v2.demo'))).toBeNull();
 await page.getByLabel('Wachtwoord').fill('browser-fixture');await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Websitebeheer',exact:true})).toBeVisible();
 await page.evaluate(()=>{const key='nvo.cms.v2.demo',s=JSON.parse(sessionStorage.getItem(key));s.started=Date.now()-16*60_000;s.last=s.started;sessionStorage.setItem(key,JSON.stringify(s));});
 await page.reload();await expect(page.getByLabel('Wachtwoord')).toBeVisible();
 expect(await page.evaluate(()=>sessionStorage.getItem('nvo.cms.v2.demo'))).toBeNull();
});
