import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {listDemoIdentities} from '../portal/edge/demo-identities.mjs';
import {initialPlanning} from '../src/lib/portal/planning.mjs';
for(const width of [390,1440])test('A04: personnel requests, private review and atomic replacement '+width,async({page})=>{
 test.setTimeout(120000);
 page.setDefaultTimeout(15000);
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false,logins=0;
 state.shifts[0].coordinator='m7';
 const shiftDate=new Date(Date.now()+35*86400000).toISOString().slice(0,10);state.shifts[0].date=shiftDate;
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',NVO_PORTAL_FUNCTIONS_TEST:'true',NVO_PORTAL_OPEN_SERVICES_TEST:'true',NVO_PORTAL_PERSONNEL_REQUESTS_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-browser-fixture-key-abcdef012345'};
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



 const panel=()=>page.getByRole('region',{name:'Personeelsverzoeken',exact:true});
 const plannerPanel=async()=>{await page.getByRole('button',{name:'Personeelsverzoeken',exact:true}).click();return panel();};
 const openRequest=()=>panel().getByRole('form',{name:'Personeelsverzoek indienen'});
 await switchTo('coordinator-1');
 let form=openRequest();
 await form.getByLabel('Aantal extra medewerkers').fill('2');
 await form.getByRole('button',{name:'Verzoek indienen'}).click();
 await expect(panel().getByText('Extra personeel · Verkeersregelaar · 2 gevraagd',{exact:true})).toBeVisible();
 expect(state.assignments).toHaveLength(4);
 await panel().getByRole('button',{name:'Verzoek intrekken'}).click();
 await expect(panel()).toHaveCount(1);
 await expect(panel().getByTestId('personnel-empty')).toHaveText('Geen openstaande verzoeken.');
 await expect.poll(()=>state.personnelRequests.requests[0].status).toBe('withdrawn');
 await form.getByLabel('Soort verzoek').selectOption('specific');
 await form.getByLabel('Gewenste medewerker').selectOption('m5');
 await form.getByRole('button',{name:'Verzoek indienen'}).click();
 await expect(panel().getByText('Specifieke medewerker · Verkeersregelaar',{exact:true})).toBeVisible();
 await switchTo('planner');
 let planner=await plannerPanel();
 await planner.getByRole('button',{name:'Verzoek beoordelen'}).click();
 await planner.getByLabel('Interne toelichting (niet zichtbaar voor coördinator)').fill('Interne fictieve toelichting');
 await planner.getByRole('button',{name:'Verzoek afwijzen'}).click();
 await expect(planner.getByTestId('personnel-empty')).toBeVisible();
 await switchTo('coordinator-1');
 await panel().getByRole('button',{name:'Afgehandeld',exact:true}).click();
 await expect(panel().getByText('Afgewezen',{exact:true})).toBeVisible();
 await expect(panel().getByText(/Interne fictieve toelichting/)).toHaveCount(0);
 form=openRequest();
 await form.getByLabel('Soort verzoek').selectOption('replacement');
 await form.getByLabel('Te vervangen medewerker').selectOption('a1');
 await form.getByLabel('Voorkeursvervanger (optioneel)').selectOption('m5');
 await form.getByRole('button',{name:'Verzoek indienen'}).click();
 await expect.poll(()=>state.personnelRequests.requests.length).toBe(3);
 await switchTo('planner');
 planner=await plannerPanel();
 await planner.getByRole('button',{name:'Verzoek beoordelen'}).click();
 await expect(planner.getByLabel('Medewerker voor toewijzing')).toHaveValue('m5');
 await planner.getByRole('button',{name:'Goedkeuren en inplannen',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('juridische');
 expect(state.assignments.some(a=>a.id==='a1')).toBe(true);
 await switchTo('employee-5');
 await page.getByRole('button',{name:/Mijn beschikbaarheid en vakantie/}).click();
 const availability=page.getByRole('region',{name:'Mijn beschikbaarheid en vakantie',exact:true});
 await availability.getByRole('button',{name:'Afwijking toevoegen'}).click();
 const exception=availability.getByRole('group',{name:'Afwijking 1'});
 await exception.getByLabel('Datum',{exact:true}).fill(shiftDate);
 await exception.getByRole('combobox',{name:'Status',exact:true}).selectOption('available');
 await availability.getByRole('button',{name:'Beschikbaarheid opslaan'}).click();
 await expect(availability.getByText('Beschikbaarheid opgeslagen.')).toBeVisible();
 await switchTo('planner');
 planner=await plannerPanel();
 await planner.getByRole('button',{name:'Verzoek beoordelen'}).click();
 await planner.getByRole('button',{name:'Beschikbaarheidsoverleg voor Oefenmedewerker 05'}).click();
 const register=page.getByRole('region',{name:'Beschikbaarheid en vakantie',exact:true});
 await expect(register.getByRole('combobox',{name:'Medewerker',exact:true})).toHaveValue('m5');
 await expect(register.getByLabel('Dienst voor overleg')).toHaveValue('s1');
 const legal=register.getByRole('form',{name:'Oefenbeoordeling'});
 await legal.getByLabel('Motivering beoordeling').fill('Fictieve inzetbeoordeling');
 await legal.getByText('Uitsluitend fictieve oefenbeoordeling; geen echte juridische vrijgave.',{exact:true}).click();
 await legal.getByRole('button',{name:'Beoordeling opslaan'}).click();
 await expect.poll(()=>state.workforce.legalReviews.length).toBe(1);
 planner=await plannerPanel();
 await planner.getByRole('button',{name:'Verzoek beoordelen'}).click();
 await planner.getByRole('button',{name:'Goedkeuren en inplannen',exact:true}).click();
 await expect(planner.getByTestId('personnel-empty')).toBeVisible();
 expect(state.assignments).toHaveLength(4);
 expect(state.assignments.some(a=>a.id==='a1')).toBe(false);
 expect(state.assignments.find(a=>a.employee==='m5').postIds).toEqual(['post1']);
 await switchTo('coordinator-1');
 await panel().getByRole('button',{name:'Afgehandeld',exact:true}).click();
 await expect(panel().getByText('Goedgekeurd',{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Dienstbezetting',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
