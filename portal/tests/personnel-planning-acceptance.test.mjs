import test from 'node:test';
import assert from 'node:assert/strict';
import {initialPlanning} from '../../src/lib/portal/planning.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {packagePortalEdge} from '../../scripts/package-portal-edge.mjs';
import {listDemoIdentities} from '../edge/demo-identities.mjs';
import {notificationFlags} from '../../src/lib/portal/notifications.mjs';
import {hoursSummary} from '../../src/lib/portal/work-hours.mjs';

// One parent session, actual signed identity tokens and API, simulated REST only.
// A single chain must preserve every intermediate decision, including rejected writes.
test('A01–A06: open interest, private coordinator request, leave and consultation, hours, attendance, inbox and rollback',async t=>{
 const {payload,manifest}=await packagePortalEdge();
 assert.deepEqual(await packagePortalEdge(),{payload,manifest});
 assert.ok(payload.files.some(f=>f.name==='notifications.mjs'));
 const directory=await mkdtemp(join(tmpdir(),'nvo-edge-acceptance-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 for(const f of payload.files)await writeFile(join(directory,f.name),f.content);
 // Load the actual flattened candidate handler, not the repository handler.
 const {makeHandler}=await import(pathToFileURL(join(directory,'handler.mjs')).href);
 t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-11T09:00:00Z')});
 const env={...Object.fromEntries(notificationFlags.map(f=>[f,'true'])),SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-test-only-service-key-abcdef012345'};
 const registry=listDemoIdentities(env).map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true}));
 const seed=initialPlanning();seed.shifts[0]={...seed.shifts[0],coordinator:'m7',start:'08:00',end:'16:00'};
 seed.shifts.push({...seed.shifts[0],id:'s2',date:'2027-01-17',start:'06:00',end:'20:00',coordinator:'',status:'draft',postSnapshots:null});
 let row={user_id:'parent',version:1,state:seed},writes=0,member=false,lastSeen=new Date().toISOString();
 const snapshot=structuredClone(row);
 const fetcher=async(url,opts={})=>{
  const u=new URL(url),table=u.pathname.split('/rest/v1/')[1];
  if(table==='nvo_cms_test_sessions'){
   if(u.searchParams.get('last_seen')?.slice(3)>=lastSeen)return Response.json([]);
   if(opts.method==='PATCH')lastSeen=JSON.parse(opts.body).last_seen;
   return Response.json([{user_id:'parent',last_seen:lastSeen}]);
  }
  if(table==='nvo_cms_members')return Response.json(member?[{user_id:'parent'}]:[]);
  if(table==='nvo_portal_demo_identities')return Response.json(registry.filter(r=>r.enabled&&(!u.searchParams.get('id')||u.searchParams.get('id')==='eq.'+r.id)));
  if(table==='rpc/nvo_cms_rate')return Response.json(true);
  if(table==='nvo_portal_demo_planning'){
   assert.equal(u.searchParams.get('user_id'),'eq.parent');
   if(opts.method==='PATCH'){if(u.searchParams.get('version')!=='eq.'+row.version)return Response.json([]);row={...row,...JSON.parse(opts.body)};writes++;}
   return Response.json([row]);
  }
  throw Error('Unexpected '+table);
 };
 const handler=makeHandler(env,fetcher);
 const call=(op,body,token,h=handler,parent='a'.repeat(64))=>h(new Request('https://api.invalid/'+op,{method:'POST',headers:{origin:'https://barloss94.github.io','x-nvo-test-session':parent,...(token?{'x-nvo-demo-identity':token}:{})},...(body?{body:JSON.stringify(body)}:{})}));
 const switchTo=async id=>{const r=await call('demo-identity-switch',{id});assert.equal(r.status,200);return (await r.json()).token;};
 const tokens={};for(const i of registry)tokens[i.id]=await switchTo(i.id);
 const cmd=(who,kind,value,version=row.version)=>call('planning-change',{version,command:{kind,value,actor:'planner',reviewerId:'admin',employee:'m5',coordinator:'m7'}},tokens[who]);
 const ok=async(who,kind,value)=>{const prev=row.version,n=writes,r=await cmd(who,kind,value);assert.equal(r.status,200,JSON.stringify(await r.clone().json()));assert.equal(row.version,prev+1);assert.equal(writes,n+1);return (await r.json()).state;};
 const denied=async(who,kind,value,pattern,version=row.version,status=400)=>{const prev=structuredClone(row),n=writes,r=await cmd(who,kind,value,version);assert.equal(r.status,status,JSON.stringify(await r.clone().json()));if(pattern)assert.match((await r.json()).error,pattern);assert.deepEqual(row,prev);assert.equal(writes,n);};
 const view=async who=>{const r=await call('planning',undefined,tokens[who]);assert.equal(r.status,200);return (await r.json()).state;};
 const notices=async who=>{const r=await call('notifications',undefined,tokens[who]);assert.equal(r.status,200);return (await r.json()).notices;};
 const p='planner',a='admin',c='coordinator-1',other='coordinator-2',m='employee-5',v='employee-6',scope={employee:'m5',shift:'s1'},date='2027-01-15';
 const profile=(id,day,status)=>({id,profile:{weekly:[],exceptions:[{date:day,start:'00:00',end:'24:00',status}]}});
 const legal=(id,employee,shift,extra={})=>({id,employee,shift,classification:'required',demoOnly:true,reason:'Fictieve toets',...extra});
 await ok(a,'hours-contract',{id:'contract-m5',employee:'m5',from:'2027-01-01',through:null,unit:'week',kind:'fixed',minutes:2400,breakPayment:'unpaid',reason:'Fictieve afspraak'});
 await ok(p,'function-requirements',{id:'s1',counts:{traffic:5,coordinator:1}});
 await ok(p,'open-service-visibility',{id:'s1',enabled:true});
 await denied(m,'open-service-interest',{id:'wrong-role',shift:'s1',function:'coordinator'},/niet beschikbaar/);
 await ok(m,'open-service-interest',{id:'interest-m5',shift:'s1',function:'traffic'});
 assert.equal(row.state.assignments.length,4);
 assert.equal((await view(v)).openServices.interests.length,0);
 await ok(m,'workforce-profile',profile('m5',date,'unavailable'));
 await ok(v,'workforce-profile',profile('m6',date,'available'));
 await ok(v,'workforce-vacation-request',{id:'vacation-m6',from:date,to:date});
 await ok(p,'workforce-vacation-review',{id:'vacation-m6',decision:'approve'});
 await ok(p,'workforce-legal-review',legal('legal-m6','m6','s1'));
 const request={id:'extra-crew',shift:'s1',kind:'extra',function:'traffic',count:2,note:'Fictief extra personeel'};
 await denied(other,'personnel-request',request,/eigen lopende/);
 await ok(c,'personnel-request',request);
 const privateView=await view(c);assert.equal(privateView.workforce.profiles.m5,undefined);assert.equal(privateView.workforce.vacations.length,0);assert.equal(privateView.hours,undefined);
 assert.equal((await view(other)).personnelRequests.requests.length,0);
 const review={id:'extra-crew',decision:'approve',employees:['m5','m6'],note:'Interne fictieve selectie'};
 await denied(c,'personnel-review',review,/planner/);
 await denied(p,'personnel-review',review,/juridische/);
 await ok(p,'workforce-legal-review',legal('legal-m5','m5','s1'));
 await denied(p,'personnel-review',review,/overleg/);
 await ok(p,'workforce-consult-external',{id:'phone-m5',...scope,channel:'phone',outcome:'accepted',declared:true});
 assert.ok((await notices(m)).some(n=>n.title==='Overleg geregistreerd'));
 // m5 is eligible now; m6's established leave still rejects the entire two-person decision.
 await denied(p,'personnel-review',review,/Vastgestelde vakantie/);
 await denied(p,'personnel-review',{...review,employees:['m5']},/gewijzigd|Planning/,1,409);
 await ok(p,'personnel-review',{...review,employees:['m5']});
 assert.equal(row.state.assignments.length,5);
 const assigned=row.state.assignments.find(x=>x.employee==='m5');assert.equal(assigned.mode,'pending');
 assert.equal(row.state.openServices.interests[0].status,'selected');
 const coordRequest=(await view(c)).personnelRequests.requests[0];assert.equal(coordRequest.status,'partial');assert.equal(coordRequest.internalNote,undefined);assert.equal(coordRequest.result,undefined);
 await denied(c,'assignment',{id:'unauthorized',shift:'s1',employee:'m6',mode:'fixed',zone:'',postIds:['post2']},/uitsluitend posten/);
 await ok(c,'assignment',{...assigned,mode:'fixed',postIds:['post2']});
 assert.deepEqual((await view(m)).assignments[0].postIds,['post2']);
 await ok(p,'hours-plan-breaks',{id:'s1',employee:'m5',breaks:[{from:date+'T12:00',to:date+'T12:30'}],reason:'Fictieve pauze'});
 // A subject with two assignments in the same week: one regular, one 14-hour draft.
 const date2='2027-01-17';await ok(m,'workforce-profile',profile('m5',date2,'available'));
 await ok(p,'workforce-legal-review',legal('legal-second','m5','s2'));
 await ok(p,'assignment',{id:'second-duty',shift:'s2',employee:'m5',mode:'central',postIds:[],zone:'',functions:{primary:'traffic',additional:[]}});
 await denied(p,'publish',{id:'s2'},/Arbeidstijdencontrole/);
 await ok(p,'hours-plan-breaks',{id:'s2',employee:'m5',breaks:[{from:date2+'T12:00',to:date2+'T14:00'}],reason:'Fictieve pauzes'});
 await ok(p,'publish',{id:'s2'});
 const h=hoursSummary(await view(p),'m5',date,'week',new Date());assert.equal(h.planned,1170);assert.equal(h.total,1170);assert.equal(h.delta,-1230);
 // Every separate module flag must close stored A01–A06 state; production also closes access.
 for(const flag of notificationFlags){const disabled=makeHandler({...env,[flag]:'false'},fetcher);assert.ok([403,503].includes((await call('planning',undefined,tokens[p],disabled)).status),flag);}
 assert.equal((await call('planning',undefined,tokens[p],makeHandler({...env,NVO_CMS_ENABLED:'true'},fetcher))).status,503);
 assert.equal((await call('planning',undefined,tokens[p],handler,'b'.repeat(64))).status,403);
 member=true;assert.equal((await call('planning',undefined,tokens[p])).status,403);member=false;
 // Shift of the clock: sign-in again using the same parent account; do not extend stale identities.
 const advance=async iso=>{t.mock.timers.setTime(Date.parse(iso));lastSeen=new Date().toISOString();for(const id of [p,m,c])tokens[id]=await switchTo(id);};
 await advance('2027-01-15T07:00:00Z');await ok(m,'check-in',{shift:'s1',id:'m5'});await ok(c,'check-in',{shift:'s1',id:'m7'});
 await denied(c,'check-in',{shift:'s1',id:'m5'},/uitsluitend jezelf/);
 await advance('2027-01-15T15:00:00Z');await ok(m,'check-out',{shift:'s1',id:'m5'});await ok(c,'check-out',{shift:'s1',id:'m7'});
 await ok(p,'hours-actual',{id:'s1',employee:'m5',start:date+'T08:00',end:date+'T16:00',breaks:[{from:date+'T12:00',to:date+'T12:30'}],reason:'Fictief bevestigd'});
 const completed=hoursSummary(await view(p),'m5',date,'week',new Date());assert.equal(completed.confirmed,450);assert.equal(completed.planned,720);assert.equal(completed.total,1170);assert.equal(completed.delta,-1230);
 await denied(p,'unassign',{id:assigned.id},/aanwezigheidsregistratie/);
 const own=await notices(m),privateId=own.find(n=>n.title==='Overleg geregistreerd').id;
 assert.ok(own.some(n=>n.title.includes('Dienst')));assert.ok((await notices(c)).some(n=>n.title==='Personeelsverzoek behandeld'));
 const beforeRead=row.version,otherId=(await notices(c))[0].id;
 let r=await call('notifications-read',{version:beforeRead,ids:[privateId,otherId]},tokens[m]);assert.equal(r.status,400);assert.equal(row.version,beforeRead);
 r=await call('notifications-read',{version:beforeRead,ids:[privateId]},tokens[m]);assert.equal(r.status,200);assert.equal(row.version,beforeRead+1);
 assert.ok((await notices(m)).find(n=>n.id===privateId).readAt);assert.equal((await notices(c)).find(n=>n.id===otherId).readAt,null);
 // Simulated pre-upgrade snapshot rollback (not a live DB operation).
 row={...structuredClone(snapshot),version:row.version+1};
 const beforeModule=makeHandler({...env,...Object.fromEntries(notificationFlags.slice(1).map(f=>[f,'false']))},fetcher);
 r=await call('planning',undefined,tokens[p],beforeModule);assert.equal(r.status,200);const restored=(await r.json()).state;assert.equal(restored.workforce,undefined);assert.equal(restored.hours,undefined);assert.deepEqual(restored.assignments.map(x=>x.id),snapshot.state.assignments.map(x=>x.id));
});
