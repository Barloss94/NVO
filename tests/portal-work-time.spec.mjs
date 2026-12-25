import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {listDemoIdentities} from '../portal/edge/demo-identities.mjs';
import {initialPlanning} from '../src/lib/portal/planning.mjs';
import {initialWorkforce,applyWorkforceCommand} from '../src/lib/portal/workforce-workflow.mjs';
for(const width of [390,1440])test('A05b: preview and server release gate '+width,async({page})=>{
 test.setTimeout(120000);
 page.setDefaultTimeout(15000);
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false,logins=0;
 const date=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
 state.shifts[0]={...state.shifts[0],date,start:'06:00',end:'20:00',status:'draft',coordinator:''};
 state.assignments=state.assignments.filter(a=>a.employee==='m1');state.workforce=initialWorkforce();
 state=applyWorkforceCommand(state,{actor:'employee',employee:'m1',kind:'workforce-profile',value:{id:'m1',profile:{weekly:[],exceptions:[{date,start:'00:00',end:'24:00',status:'available'}]}}});
 state=applyWorkforceCommand(state,{actor:'planner',reviewerId:'planner',kind:'workforce-legal-review',value:{id:'legal-m1',employee:'m1',shift:'s1',classification:'required',demoOnly:true,reason:'Fictieve toets'}});
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',NVO_PORTAL_FUNCTIONS_TEST:'true',NVO_PORTAL_OPEN_SERVICES_TEST:'true',NVO_PORTAL_PERSONNEL_REQUESTS_TEST:'true',NVO_PORTAL_HOURS_TEST:'true',NVO_PORTAL_WORK_TIME_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-browser-fixture-key-abcdef012345'};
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





 await switchTo('planner');
 const staff=async()=>{await page.getByRole('button',{name:'Medewerkers inplannen',exact:true}).click();await page.getByLabel('Dienst',{exact:true}).selectOption('s1');};
 await staff();
 const panel=page.getByRole('region',{name:'Arbeidstijden dienst',exact:true});
 await panel.getByText('Oefenmedewerker 01',{exact:true}).click();
 await expect(panel.getByRole('region',{name:'Arbeidstijdencontrole',exact:true})).toContainText('Meer dan 12 uur ingeplande werktijd in de dienst.');
 await expect(panel.getByText('Onzekerheden en reikwijdte',{exact:false})).toHaveCount(0);
 await expect(panel.getByText('Standaardpauze mogelijk onvoldoende.',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Dienst vrijgeven',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Arbeidstijdencontrole (proef)');
 expect(state.shifts[0].status).toBe('draft');
 await page.getByRole('button',{name:'Urenoverzicht',exact:true}).click();
 const overview=page.getByRole('region',{name:'Urenoverzicht',exact:true});
 await overview.getByLabel('Dienst voor urenregistratie').selectOption('s1');
 await overview.getByRole('button',{name:'Pauzeplan vastleggen'}).click();
 const form=overview.getByRole('form',{name:'Geplande pauzes registreren'});
 await form.getByRole('button',{name:'Pauze toevoegen'}).click();
 const pause=form.getByRole('group',{name:'Pauze 1',exact:true});
 await pause.getByLabel('Van',{exact:true}).fill(date+'T12:00');
 await pause.getByLabel('Tot',{exact:true}).fill(date+'T14:00');
 await form.getByLabel('Motivering en bron (verplicht)').fill('Fictieve twee uur pauze.');
 await form.getByRole('button',{name:'Pauzeplan opslaan'}).click();
 await expect.poll(()=>state.hours?.plannedBreaks?.['s1:m1']?.breaks.length??0).toBe(1);
 await staff();
 await page.getByRole('button',{name:'Dienst vrijgeven',exact:true}).click();
 await expect.poll(()=>state.shifts[0].status).toBe('published');
 await expect(page.getByRole('button',{name:'Dienst vrijgeven',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Medewerker inplannen',exact:true}).click();
 await page.getByLabel('Medewerker',{exact:true}).selectOption('m5');
 const preview=page.getByRole('region',{name:'Verwacht urensaldo',exact:true});
 await expect(preview.getByRole('region',{name:'Arbeidstijdencontrole',exact:true})).toContainText('Meer dan 12 uur ingeplande werktijd in de dienst.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
 await switchTo('employee-1');
 await expect(page.getByRole('region',{name:'Arbeidstijden dienst',exact:true})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Arbeidstijdencontrole',exact:true})).toHaveCount(0);
 await switchTo('coordinator-1');
 await expect(page.getByRole('region',{name:'Arbeidstijden dienst',exact:true})).toHaveCount(0);
});
