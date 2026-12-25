import test from 'node:test';
import assert from 'node:assert/strict';
import {initialPlanning,normalizePlanning} from '../../src/lib/portal/planning.mjs';
import {initialWorkforce,normalizeWorkforce} from '../../src/lib/portal/workforce-workflow.mjs';
import {initialDeployment,normalizeDeployment} from '../../src/lib/portal/deployment-functions.mjs';
import {initialOpenServices} from '../../src/lib/portal/open-services.mjs';
import {initialPersonnelRequests,normalizePersonnelRequests} from '../../src/lib/portal/personnel-requests.mjs';
import {initialHours} from '../../src/lib/portal/work-hours.mjs';
import {notificationFlags,notificationsEnabled,noticeMeta,normalizeNotifications,notifyPlanningTransition,notificationView,markNotificationsRead,duePersonalNotices} from '../../src/lib/portal/notifications.mjs';
import {listDemoIdentities} from '../edge/demo-identities.mjs';
import {makeHandler} from '../edge/handler.mjs';
import {makeDemoPush,sha256} from '../edge/demo-push.mjs';
const env={...Object.fromEntries(notificationFlags.map(f=>[f,'true'])),SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-test-only-service-key-abcdef012345'};
const now=new Date('2027-01-15T10:45:30Z');
const at=now.toISOString(),past=new Date(+now-3600000).toISOString();
const identities=listDemoIdentities(env),byId=id=>identities.find(i=>i.id===id);
const seed=()=>{const s=normalizePlanning(initialPlanning());s.shifts[0].coordinator='m7';s.workforce={...initialWorkforce(),notificationsVersion:1};s.deployment=initialDeployment();s.openServices=initialOpenServices();s.personnelRequests=initialPersonnelRequests();s.hours={...initialHours(),complianceVersion:1};return normalizeDeployment(s);};
const notice=(id,recipient,message='Fictieve privé-inhoud',when=past,readAt=null)=>({id,recipient,title:'Fictieve melding',message,at:when,readAt});
test('all ten recipients isolated, batch read validates entire request, read is idempotent',()=>{
 let s=seed();s.workforce.notices=identities.map(i=>notice('private-'+i.id,i.employeeId??i.id));
 for(const i of identities){assert.deepEqual(notificationView(s,i).map(n=>n.id),['private-'+i.id]);}
 const m=byId('employee-1');assert.throws(()=>markNotificationsRead(s,m,['private-employee-1','private-employee-2'],now),/Melding niet gevonden/);assert.equal(s.workforce.notices.find(n=>n.id==='private-employee-1').readAt,null);
 assert.throws(()=>notificationView(s,{id:'employee-1',role:'employee',employeeId:'m2'}),/Geen toegang/);
 s=markNotificationsRead(s,m,['private-employee-1'],now);assert.equal(notificationView(s,m)[0].readAt,at);
 assert.equal(notificationView(markNotificationsRead(s,m,['private-employee-1'],new Date(+now+1000)),m)[0].readAt,at);
 assert.equal(notificationView(s,byId('employee-2'))[0].readAt,null);
 assert.ok(notificationsEnabled(env));assert.equal(notificationsEnabled({...env,NVO_CMS_ENABLED:'true'}),false);assert.equal(notificationsEnabled({...env,NVO_PORTAL_WORK_TIME_TEST:'false'}),false);
});
test('new/cancelled and material own service changes supplement existing A01/A04 without duplicates',()=>{
 const s=seed(),n=structuredClone(s),employee='m1',date=s.shifts[0].date;
 n.assignments=n.assignments.filter(a=>a.employee!==employee);
 notifyPlanningTransition(s,n,now,1);
 assert.ok(n.workforce.notices.some(n=>n.recipient==='m1'&&n.title==='Diensttoewijzing vervallen'));
 assert.equal(n.workforce.notices.filter(n=>n.recipient==='m2').length,0);
 notifyPlanningTransition(s,n,now,1);assert.equal(n.workforce.notices.length,1);
 const changed=structuredClone(s);changed.shifts[0].briefing='Nieuwe fictieve dagbriefing';changed.workforce.notices.push(notice('assigned-s1-m1-12','m1','A01',at));notifyPlanningTransition(s,changed,now,2);
 assert.equal(changed.workforce.notices.filter(n=>n.recipient==='m1').length,1);assert.ok(changed.workforce.notices.some(n=>n.recipient==='m7'&&n.title==='Dienst gewijzigd'));
 const posts=structuredClone(s);posts.shifts[0].postSnapshots[0].instruction='Andere oefeninstructie';notifyPlanningTransition(s,posts,now,3);
 assert.ok(posts.workforce.notices.some(n=>n.recipient==='m1'));assert.ok(posts.workforce.notices.some(n=>n.recipient==='m3'));assert.ok(!posts.workforce.notices.some(n=>n.recipient==='m2'));
 const replacement=structuredClone(n);replacement.workforce.notices=[notice('personnel-replaced-r1','m1','A04',at)];replacement.personnelRequests.requests.push({id:'r1',shift:'s1',target:{employee:'m1'}});notifyPlanningTransition(s,replacement,now,4);assert.equal(replacement.workforce.notices.filter(n=>n.recipient==='m1').length,1);
 const draft=structuredClone(s);draft.shifts[0].status='draft';const publication=structuredClone(s);notifyPlanningTransition(draft,publication,now,5);assert.ok(publication.workforce.notices.some(n=>n.recipient==='m1'&&n.title==='Nieuwe dienst'&&n.message.includes(date)));
});
test('24-hour vacation warning and expired request history use stable timestamps; time-derived open interest status private',()=>{
 const s=seed(),deadline=new Date(+now+12*3600000).toISOString(),received=new Date(+now-13*86400000).toISOString();
 s.workforce.vacations.push({id:'v1',employee:'m1',from:'2027-02-01',to:'2027-02-02',status:'pending',receivedAt:received,deadlineAt:deadline,deadlineDate:'2027-01-15',decidedAt:null,changes:[]});
 normalizeNotifications(s,now);
 const warning=s.workforce.notices.find(n=>n.id==='vacation-deadline-v1');assert.ok(warning);assert.equal(warning.recipient,'planner');assert.equal(Date.parse(warning.at),Date.parse(deadline)-86400000);
 normalizeNotifications(s,new Date(+now+60000));assert.equal(s.workforce.notices.filter(n=>n.id===warning.id).length,1);
 assert.equal(duePersonalNotices(s,byId('planner'),+now).length,1);assert.equal(duePersonalNotices(s,byId('employee-1'),+now).length,0);
 const old=structuredClone(s);old.workforce.notices=[];normalizeWorkforce(old,new Date(Date.parse(deadline)+1000));normalizeNotifications(old,new Date(Date.parse(deadline)+1000));
 assert.ok(old.workforce.notices.some(n=>n.id===warning.id));assert.equal(old.workforce.notices.find(n=>n.id===warning.id).at,warning.at);
 assert.ok(!duePersonalNotices(old,byId('planner'),Date.parse(deadline)+1000).some(n=>n.key.includes(warning.id)));
 s.openServices.interests.push({id:'i1',employee:'m2',status:'closed',closedAt:at,service:{date:'2027-01-15',start:'12:00',end:'22:00',overnight:false}});
 normalizeNotifications(s,now);const closed=notificationView(s,byId('employee-2')).find(n=>n.id==='open-closed-i1');assert.ok(closed);assert.equal(noticeMeta(closed).important,false);
 assert.equal(duePersonalNotices(s,byId('employee-2'),+now).length,0);
});
test('authenticated API: passive polling does not renew session; cross-recipient batch forbidden; cancellation persisted atomically; flag off closed',async()=>{
 const state=seed();state.shifts[0].date=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
 state.workforce.notices=identities.map(i=>notice('private-'+i.id,i.employeeId??i.id));
 let row={state,version:0},sessionWrites=0,planningWrites=0,sessionActive=true;
 const registry=identities.map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true}));
 const fetcher=async(url,opts={})=>{const u=new URL(url),table=u.pathname.split('/rest/v1/')[1];if(table==='nvo_cms_test_sessions'){if(opts.method==='PATCH')sessionWrites++;return Response.json(sessionActive?[{user_id:'parent',last_seen:new Date(Date.now()-1000).toISOString()}]:[]);}
 if(table==='nvo_cms_members')return Response.json([]);if(table==='nvo_portal_demo_identities')return Response.json(registry.filter(r=>r.enabled&&(!u.searchParams.get('id')||u.searchParams.get('id')==='eq.'+r.id)));if(table==='rpc/nvo_cms_rate')return Response.json(true);if(table==='nvo_portal_demo_planning'){if(opts.method==='PATCH'){if(u.searchParams.get('version')!=='eq.'+row.version)return Response.json([]);row=JSON.parse(opts.body);planningWrites++;return Response.json([row]);}return Response.json([row]);}throw Error('Unexpected '+table);};
 const handler=makeHandler(env,fetcher);
 const request=(op,body,token,h=handler)=>h(new Request('https://api.invalid/'+op,{method:'POST',headers:{origin:'https://barloss94.github.io','x-nvo-test-session':'a'.repeat(64),...(token?{'x-nvo-demo-identity':token}:{})},...(body?{body:JSON.stringify(body)}:{})}));
 const tokens={};for(const i of identities){const r=await request('demo-identity-switch',{id:i.id});assert.equal(r.status,200);tokens[i.id]=(await r.json()).token;}
 const writes=sessionWrites;
 for(const i of identities){const r=await request('notifications',undefined,tokens[i.id]);assert.equal(r.status,200);const d=await r.json();assert.deepEqual(d.notices.map(n=>n.id),['private-'+i.id]);assert.equal(d.state,undefined);assert.equal(d.version,0);}
 assert.equal(sessionWrites,writes);assert.equal(planningWrites,0);
 let r=await request('notifications-read',{version:0,ids:['private-employee-1','private-employee-2']},tokens['employee-1']);assert.equal(r.status,400);assert.equal(row.version,0);
 r=await request('notifications-read',{version:0,ids:['private-employee-1']},tokens['employee-1']);assert.equal(r.status,200);const d=await r.json();assert.ok(d.notices[0].readAt);assert.equal(d.previousVersion,0);assert.equal(d.version,1);assert.equal(d.state,undefined);assert.equal(row.state.workforce.notices.find(n=>n.id==='private-employee-2').readAt,null);
 assert.equal((await request('notifications-read',{version:0,ids:['private-employee-1']},tokens['employee-1'])).status,409);
 r=await request('planning-change',{version:1,command:{kind:'unassign',value:{id:'a1'}}},tokens.planner);assert.equal(r.status,200,JSON.stringify(await r.clone().json()));assert.equal(row.version,2);assert.ok(row.state.workforce.notices.some(n=>n.recipient==='m1'&&n.title==='Diensttoewijzing vervallen'));assert.equal(row.state.assignments.some(a=>a.id==='a1'),false);
 const disabled=makeHandler({...env,NVO_PORTAL_NOTIFICATIONS_TEST:'false'},fetcher);assert.equal((await request('planning',undefined,tokens.planner,disabled)).status,503);assert.equal((await request('notifications',undefined,tokens.planner,disabled)).status,404);
 const other=await request('notifications',undefined);assert.equal(other.status,403);
 sessionActive=false;assert.equal((await request('notifications',undefined,tokens.planner)).status,401);
});
test('personal push reuses opt-in delivery claims, respects read/revocation/subscription date and contains no private data',async()=>{
 const state=seed(),secret='a'.repeat(64),subscribedAt=new Date(+now-2*3600000),expires_at=new Date(+subscribedAt+30*86400000).toISOString();
 state.workforce.notices=[notice('assigned-s1-m1-2','m1','GEHEIM medewerker'),notice('consult-dispute-x','admin','GEHEIM directie'),notice('open-interest-x','planner','GEHEIM interesse'),notice('vacation-review-x','m1','GEHEIM gelezen',past,at),notice('assigned-s1-m1-old','m1','GEHEIM oud',new Date(+now-3*3600000).toISOString())];
 const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/testing',keys:{p256dh:'A'.repeat(87),auth:'A'.repeat(22)}};
 const hash=await sha256(subscription.endpoint),subs=['employee-1','admin','planner'].map(identity_id=>({user_id:'parent',identity_id,endpoint_hash:hash,subscription,expires_at}));
 const registry=identities.map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true})),claims=[],sent=[];
 let revoked=false;
 const config={enabled:true,job_hash:await sha256(secret),vapid_public:'public-test',vapid_private:'private-test'};
 const of=(path,key)=>new URL('https://db.invalid/'+path).searchParams.get(key)?.replace(/^eq\./,'');
 const db=async(path,opts={})=>{
  const table=path.split('?')[0];if(table==='nvo_portal_demo_push_config')return [config];
  if(table==='nvo_portal_demo_identities')return registry.filter(r=>(!of(path,'id')||of(path,'id')===r.id)&&!(revoked&&r.id==='admin'));
  if(table==='nvo_cms_members')return [];
  if(table==='nvo_portal_demo_planning')return [{state}];
  if(table==='nvo_portal_demo_push_subscriptions')return subs.filter(s=>!of(path,'identity_id')||s.identity_id===of(path,'identity_id'));
  if(table==='nvo_portal_demo_push_deliveries'){
   if(opts.method==='PATCH')return null;
   if(opts.method==='POST'){const r=JSON.parse(opts.body);if(claims.some(c=>c.identity_id===r.identity_id&&c.reminder_key===r.reminder_key))return [];claims.push(r);return [r];}
   return claims.filter(c=>c.identity_id===of(path,'identity_id'));
  }
  throw Error('Unexpected '+path);
 };
 const service=makeDemoPush(env,db,{sendNotification:async(s,payload,opts)=>{sent.push({payload:JSON.parse(payload),opts});}});
 assert.equal((await service.operation('push-key','parent',byId('planner'),null,now)).publicKey,'public-test');
 assert.equal((await service.job(secret,now)).sent,3); // employee reminder + employee & admin personal notices
 const personal=sent.filter(s=>s.payload.title.includes('persoonlijke'));assert.equal(personal.length,2);
 for(const p of personal){assert.match(p.payload.body,/persoonlijke melding/);assert.doesNotMatch(JSON.stringify(p.payload),/GEHEIM|Medewerker 1|Hoofdbeheerder|planner/i);assert.equal(p.opts.TTL,3600);}
 assert.ok(sent.some(p=>/15 minuten/.test(p.payload.body)));
 assert.equal((await service.job(secret,now)).sent,0);assert.equal(claims.length,3);
 state.workforce.notices.push(notice('consult-dispute-y','admin','GEHEIM nieuwe',at));revoked=true;assert.equal((await service.job(secret,now)).sent,0);
 const disabled=makeDemoPush({...env,NVO_PORTAL_NOTIFICATIONS_TEST:'false'},db,{sendNotification:async()=>{throw Error('Unexpected delivery');}});assert.equal((await disabled.operation('push-key','parent',byId('planner'),null,now)).status,403);
});
