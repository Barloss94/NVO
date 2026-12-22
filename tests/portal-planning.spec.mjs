import {test,expect} from '@playwright/test';
import {initialPlanning,applyPlanning} from '../src/lib/portal/planning.mjs';
for(const width of [390,1440])test('Planning roles, post assignment and navigation '+width,async({page})=>{
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false;
 const token='a'.repeat(64),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
 await page.route('**/functions/v1/nvo-cms-test/**',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const op=route.request().url().split('/').at(-1);
  if(op==='login'){authorized=true;return route.fulfill({json:{role:'demo-admin',testToken:token},headers});}
  return route.fulfill({status:authorized?200:401,json:{role:'demo-admin',expiresAt:new Date(Date.now()+3600000).toISOString()},headers});
 });
 await page.route('**/functions/v1/nvo-portal-demo/**',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(!authorized||route.request().headers()['x-nvo-test-session']!==token)return route.fulfill({status:401,headers,json:{error:'Log opnieuw in.'}});
  const op=route.request().url().split('/').at(-1);
  if(op==='list')return route.fulfill({headers,json:{items:[],scanner:false}});
  if(op==='planning-change'){const data=route.request().postDataJSON();if(data.version!==version)return route.fulfill({status:409,headers,json:{error:'Versie gewijzigd'}});state=applyPlanning(state,data.command);version++;}
  return route.fulfill({headers,json:{state,version}});
 });
 await page.goto('http://127.0.0.1:4321/NVO/medewerkersportaal/');
 await page.getByLabel('Wachtwoord').fill('browser-fixture');
 await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 await page.getByRole('button',{name:'Planning',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Dienstbezetting'})).toBeVisible();
 await page.getByRole('button',{name:'Coördinator',exact:true}).click();
 const row=page.locator('div.border.rounded-lg.p-3.grid.gap-2').filter({hasText:'Oefenmedewerker 02'});
 await row.getByRole('button',{name:'Posten toewijzen / aanpassen'}).click();
 await page.getByRole('checkbox',{name:'02 – Parkeerterrein'}).check();
 await page.getByRole('button',{name:'Toewijzing opslaan'}).click();
 await expect(page.getByText('Planning opgeslagen in de afgeschermde proefomgeving.')).toBeVisible();
 await page.getByRole('button',{name:'Medewerker',exact:true}).click();
 await page.getByLabel('Oefenmedewerker').selectOption('m2');
 await expect(page.getByRole('heading',{name:'02 – Parkeerterrein'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'01 – Hoofdingang'})).toHaveCount(0);
 await page.getByLabel('Voorkeursnavigatie').selectOption('waze');
 await expect(page.getByRole('link',{name:'Navigeer naar post'})).toHaveAttribute('href',/waze\.com.*52\.38932/);
 await page.getByLabel('Oefenmedewerker').selectOption('m3');
 await expect(page.getByRole('link',{name:'Navigeer naar post'})).toHaveCount(3);
 await page.reload();
 await page.getByRole('button',{name:'Planning',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Dienstbezetting'})).toBeVisible();
 await expect(page.getByText('Vaste / meerdere posten · 02 – Parkeerterrein')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
