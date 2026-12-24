import test from 'node:test';
import assert from 'node:assert/strict';
import {makeHandler} from '../edge/handler.mjs';
import {listDemoIdentities} from '../edge/demo-identities.mjs';
import {createDemoIdentityClient} from '../../src/lib/portal/demo-identity-client.mjs';
import {shiftReminders} from '../../src/lib/portal/reminders.mjs';
import {initialPlanning} from '../../src/lib/portal/planning.mjs';
const env={NVO_PORTAL_TEST_IDENTITIES:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-test-only-service-key-abcdef012345'};
test('authenticated parent switches identities: role scope, check-in, incident, stale versions, export and registry revocation',async()=>{
 const registry=listDemoIdentities(env).map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true}));
 let row=null;
 const fetcher=async(url,opts)=>{
  const u=new URL(url),table=u.pathname.split('/rest/v1/')[1];
  if(table==='nvo_cms_test_sessions')return Response.json([{user_id:'parent',last_seen:new Date(Date.now()-1000).toISOString()}]);
  if(table==='nvo_cms_members')return Response.json([]);
  if(table==='nvo_portal_demo_identities')return Response.json(registry.filter(r=>r.enabled&&(!u.searchParams.get('id')||u.searchParams.get('id')==='eq.'+r.id)));
  if(table==='rpc/nvo_cms_rate')return Response.json(true);
  if(table==='nvo_portal_demo_planning'){
   if(opts.method==='POST'||opts.method==='PATCH'){row=JSON.parse(opts.body);return opts.method==='POST'?new Response(null,{status:204}):Response.json([row]);}
   return Response.json(row?[row]:[]);
  }
  throw Error('Unexpected '+table);
 };
 const handler=makeHandler(env,fetcher);
 const request=(operation,body,identity,parent='a'.repeat(64))=>handler(new Request('https://api.invalid/'+operation,{method:'POST',headers:{origin:'https://barloss94.github.io','x-nvo-test-session':parent,...(identity?{'x-nvo-demo-identity':identity}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}));
 const switchTo=async id=>{const r=await request('demo-identity-switch',{id});assert.equal(r.status,200);return (await r.json()).token;};
 assert.equal((await request('demo-identities')).status,200);
 assert.equal((await request('planning')).status,403);
 const admin=await switchTo('admin'),planner=await switchTo('planner'),employee=await switchTo('employee-1'),other=await switchTo('employee-2'),coord=await switchTo('coordinator-1'),coord2=await switchTo('coordinator-2');
 const data=async id=>(await (await request('planning',undefined,id)).json()).state;
 assert.equal((await data(employee)).posts.length,1);
 assert.equal((await data(other)).posts.length,0);
 assert.equal((await data(coord)).assignments.length,4);
 assert.equal((await data(coord2)).shifts.length,0);
 assert.equal((await data(admin)).posts.length,3);
 assert.equal((await request('planning',undefined,employee,'b'.repeat(64))).status,403);
 assert.equal((await request('list',undefined,employee)).status,403);
 const change=(version,kind,value,identity,actor='planner')=>request('planning-change',{version,command:{kind,value,actor,employee:'m2',coordinator:'m8'}},identity);
 assert.equal((await change(0,'check-in',{shift:'s1',id:'m2'},employee)).status,400);
 assert.equal((await change(0,'check-in',{shift:'s1',id:'m1'},employee)).status,200);
 assert.equal((await change(0,'check-in',{shift:'s1',id:'m7'},coord)).status,409);
 assert.equal((await change(1,'check-in',{shift:'s1',id:'m7'},coord)).status,200);
 assert.equal((await data(coord)).attendance.length,2);
 assert.equal((await data(other)).attendance.length,0);
 const incident={id:'i1',shift:'s1',category:'veiligheid',occurred:'2026-01-15T12:00',description:'Fictieve melding',measures:'',location:'',followUp:false};
 assert.equal((await change(2,'incident',incident,employee)).status,200);
 assert.equal((await data(employee)).incidents[0].reporter,'m1');
 assert.equal((await data(other)).incidents.length,0);
 assert.equal((await data(planner)).incidents.length,1);
 assert.equal((await request('planning-export',{kind:'post',shiftId:'s1',postId:'post1',actor:'planner'},employee)).status,403);
 assert.equal((await request('planning-export',{kind:'post',shiftId:'s1',postId:'post1',actor:'employee'},coord)).status,200);
 registry.find(r=>r.id==='employee-1').employee_id='m2';
 assert.equal((await request('planning',undefined,employee)).status,403);
 registry.find(r=>r.id==='coordinator-1').enabled=false;
 assert.equal((await request('planning',undefined,coord)).status,403);
});
test('client renews original identity and refuses use of a replaced identity',async()=>{
 let time=1800000000000,n=0;
 const client=createDemoIdentityClient(async(op,{id})=>({token:id+'-'+(++n),expiresAt:time+900000}),()=>time);
 await client.select('employee-1');
 assert.equal(await client.token('employee-1'),'employee-1-1');
 time+=850000;
 assert.deepEqual(await Promise.all([client.token('employee-1'),client.token('employee-1')]),['employee-1-2','employee-1-2']);
 await client.select('planner');
 await assert.rejects(client.token('employee-1'));
 assert.equal(await client.token('planner'),'planner-3');
 client.clear();await assert.rejects(client.token('planner'));
});
test('reminders at -15, +5 and end +15; night shifts and completed attendance',()=>{
 const state=initialPlanning(),shift=state.shifts[0];shift.date='2027-01-15';shift.start='22:00';shift.end='06:00';shift.overnight=true;
 assert.deepEqual(shiftReminders(state,'m1').map(r=>[r.kind,r.at]),[['check-in-before','2027-01-15T20:45:00.000Z'],['check-in-late','2027-01-15T21:05:00.000Z']]);
 state.attendance.push({shift:'s1',person:'m1',checkIn:'2027-01-15T21:00:00Z'});
 assert.deepEqual(shiftReminders(state,'m1').map(r=>[r.kind,r.at]),[['check-out-late','2027-01-16T05:15:00.000Z']]);
 state.attendance[0].checkOut='2027-01-16T05:00:00Z';assert.deepEqual(shiftReminders(state,'m1'),[]);
});
