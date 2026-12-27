import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {listDemoIdentities} from '../portal/edge/demo-identities.mjs';
import {initialDeployment,normalizeDeployment} from '../src/lib/portal/deployment-functions.mjs';
import {initialPlanning} from '../src/lib/portal/planning.mjs';
for(const width of [390,1440])test('A03: open functions, interest and planner selection without auto-assignment '+width,async({page})=>{
 test.setTimeout(120000);
 page.setDefaultTimeout(15000);
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false,logins=0;
 state.shifts[0].coordinator='m7';
 const openDate=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
 state.shifts.push({...state.shifts[0],id:'s2',date:openDate,coordinator:''});
 state.deployment=initialDeployment();normalizeDeployment(state);state.deployment.requirements.s2={traffic:1,coordinator:1,planner:0,management:0};
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',NVO_PORTAL_FUNCTIONS_TEST:'true',NVO_PORTAL_OPEN_SERVICES_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-browser-fixture-key-abcdef012345'};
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



 const openPlanner=async()=>{
  await page.getByRole('button',{name:'Open diensten',exact:true}).click();
  const panel=page.getByRole('region',{name:'Open diensten beheren'});
  await panel.getByRole('combobox',{name:'Dienst voor openstelling'}).selectOption('s2');
  return panel;
 };
 const offers=()=>page.getByRole('region',{name:'Openstaande diensten',exact:true});
 await switchTo('planner');
 let planner=await openPlanner();
 await planner.getByRole('button',{name:'Dienst openstellen'}).click();
 await expect(planner.getByText('Openstelling actief',{exact:true})).toBeVisible();
 await switchTo('employee-5');
 let own=offers();
 await expect(own.getByRole('button',{name:'Interesse aangeven als Coördinator',exact:true})).toHaveCount(0);
 await own.getByRole('button',{name:'Interesse aangeven als Verkeersregelaar',exact:true}).click();
 await expect(own.getByText('Interesse geregistreerd · wacht op planner',{exact:true})).toBeVisible();
 await own.getByRole('button',{name:'Interesse intrekken als Verkeersregelaar',exact:true}).click();
 await own.getByRole('button',{name:'Interesse aangeven als Verkeersregelaar',exact:true}).click();
 await expect(own.getByText('Interesse geregistreerd · wacht op planner',{exact:true})).toBeVisible();
 expect(state.assignments).toHaveLength(4);
 // The employee's own availability, separately from their non-binding interest.
 await page.getByRole('button',{name:/Mijn beschikbaarheid en vakantie/}).click();
 const availability=page.getByRole('region',{name:'Mijn beschikbaarheid en vakantie',exact:true});
 await availability.getByRole('button',{name:'Afwijking toevoegen'}).click();
 const exception=availability.getByRole('group',{name:'Afwijking 1'});
 await exception.getByLabel('Datum',{exact:true}).fill(openDate);
 await exception.getByRole('combobox',{name:'Status',exact:true}).selectOption('available');
 await availability.getByRole('button',{name:'Beschikbaarheid opslaan'}).click();
 await expect(availability.getByText('Beschikbaarheid opgeslagen.')).toBeVisible();
 await switchTo('coordinator-1');
 own=offers();
 await own.getByRole('button',{name:'Interesse aangeven als Coördinator',exact:true}).click();
 await own.getByRole('button',{name:'Interesse aangeven als Verkeersregelaar',exact:true}).click();
 await expect(own.getByText('Interesse geregistreerd · wacht op planner',{exact:true})).toHaveCount(2);
 await switchTo('employee-6');
 own=offers();
 await expect(own.getByRole('button',{name:'Interesse aangeven als Verkeersregelaar',exact:true})).toBeVisible();
 await expect(own.getByText('Mijn interesses (0)',{exact:true})).toBeVisible();
 await switchTo('planner');
 await page.getByRole('button',{name:'Beschikbaarheid en vakantie',exact:true}).click();
 const register=page.getByRole('region',{name:'Beschikbaarheid en vakantie',exact:true});
 await register.getByRole('combobox',{name:'Medewerker',exact:true}).selectOption('m5');
 await register.getByLabel('Dienst voor overleg').selectOption('s2');
 const legal=register.getByRole('form',{name:'Oefenbeoordeling'});
 await legal.getByLabel('Motivering beoordeling').fill('Fictieve inzetbeoordeling');
 await legal.getByText('Uitsluitend fictieve oefenbeoordeling; geen echte juridische vrijgave.',{exact:true}).click();
 await legal.getByRole('button',{name:'Beoordeling opslaan'}).click();
 await expect.poll(()=>state.workforce.legalReviews.length).toBe(1);
 planner=await openPlanner();
 await expect(planner.getByRole('heading',{name:'Geïnteresseerde kandidaten (2 personen, 3 interesses)'})).toBeVisible();
 const candidate=planner.getByRole('article').filter({hasText:'Oefenmedewerker 05 · Verkeersregelaar'});
 await candidate.getByRole('button',{name:'Kandidaat inplannen'}).click();
 const form=page.getByRole('region',{name:'Medewerker inplannen',exact:true});
 await expect(form.getByRole('combobox',{name:'Medewerker',exact:true})).toHaveValue('m5');
 await expect(form.getByLabel('Primaire inzetfunctie')).toHaveValue('traffic');
 await form.getByLabel('Type inzet').selectOption('central');
 await form.getByRole('button',{name:'Toewijzing opslaan'}).click();
 await expect.poll(()=>state.assignments.length).toBe(5);
 expect(state.openServices.interests.find(i=>i.employee==='m5'&&i.status==='selected')).toBeTruthy();
 await switchTo('employee-5');
 own=offers();
 await expect(own.getByText('Geen passende openstaande diensten.',{exact:true})).toBeVisible();
 await own.getByText('Mijn interesses (2)',{exact:true}).click();
 await expect(own.getByText('Verkeersregelaar · Toegewezen',{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Mijn diensten',exact:true})).toBeVisible();
 await switchTo('coordinator-1');
 own=offers();
 await expect(own.getByRole('button',{name:'Interesse intrekken als Coördinator',exact:true})).toBeVisible();
 await expect(own.getByRole('button',{name:/Verkeersregelaar/})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
});
