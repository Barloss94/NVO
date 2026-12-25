import {test,expect} from '@playwright/test';
import {makeHandler} from '../portal/edge/handler.mjs';
import {listDemoIdentities} from '../portal/edge/demo-identities.mjs';
import {initialPlanning} from '../src/lib/portal/planning.mjs';
for(const width of [390,1440])test('A05a: contract history, actual work, planned hours and restricted access '+width,async({page})=>{
 test.setTimeout(120000);
 page.setDefaultTimeout(15000);
 await page.setViewportSize({width,height:900});
 let state=initialPlanning(),version=0,authorized=false,logins=0;
 state.shifts[0].coordinator='m7';
 const shiftDate=new Date(Date.now()-3*86400000).toISOString().slice(0,10),futureDate=new Date(Date.now()+3*86400000).toISOString().slice(0,10);state.shifts[0].date=shiftDate;
 state.shifts.push({...state.shifts[0],id:'s2',date:futureDate,start:'08:00',end:'16:00',overnight:false,coordinator:null});
 state.assignments.push({...state.assignments.find(a=>a.employee==='m1'),id:'a-hours2',shift:'s2'});
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',NVO_PORTAL_FUNCTIONS_TEST:'true',NVO_PORTAL_OPEN_SERVICES_TEST:'true',NVO_PORTAL_PERSONNEL_REQUESTS_TEST:'true',NVO_PORTAL_HOURS_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-browser-fixture-key-abcdef012345'};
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




 const overview=()=>page.getByRole('region',{name:'Urenoverzicht',exact:true});
 const openHours=async()=>{await page.getByRole('button',{name:'Urenoverzicht',exact:true}).click();await expect(overview()).toBeVisible();};
 const selectPeriod=async()=>{await overview().getByLabel('Peildatum').fill(shiftDate);await overview().getByLabel('Toon periode').selectOption('year');};
 const detail=()=>overview().getByRole('region',{name:'Uren en saldo medewerker'});
 const stat=(label)=>detail().getByText(label,{exact:true}).locator('..').locator('strong');
 await switchTo('admin');await openHours();await selectPeriod();
 await overview().getByRole('button',{name:'Contractperiode toevoegen',exact:true}).click();
 let form=overview().getByRole('form',{name:'Contractperiode toevoegen'});
 await form.getByLabel('Geldig vanaf').fill(shiftDate.slice(0,4)+'-01-01');
 await form.getByLabel('Contractperiode',{exact:true}).selectOption('year');
 await form.getByLabel('Contracturen per periode').fill('2000');
 await form.getByLabel('Pauzebetaling').selectOption('paid');
 await form.getByLabel('Reden',{exact:true}).fill('Fictief jaarcontract');
 await form.getByRole('button',{name:'Contracturen opslaan'}).click();
 await expect.poll(()=>state.hours?.contracts?.length??0).toBe(1);
 await expect(stat('Contracturen')).toHaveText(/2.000,0 u/);
 await switchTo('planner');await openHours();await selectPeriod();
 await expect(overview().getByRole('button',{name:'Contractperiode toevoegen',exact:true})).toHaveCount(0);
 await expect(overview().getByRole('button',{name:'Pauzebetaling corrigeren',exact:true})).toHaveCount(0);
 await overview().getByLabel('Dienst voor urenregistratie').selectOption('s1');
 form=overview().getByRole('form',{name:'Werkelijke uren registreren'});
 await form.getByLabel('Werkelijk begin').fill(shiftDate+'T12:00');
 await form.getByLabel('Werkelijk einde').fill(shiftDate+'T20:00');
 await form.getByRole('button',{name:'Pauze toevoegen'}).click();
 let pause=form.getByRole('group',{name:'Pauze 1',exact:true});
 await pause.getByLabel('Van',{exact:true}).fill(shiftDate+'T16:00');
 await pause.getByLabel('Tot',{exact:true}).fill(shiftDate+'T16:30');
 await form.getByLabel('Motivering en bron (verplicht)').fill('Fictief gecontroleerde uren.');
 await form.getByRole('button',{name:'Werkelijke uren opslaan'}).click();
 await expect.poll(()=>!!state.hours?.actual?.['s1:m1']).toBe(true);
 await expect(stat('Bevestigd gewerkt')).toHaveText('7,5 u');
 await overview().getByLabel('Dienst voor urenregistratie').selectOption('s2');
 await overview().getByRole('button',{name:'Pauzeplan vastleggen'}).click();
 form=overview().getByRole('form',{name:'Geplande pauzes registreren'});
 await form.getByRole('button',{name:'Pauze toevoegen'}).click();
 pause=form.getByRole('group',{name:'Pauze 1',exact:true});
 await pause.getByLabel('Van',{exact:true}).fill(futureDate+'T12:00');
 await pause.getByLabel('Tot',{exact:true}).fill(futureDate+'T12:30');
 await form.getByLabel('Motivering en bron (verplicht)').fill('Fictief gepland.');
 await form.getByRole('button',{name:'Pauzeplan opslaan'}).click();
 await expect.poll(()=>!!state.hours?.plannedBreaks?.['s2:m1']).toBe(true);
 await overview().getByLabel('Peildatum').fill(futureDate);
 await expect(stat('Nog gepland')).toHaveText('7,5 u');
 if(shiftDate.slice(0,4)===futureDate.slice(0,4)){
  await expect(stat('Arbeidsuren totaal')).toHaveText('15,0 u');
  await expect(stat('Diensturen totaal')).toHaveText('16,0 u');
  await expect(stat('Betaalde uren totaal')).toHaveText('16,0 u');
  await expect(stat('Betaald bevestigd')).toHaveText('8,0 u');
  await expect(stat('Betaald gepland')).toHaveText('8,0 u');
  await expect(stat('Verwacht verschil')).toHaveText('−1.984,0 u');
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+2);
 await page.getByRole('button',{name:'Medewerkers inplannen',exact:true}).click();
 await page.getByLabel('Dienst',{exact:true}).selectOption('s2');
 await page.getByRole('button',{name:'Medewerker inplannen',exact:true}).click();
 await page.getByLabel('Medewerker',{exact:true}).selectOption('m5');
 const preview=page.getByRole('region',{name:'Verwacht urensaldo',exact:true});
 await expect(preview).toBeVisible();
 await expect(preview).toContainText('extra geplande inzet 8,0 u');
 for(const id of ['employee-1','coordinator-1']){
  await switchTo(id);
  await expect(page.getByRole('button',{name:'Urenoverzicht',exact:true})).toHaveCount(0);
  await expect(overview()).toHaveCount(0);
  await expect(page.getByText('Fictief jaarcontract',{exact:true})).toHaveCount(0);
 }
});
