import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {listDemoIdentities} from '../portal/edge/demo-identities.mjs';
import {initialPlanning} from '../src/lib/portal/planning.mjs';
for(const width of [390,1440])test('A02: functions, distinct access rights and unique staffing '+width,async({page})=>{
 test.setTimeout(120000);
 page.setDefaultTimeout(15000);
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false,logins=0;
 state.shifts[0].coordinator='m7';
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',NVO_PORTAL_FUNCTIONS_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-browser-fixture-key-abcdef012345'};
 const identities=listDemoIdentities(env),registry=identities.map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true}));
 const handler=makeHandler(env,async(url,opts)=>{
  const u=new URL(url),table=u.pathname.split('/rest/v1/')[1];
  if(table==='nvo_cms_test_sessions')return Response.json([{user_id:'parent',last_seen:new Date(Date.now()-1000).toISOString()}]);
  if(table==='nvo_cms_members'||table==='nvo_portal_demo_uploads')return Response.json([]);
  if(table==='nvo_portal_demo_identities')return Response.json(registry.filter(r=>r.enabled&&(!u.searchParams.get('id')||u.searchParams.get('id')==='eq.'+r.id)));
  if(table==='rpc/nvo_cms_rate')return Response.json(true);
  if(table==='nvo_portal_demo_planning'){
   if(opts.method==='PATCH'){if(u.searchParams.get('version')!=='eq.'+version)return Response.json([]);const data=JSON.parse(opts.body);state=data.state;version=data.version;return Response.json([data]);}
   return Response.json([{state,version}]);
  }
  throw Error('Unexpected '+table);
 });
 const token='a'.repeat(64),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
 await page.route('**/functions/v1/nvo-cms-test/**',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const op=route.request().url().split('/').at(-1);
  if(op==='login'){authorized=true;logins++;return route.fulfill({json:{role:'demo-admin',testToken:token},headers});}
  return route.fulfill({status:authorized?200:401,json:{role:'demo-admin',expiresAt:new Date(Date.now()+3600000).toISOString()},headers});
 });
 await page.route('**/functions/v1/nvo-portal-demo/**',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(!authorized||route.request().headers()['x-nvo-test-session']!==token)return route.fulfill({status:401,headers,json:{error:'Log opnieuw in.'}});
  const req=route.request(),body=req.postData();
  const response=await handler(new Request(req.url(),{method:req.method(),headers:{...req.headers(),origin:'https://barloss94.github.io'},...(body?{body}:{})}));
  return route.fulfill({status:response.status,headers:{...headers,'content-type':'application/json'},body:await response.text()});
 });
 await page.goto('http://127.0.0.1:4321/NVO/medewerkersportaal/');
 await page.getByLabel('Wachtwoord').fill('browser-fixture');
 await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 const switchTo=async id=>{
  await page.getByLabel('Testaccount').selectOption(id);
  const label=identities.find(i=>i.id===id).label;await expect(page.getByText('Je bekijkt de planning als '+label+'.',{exact:true})).toBeVisible();
 };


 await switchTo('admin');
 await page.getByRole('button',{name:'Inzetfuncties',exact:true}).click();
 const register=page.getByRole('region',{name:'Inzetfunctieregister'});
 await register.getByRole('combobox',{name:'Medewerker',exact:true}).selectOption('m1');
 await register.getByRole('checkbox',{name:'Planner',exact:true}).check();
 await register.getByRole('button',{name:'Inzetfuncties opslaan'}).click();
 await expect.poll(()=>state.deployment?.profiles.m1.functions.includes('planner')).toBe(true);
 await switchTo('planner');
 await page.getByRole('button',{name:'Inzetfuncties',exact:true}).click();
 await expect(register.getByText('Alleen hoofdbeheerder/directie kan functiebevoegdheden wijzigen.')).toBeVisible();
 await expect(register.getByText('Planner · zonder proefeinddatum',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Medewerkers inplannen',exact:true}).click();
 const staffing=page.getByRole('region',{name:'Functiebezetting'});
 await staffing.getByRole('button',{name:'Benodigde aantallen instellen'}).click();
 const requirements=staffing.getByRole('form',{name:'Benodigde aantallen'});
 await requirements.getByLabel('Verkeersregelaar',{exact:true}).fill('5');
 await requirements.getByLabel('Coördinator',{exact:true}).fill('1');
 await requirements.getByLabel('Planner',{exact:true}).fill('1');
 await requirements.getByRole('button',{name:'Aantallen opslaan'}).click();
 await expect(staffing.getByText('0 ingezet / 1 nodig · 1 open',{exact:true})).toBeVisible();
 await staffing.getByRole('article').filter({hasText:'Oefenmedewerker 01'}).getByRole('button',{name:'Inzetfuncties aanpassen'}).click();
 const first=staffing.getByRole('article').filter({hasText:'Oefenmedewerker 01'});
 await first.getByRole('checkbox',{name:'Planner',exact:true}).check();
 await first.getByRole('button',{name:'Functies voor dienst opslaan'}).click();
 await expect(first.getByText('Verkeersregelaar + Planner',{exact:true})).toBeVisible();
 await expect(staffing.getByText('5 unieke eigen medewerkers ingepland',{exact:true})).toBeVisible();
 await expect(staffing.getByText('4 ingezet / 5 nodig · 1 open',{exact:true})).toBeVisible();
 expect(state.deployment.allocations['s1:m1'].additional).toEqual(['planner']);
 await switchTo('employee-1');
 await page.getByText('Mijn inzetfuncties',{exact:true}).click();
 await expect(page.getByText('Planner · zonder proefeinddatum',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Inzetfuncties',exact:true})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Inzetfunctieregister'})).toHaveCount(0);
 await switchTo('coordinator-2');
 await expect(page.getByRole('heading',{name:'Mijn diensten',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Dienstbezetting'})).toHaveCount(0);
 await switchTo('coordinator-1');
 await expect(page.getByRole('region',{name:'Functiebezetting'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Inzetfuncties aanpassen'})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
