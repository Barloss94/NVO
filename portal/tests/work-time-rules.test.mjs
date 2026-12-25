import test from 'node:test';
import assert from 'node:assert/strict';
import {initialPlanning} from '../../src/lib/portal/planning.mjs';
import {initialWorkforce} from '../../src/lib/portal/workforce-workflow.mjs';
import {initialHours,applyHoursCommand,hoursSummary} from '../../src/lib/portal/work-hours.mjs';
import {workTimeAssessment,enforceWorkTimeTransition} from '../../src/lib/portal/work-time-rules.mjs';
const actor={actor:'planner',reviewerId:'planner'},now=new Date('2027-01-01T10:00:00Z');
const add=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
function seed(){const s=initialPlanning(),base=s.shifts[0];s.shifts=[];s.assignments=[];s.workforce=initialWorkforce();s.hours={...initialHours(),complianceVersion:1};return {s,base};}
function duty(f,date,start='07:00',end='17:30',options={}){
 const s=f.s,shift={...f.base,id:'s'+(s.shifts.length+1),date,start,end,overnight:options.overnight??false,status:options.status??'published',coordinator:''};
 s.shifts.push(shift);if(options.assigned!==false)s.assignments.push({id:'a'+shift.id,shift:shift.id,employee:'m1',mode:'central',postIds:[],zone:''});
 if(options.plan!==false)s.hours.plannedBreaks[shift.id+':m1']={shift:shift.id,employee:'m1',scope:JSON.stringify([date,start,end,shift.overnight]),breaks:options.breaks??[]};
 return shift;
}
const pause=(date,a='12:00',b='12:30')=>({from:date+'T'+a+':00+01:00',to:date+'T'+b+':00+01:00'});
const assessed=(f,shift,at=now)=>workTimeAssessment(f.s,'m1',shift,{now:at});
const has=(r,code,level)=>r.findings.some(f=>f.code===code&&(!level||f.level===level));
test('exact standard service/pause boundaries, incomplete plans, DST, no fake legal clearance',()=>{
 const f=seed(),x=duty(f,'2027-01-04','07:00','19:45',{breaks:[pause('2027-01-04','12:00','12:45')]});
 assert.equal(has(assessed(f,x),'duty-12'),false);
 assert.equal(has(assessed(f,x),'break'),false);
 assert.ok(has(assessed(f,x),'scope','incomplete'));
 const ordinary=duty(f,'2027-01-08','08:00','16:00',{plan:false});
 assert.equal(has(assessed(f,ordinary),'break'),false);
 assert.equal(has(assessed(f,ordinary),'duty-12'),false);
 const y=duty(f,'2027-01-12','07:00','20:00',{plan:false});
 assert.ok(has(assessed(f,y),'duty-12','block'));
 const z=duty(f,'2027-03-28','01:00','04:00',{});
 assert.equal(has(assessed(f,z),'duty-12'),false);
 const z2=duty(f,'2027-10-31','02:30','04:00');
 assert.ok(has(assessed(f,z2),'time','block'));
 const previous=structuredClone(f.s);previous.shifts.find(s=>s.id===z2.id).status='draft';assert.throws(()=>enforceWorkTimeTransition(previous,f.s,{kind:'publish'},now),/zomertijd/);
});
test('calendar week and forward-looking 4-week / 16-week rolling limits',()=>{
 const f=seed();let target;
 for(let week=0;week<16;week++)for(let d=0;d<5;d++){
  const date=add('2027-01-04',week*7+d),r=duty(f,date,'07:00','17:00');if(week===7&&d===2)target=r;
 }
 const r=assessed(f,target);
 assert.ok(has(r,'weeks16-48','block'));assert.equal(has(r,'week-60'),false);assert.equal(has(r,'weeks4-55'),false);
 const k=seed();let first;
 for(let w=0;w<4;w++)for(let d=0;d<6;d++){const x=duty(k,add('2027-01-04',w*7+d),'07:00','16:30');first??=x;}
 assert.ok(has(assessed(k,first),'weeks4-55','review'));assert.equal(has(assessed(k,first),'week-60'),false);
 const q=seed();let last;
 for(let i=0;i<6;i++)last=duty(q,add('2027-01-04',i),'07:00','18:00');
 assert.ok(has(assessed(q,last),'week-60','block'));
});
test('real 24-hour rest across split shifts and alternative weekly rest periods',()=>{
 const f=seed();duty(f,'2027-01-04','00:00','08:00');const x=duty(f,'2027-01-04','12:00','20:00');
 assert.ok(has(assessed(f,x),'daily-rest','block'));
 const k=seed();let target;
 for(let d=0;d<14;d++){const v=duty(k,add('2027-01-04',d),'08:00','16:00');if(d===7)target=v;}
 const r=assessed(k,target);assert.ok(has(r,'weekly-rest','review'));assert.ok(has(r,'fortnight-rest','review'));
});
test('night definition, 40-hour average, late-night frequency, sequences and rest',()=>{
 const f=seed();let target;
 for(let w=0;w<16;w++)for(let d=0;d<5;d++){
  const date=add('2027-01-04',w*7+d),v=duty(f,date,d<3?'00:00':'10:00',d<3?'09:00':'19:00');
  if(w===6&&d===1)target=v;
 }
 const r=assessed(f,target);assert.ok(has(r,'night-average','block'));assert.ok(has(r,'night36','review'));
 const k=seed();for(let i=0;i<3;i++)duty(k,add('2027-01-04',i),'22:00','06:00',{overnight:true});
 const daytime=duty(k,'2027-01-07','18:00','22:00');assert.ok(has(assessed(k,daytime),'after-night','review'));
 const q=seed();let last;
 for(let d=0;d<6;d++)last=duty(q,add('2027-01-04',d),'00:00','11:00');
 assert.ok(has(assessed(q,last),'long-night-2','block'));
 const boundary=seed(),onlyHour=duty(boundary,'2027-01-04','05:00','16:00');
 assert.equal(has(assessed(boundary,onlyHour),'night-10'),false);
});
test('only explicit statutory credit counts; leave does not change A05a worked total',()=>{
 const f=seed();let target;
 for(let i=0;i<5;i++)target=duty(f,add('2027-01-04',i),'07:00','18:00');
 f.s.workforce.vacations.push({id:'v1',employee:'m1',from:'2027-01-09',to:'2027-01-09',status:'established',changes:[]});
 f.s.hours.leave['2027-01-09:m1']={employee:'m1',date:'2027-01-09',minutes:480};
 assert.equal(has(assessed(f,target),'week-60'),false);
 assert.ok(has(assessed(f,target),'leave-missing','incomplete'));
 f.s=applyHoursCommand(f.s,{...actor,kind:'hours-leave',value:{id:'leave1',employee:'m1',date:'2027-01-09',minutes:480,statutoryCredit:true,reason:'Bedongen fictieve arbeid'}},now);
 assert.ok(has(assessed(f,target),'week-60','block'));
 assert.equal(hoursSummary(f.s,'m1',target.date,'week',now).total,55*60);
});
test('call notice is not authority to require attendance; contract unknown remains visible',()=>{
 const f=seed(),x=duty(f,'2027-01-03','09:00','17:00',{assigned:false});
 assert.ok(has(assessed(f,x),'contract','incomplete'));
 f.s.hours.contracts.push({id:'c1',employee:'m1',from:'2027-01-01',through:null,unit:'week',minutes:0,kind:'on-call'});
 const r=assessed(f,x);assert.ok(has(r,'call-notice','review'));assert.ok(has(r,'roster-notice','review'));assert.ok(r.findings.find(f=>f.code==='call-notice').detail.includes('niet verplicht'));
});
test('release gate catches published assignment/date/publish and never blocks actual attendance or unchanged old roster',()=>{
 const f=seed(),s=duty(f,'2027-01-04','06:00','20:00',{status:'draft',plan:false});
 const before=structuredClone(f.s),after=structuredClone(f.s);after.shifts[0].status='published';
 assert.throws(()=>enforceWorkTimeTransition(before,after,{kind:'publish'},now),/12 uur/);
 assert.doesNotThrow(()=>enforceWorkTimeTransition(before,before,{kind:'hours-plan-breaks'},now));
 assert.doesNotThrow(()=>enforceWorkTimeTransition(after,after,{kind:'check-in'},now));
 const proper=structuredClone(after);proper.hours.plannedBreaks['s1:m1']={scope:JSON.stringify([s.date,s.start,s.end,s.overnight]),breaks:[pause(s.date,'12:00','14:00')]};
 assert.doesNotThrow(()=>enforceWorkTimeTransition(before,proper,{kind:'publish'},now));
 assert.throws(()=>enforceWorkTimeTransition(proper,after,{kind:'hours-plan-breaks',value:{id:'s1',employee:'m1'}},now),/12 uur/);
 const noAssignment=structuredClone(after);noAssignment.assignments=[];assert.throws(()=>enforceWorkTimeTransition(noAssignment,after,{kind:'assignment'},now),/12 uur/);
 const earlier=structuredClone(after);earlier.shifts[0].end='16:00';assert.throws(()=>enforceWorkTimeTransition(earlier,after,{kind:'shift'},now),/12 uur/);
 const disabled=structuredClone(after);delete disabled.hours.complianceVersion;assert.doesNotThrow(()=>enforceWorkTimeTransition(before,disabled,{kind:'publish'},now));
});
test('authenticated edge: final publish and pause-plan changes guarded atomically, identities private, disabled flag fails closed',async()=>{
 const {makeHandler}=await import('../edge/handler.mjs');
 const {listDemoIdentities}=await import('../edge/demo-identities.mjs');
 const {applyWorkforceCommand}=await import('../../src/lib/portal/workforce-workflow.mjs');
 const f=seed(),date=new Date(Date.now()+35*86400000).toISOString().slice(0,10),x=duty(f,date,'06:00','20:00',{status:'draft',plan:false});
 f.s.hours=initialHours();
 f.s=applyWorkforceCommand(f.s,{actor:'employee',employee:'m1',kind:'workforce-profile',value:{id:'m1',profile:{weekly:[],exceptions:[{date,start:'00:00',end:'24:00',status:'available'}]}}});
 f.s=applyWorkforceCommand(f.s,{...actor,kind:'workforce-legal-review',value:{id:'legal-m1',employee:'m1',shift:x.id,classification:'required',demoOnly:true,reason:'Fictieve toets'}});
 const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_WORKFORCE_TEST:'true',NVO_PORTAL_FUNCTIONS_TEST:'true',NVO_PORTAL_OPEN_SERVICES_TEST:'true',NVO_PORTAL_PERSONNEL_REQUESTS_TEST:'true',NVO_PORTAL_HOURS_TEST:'true',NVO_PORTAL_WORK_TIME_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-test-only-service-key-abcdef012345'};
 const registry=listDemoIdentities(env).map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true}));let row={state:f.s,version:0};
 const fetcher=async(url,opts)=>{const u=new URL(url),table=u.pathname.split('/rest/v1/')[1];if(table==='nvo_cms_test_sessions')return Response.json([{user_id:'parent',last_seen:new Date(Date.now()-1000).toISOString()}]);if(table==='nvo_cms_members')return Response.json([]);if(table==='nvo_portal_demo_identities')return Response.json(registry.filter(r=>r.enabled&&(!u.searchParams.get('id')||u.searchParams.get('id')==='eq.'+r.id)));if(table==='rpc/nvo_cms_rate')return Response.json(true);if(table==='nvo_portal_demo_planning'){if(opts.method==='PATCH'){if(u.searchParams.get('version')!=='eq.'+row.version)return Response.json([]);row=JSON.parse(opts.body);return Response.json([row]);}return Response.json([row]);}throw Error('Unexpected '+table);};
 const handler=makeHandler(env,fetcher);
 const request=(op,body,token,h=handler)=>h(new Request('https://api.invalid/'+op,{method:'POST',headers:{origin:'https://barloss94.github.io','x-nvo-test-session':'a'.repeat(64),...(token?{'x-nvo-demo-identity':token}:{})},...(body?{body:JSON.stringify(body)}:{})}));
 const switchTo=async id=>{const r=await request('demo-identity-switch',{id});assert.equal(r.status,200);return (await r.json()).token;};
 const planner=await switchTo('planner'),worker=await switchTo('employee-1'),coordinator=await switchTo('coordinator-1');
 const cmd=(token,kind,value)=>request('planning-change',{version:row.version,command:{kind,value,actor:'planner',reviewerId:'admin'}},token);
 let r=await cmd(planner,'publish',{id:x.id});assert.equal(r.status,400);assert.match((await r.json()).error,/Arbeidstijdencontrole/);assert.equal(row.version,0);assert.equal(row.state.shifts[0].status,'draft');
 const plan={id:x.id,employee:'m1',breaks:[{from:date+'T12:00',to:date+'T14:00'}],reason:'Fictieve geldige pauzetijden'};
 assert.equal((await cmd(worker,'hours-plan-breaks',plan)).status,400);
 r=await cmd(planner,'hours-plan-breaks',plan);assert.equal(r.status,200,JSON.stringify(await r.clone().json()));assert.equal(row.state.hours.complianceVersion,1);
 r=await cmd(planner,'publish',{id:x.id});assert.equal(r.status,200,JSON.stringify(await r.clone().json()));assert.equal(row.state.shifts[0].status,'published');
 const version=row.version;r=await cmd(planner,'hours-plan-breaks',{...plan,breaks:[]});assert.equal(r.status,400);assert.match((await r.json()).error,/Arbeidstijdencontrole/);assert.equal(row.version,version);assert.equal(row.state.hours.plannedBreaks['s1:m1'].breaks.length,1);
 for(const token of [worker,coordinator]){const result=await request('planning',undefined,token);assert.equal(result.status,200);assert.equal((await result.json()).state.hours,undefined);}
 const disabled=makeHandler({...env,NVO_PORTAL_WORK_TIME_TEST:'false'},fetcher);assert.equal((await request('planning',undefined,planner,disabled)).status,503);
});
test('Sunday work crosses midnight and 52-week count signals less than 13 Sundays free without inferring consent',()=>{
 const f=seed();let target;
 for(let w=0;w<40;w++){const x=duty(f,add('2027-01-09',7*w),'22:00','04:00',{overnight:true});if(w===20)target=x;}
 const r=assessed(f,target);assert.ok(has(r,'sunday-consent','review'));assert.ok(has(r,'sunday-rest','review'));assert.equal(has(r,'sunday-rest','block'),false);
});
