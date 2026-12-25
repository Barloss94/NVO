import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {listDemoIdentities} from '../portal/edge/demo-identities.mjs';
import {initialPlanning} from '../src/lib/portal/planning.mjs';
for(const width of [390,1440])test('Workforce A01: private availability, consultation and vacation '+width,async({page})=>{
 test.setTimeout(120000);
 page.setDefaultTimeout(15000);
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false,logins=0;
 state.shifts[0].coordinator='m7';
 const vacationDate=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-browser-fixture-key-abcdef012345'};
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

 const openOwn=async()=>{
  await page.getByRole('button',{name:/Mijn beschikbaarheid en vakantie/}).click();
  return page.getByRole('region',{name:'Mijn beschikbaarheid en vakantie',exact:true});
 };
 const openPlanner=async()=>{
  await page.getByRole('button',{name:'Beschikbaarheid en vakantie',exact:true}).click();
  return page.getByRole('region',{name:'Beschikbaarheid en vakantie',exact:true});
 };
 await switchTo('employee-5');
 let own=await openOwn();
 await own.getByRole('button',{name:'Afwijking toevoegen'}).click();
 await own.getByRole('group',{name:'Afwijking 1'}).getByLabel('Datum',{exact:true}).fill(state.shifts[0].date);
 await own.getByRole('button',{name:'Beschikbaarheid opslaan'}).click();
 await expect(own.getByText('Beschikbaarheid opgeslagen.')).toBeVisible();
 expect(state.workforce.profiles.m5.exceptions[0].status).toBe('unavailable');
 await switchTo('planner');
 let planner=await openPlanner();
 await planner.getByRole('combobox',{name:'Medewerker',exact:true}).selectOption('m5');
 await expect(planner.getByText(state.shifts[0].date+' · 00:00–24:00 · Onbeschikbaar',{exact:true})).toBeVisible();
 await planner.getByRole('button',{name:'Overlegverzoek versturen'}).click();
 await expect.poll(()=>state.workforce.consultations.length).toBe(1);
 await switchTo('employee-5');
 own=await openOwn();
 await expect(own.getByText('Overlegverzoek · Ongelezen',{exact:true})).toBeVisible();
 await own.getByRole('button',{name:'Reactie versturen'}).click();
 await expect.poll(()=>state.workforce.consultations[0].outcome).toBe('accepted');
 await switchTo('planner');
 planner=await openPlanner();
 await planner.getByRole('combobox',{name:'Medewerker',exact:true}).selectOption('m5');
 await planner.getByLabel('Overlegwijze').selectOption('phone');
 await expect(planner.getByText(/De medewerker krijgt direct een persoonlijke melding/)).toBeVisible();
 await planner.getByLabel('Ik registreer de werkelijke uitkomst.').check();
 await planner.getByRole('button',{name:'Overleg registreren',exact:true}).click();
 await expect.poll(()=>state.workforce.consultations.length).toBe(2);
 await switchTo('employee-5');
 own=await openOwn();
 await expect(own.getByText('Overleg geregistreerd · Ongelezen',{exact:true})).toBeVisible();
 await own.getByText('Registratie betwisten',{exact:true}).click();
 await own.getByLabel('Waarom klopt de registratie niet?').fill('Geen telefonisch overleg gevoerd.');
 await own.getByRole('button',{name:'Betwisting versturen'}).click();
 await expect(own.getByText(/Betwist: Geen telefonisch overleg gevoerd/)).toBeVisible();
 const form=own.getByRole('form',{name:'Vakantie aanvragen'});
 await form.getByLabel('Van',{exact:true}).fill(vacationDate);
 await form.getByLabel('Tot en met',{exact:true}).fill(vacationDate);
 await form.getByRole('button',{name:'Vakantieaanvraag indienen'}).click();
 await expect.poll(()=>state.workforce.vacations.length).toBe(1);
 await switchTo('coordinator-1');
 own=await openOwn();
 await expect(own.getByText('Geen aanvragen.',{exact:true})).toBeVisible();
 await expect(own.getByText('Geen overlegregistraties.',{exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Beschikbaarheidsregister'})).toHaveCount(0);
 await switchTo('planner');
 planner=await openPlanner();
 await expect(planner.getByText('Betwisting overleg · Ongelezen',{exact:true})).toBeVisible();
 await planner.getByRole('button',{name:'Vakantie vaststellen'}).click();
 await expect.poll(()=>state.workforce.vacations[0].status).toBe('established');
 await switchTo('employee-5');
 own=await openOwn();
 await expect(own.getByText('Vakantie vastgesteld · Ongelezen',{exact:true})).toBeVisible();
 await expect(own.getByText('Vastgesteld',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
