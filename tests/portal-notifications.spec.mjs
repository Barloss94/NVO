import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {listDemoIdentities} from '../portal/edge/demo-identities.mjs';
import {initialPlanning} from '../src/lib/portal/planning.mjs';
import {initialWorkforce} from '../src/lib/portal/workforce-workflow.mjs';
for(const width of [390,1440])test('A06: isolated personal inbox, read state and quiet refresh '+width,async({page})=>{
 test.setTimeout(120000);
 page.setDefaultTimeout(15000);
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false,logins=0,sessionWrites=0,passiveReads=0;
 const date=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
 state.shifts[0]={...state.shifts[0],date,coordinator:'m7'};
 state.workforce=initialWorkforce();
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',NVO_PORTAL_FUNCTIONS_TEST:'true',NVO_PORTAL_OPEN_SERVICES_TEST:'true',NVO_PORTAL_PERSONNEL_REQUESTS_TEST:'true',NVO_PORTAL_HOURS_TEST:'true',NVO_PORTAL_WORK_TIME_TEST:'true',NVO_PORTAL_NOTIFICATIONS_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-browser-fixture-key-abcdef012345'};
 const identities=listDemoIdentities(env),registry=identities.map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true}));
 const fixtureNotice=(id,recipient,message,title='Fictieve persoonlijke melding')=>({id,recipient,title,message,at:new Date(Date.now()-10000).toISOString(),readAt:null});
 state.workforce.notices=identities.map(i=>fixtureNotice('private-'+i.id,i.employeeId??i.id,'BESCHERMD-'+i.id));
 const handler=makeHandler(env,async(url,opts)=>{
  const u=new URL(url),table=u.pathname.split('/rest/v1/')[1];
  if(table==='nvo_cms_test_sessions'){if(opts.method==='PATCH')sessionWrites++;return Response.json([{user_id:'parent',last_seen:new Date(Date.now()-1000).toISOString()}]);}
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
  const req=route.request(),body=req.postData();if(req.url().endsWith('/notifications'))passiveReads++;
  const response=await handler(new Request(req.url(),{method:req.method(),headers:{...req.headers(),origin:'https://barloss94.github.io'},...(body?{body}:{})}));
  return route.fulfill({status:response.status,headers:{...headers,'content-type':'application/json'},body:await response.text()});
 });
 await page.clock.install({time:new Date()});
 await page.goto('http://127.0.0.1:4321/NVO/medewerkersportaal/');
 await page.getByLabel('Wachtwoord').fill('browser-fixture');
 await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 const switchTo=async id=>{
  await page.getByLabel('Testaccount').selectOption(id);
  const label=identities.find(i=>i.id===id).label;await expect(page.getByText('Je bekijkt de planning als '+label+'.',{exact:true})).toBeVisible();
 };






 const center=()=>page.getByRole('region',{name:'Meldingencentrum',exact:true});
 const toggle=()=>center().locator('button[aria-controls="portal-notifications-content"]');
 const open=async()=>{if(await toggle().getAttribute('aria-expanded')!=='true')await toggle().click();};
 for(const i of identities){
  await switchTo(i.id);await expect(center()).toBeVisible();await open();
  await expect(center().getByText('BESCHERMD-'+i.id,{exact:true})).toBeVisible();
  for(const other of identities.filter(x=>x.id!==i.id))await expect(center().getByText('BESCHERMD-'+other.id,{exact:true})).toHaveCount(0);
 }
 expect(logins).toBe(1);
 await switchTo('employee-1');await open();
 await center().getByRole('button',{name:'Markeer als gelezen',exact:true}).click();
 await expect.poll(()=>!!state.workforce.notices.find(n=>n.id==='private-employee-1')?.readAt).toBe(true);
 await expect(center().getByText('Geen ongelezen meldingen.',{exact:true})).toBeVisible();
 await center().getByRole('button',{name:'Alle meldingen',exact:true}).click();
 await expect(center().getByText('BESCHERMD-employee-1',{exact:true})).toBeVisible();
 await expect(center().getByRole('button',{name:'Markeer als gelezen',exact:true})).toHaveCount(0);
 // Simulate a change arriving from another tab. The quiet minute poll fetches
 // only this identity's inbox, does not renew the session, and never duplicates.
 const previousWrites=sessionWrites,previousReads=passiveReads;
 state.workforce.notices.push(fixtureNotice('consult-request-new','m1','NIEUW-OVERLEG','Overlegverzoek'));version++;
 await page.clock.fastForward(61000);
 await expect.poll(()=>passiveReads).toBeGreaterThan(previousReads);
 await expect(center().getByText('NIEUW-OVERLEG',{exact:true})).toBeVisible();
 expect(sessionWrites).toBe(previousWrites);
 await center().getByRole('button',{name:'Meldingen vernieuwen',exact:true}).click();
 await expect(center().getByText('NIEUW-OVERLEG',{exact:true})).toHaveCount(1);
 await center().getByRole('button',{name:'Ongelezen',exact:true}).click();
 await expect(center().getByText('BESCHERMD-employee-1',{exact:true})).toHaveCount(0);
 await center().getByRole('button',{name:'Naar beschikbaarheid en vakantie',exact:true}).click();
 await expect(page.getByRole('region',{name:'Mijn beschikbaarheid en vakantie',exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Persoonlijke meldingen',exact:true})).toHaveCount(0);
 await open();
 await center().getByRole('button',{name:'Zichtbare meldingen als gelezen',exact:true}).click();
 await expect.poll(()=>!!state.workforce.notices.find(n=>n.id==='consult-request-new')?.readAt).toBe(true);
 await expect(center().getByText('Geen ongelezen meldingen.',{exact:true})).toBeVisible();
 await switchTo('planner');await open();
 await expect(center().getByText('BESCHERMD-planner',{exact:true})).toBeVisible();
 await expect(center().getByText('NIEUW-OVERLEG',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
 expect(logins).toBe(1);
});
