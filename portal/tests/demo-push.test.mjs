import test from 'node:test';
import assert from 'node:assert/strict';
import {validPushEndpoint,validPushSubscription,duePushReminders,makeDemoPush,sha256} from '../edge/demo-push.mjs';
import {initialPlanning} from '../../src/lib/portal/planning.mjs';
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/testing',keys:{p256dh:'A'.repeat(87),auth:'A'.repeat(22)}};
const env={NVO_PORTAL_TEST_IDENTITIES:'true'};
const identity={id:'employee-1',employeeId:'m1',label:'Medewerker 1',role:'employee'};
test('only recognised HTTPS push providers and bounded subscription keys',()=>{
 assert.ok(validPushSubscription(subscription));
 for(const endpoint of ['http://fcm.googleapis.com/a','https://localhost/a','https://fcm.googleapis.com.evil.invalid/a','https://evil@fcm.googleapis.com/a','https://fcm.googleapis.com:444/a','https://127.0.0.1/a','https://fcm.googleapis.com/a#x'])assert.equal(validPushEndpoint(endpoint),false);
 assert.equal(validPushSubscription({...subscription,keys:{auth:'bad',p256dh:'bad'}}),false);
});
test('job rechecks attendance, rejects wrong credential, deduplicates sends and honours identity revocation',async()=>{
 const secret='a'.repeat(64),now=new Date('2027-01-15T10:45:30Z');
 const state=initialPlanning(),hash=await sha256(subscription.endpoint);
 let active=true,sends=0,subscribed=true,config={enabled:true,job_hash:await sha256(secret),vapid_public:'public-test',vapid_private:'private-test'};
 const delivered=new Set();
 const row={id:'employee-1',role:'employee',employee_id:'m1',enabled:true};
 const sub={user_id:'parent',identity_id:'employee-1',endpoint_hash:hash,subscription};
 const db=async(path,opts={})=>{
  const table=path.split('?')[0];
  if(table==='nvo_portal_demo_push_config')return [config];
  if(table==='nvo_portal_demo_push_subscriptions')return subscribed?[sub]:[];
  if(table==='nvo_portal_demo_identities')return active?[row]:[];
  if(table==='nvo_cms_members')return [];
  if(table==='nvo_portal_demo_planning')return [{state}];
  if(table==='nvo_portal_demo_push_deliveries'){
   if(opts.method==='PATCH')return null;
   const record=JSON.parse(opts.body);
   if(delivered.has(record.reminder_key))return [];
   delivered.add(record.reminder_key);return [record];
  }
  throw Error('Unexpected '+path);
 };
 const service=makeDemoPush(env,db,{sendNotification:async(s,payload)=>{sends++;assert.equal(s.endpoint,subscription.endpoint);assert.match(JSON.parse(payload).body,/15 minuten/);}});
 assert.equal((await service.job('b'.repeat(64),now)).status,403);
 assert.equal((await service.job(secret,now)).sent,1);
 assert.equal((await service.job(secret,now)).sent,0);
 assert.equal(sends,1);
 const late=new Date('2027-01-15T11:05:30Z');
 state.attendance.push({shift:'s1',person:'m1',checkIn:'2027-01-15T11:00:00Z'});
 assert.equal((await service.job(secret,late)).sent,0);
 state.attendance=[];active=false;
 assert.equal((await service.job(secret,late)).sent,0);
 active=true;subscribed=false;
 assert.equal((await service.job(secret,late)).sent,0);
 assert.equal(sends,1);
 config.enabled=false;
 assert.equal((await service.job(secret,now)).status,403);
});
test('push key operation and registration require scoped employee identity and valid endpoint',async()=>{
 let config={enabled:true,vapid_public:'public-test',vapid_private:'private-test'},registered=null;
 const db=async(path,opts={})=>{
  if(path.startsWith('nvo_portal_demo_push_config'))return [config];
  if(opts.method==='POST'){registered=JSON.parse(opts.body);return null;}
  if(opts.method==='DELETE'){registered=null;return null;}
  return registered?[registered]:[];
 };
 const service=makeDemoPush(env,db,{generateVAPIDKeys:()=>{throw Error('Existing keys must be reused');}});
 const now=new Date('2027-01-15T10:30:00Z');
 assert.equal((await service.operation('push-key','parent',{id:'admin'},null,now)).status,403);
 assert.equal((await service.operation('push-key','parent',identity,null,now)).publicKey,'public-test');
 assert.equal((await service.operation('push-subscribe','parent',identity,{endpoint:'https://localhost/a'},now)).status,400);
 assert.equal((await service.operation('push-subscribe','parent',identity,subscription,now)).subscribed,true);
 assert.equal(registered.identity_id,'employee-1');
 assert.equal((await service.operation('push-status','parent',identity,{endpoint:subscription.endpoint},now)).subscribed,true);
 assert.equal((await service.operation('push-unsubscribe','parent',identity,{endpoint:subscription.endpoint},now)).subscribed,false);
 assert.equal(registered,null);
});
test('background delivery has a five minute grace window and never sends obsolete reminders',()=>{
 const state=initialPlanning();
 const now=Date.parse('2027-01-15T10:45:00Z');
 assert.equal(duePushReminders(state,'m1',now-1).length,0);
 assert.equal(duePushReminders(state,'m1',now).length,1);
 assert.equal(duePushReminders(state,'m1',now+300000).length,0);
});
test('direct push test is limited to the exact registered device and identity, rate limited and never changes planning',async()=>{
 const config={enabled:true,vapid_public:'public-test',vapid_private:'private-test'};
 const now=new Date('2027-01-15T10:30:00Z');
 let existing=true,allowed=true,fail=false,deleted=false,sent=0;
 const hash=await sha256(subscription.endpoint);
 const db=async(path,opts={})=>{
  if(path.startsWith('nvo_portal_demo_push_config'))return [config];
  if(path.startsWith('rpc/nvo_cms_rate')){
   assert.deepEqual(JSON.parse(opts.body),{p_key:'nvo-portal-demo-push-test:parent',p_limit:3,p_seconds:60});
   return allowed;
  }
  assert.ok(path.startsWith('nvo_portal_demo_push_subscriptions?user_id=eq.parent&identity_id=eq.employee-1&endpoint_hash=eq.'+hash));
  if(opts.method==='DELETE'){deleted=true;existing=false;return null;}
  return existing?[{subscription}]:[];
 };
 const service=makeDemoPush(env,db,{sendNotification:async(sub,payload,opts)=>{
  sent++;assert.equal(sub.endpoint,subscription.endpoint);assert.match(JSON.parse(payload).body,/Testmelding/);assert.match(JSON.parse(payload).tag,/^nvo-[a-f0-9]{24}$/);assert.equal(opts.TTL,60);
  if(fail)throw Object.assign(Error('Gone'),{statusCode:410});
 }});
 assert.equal((await service.operation('push-test','parent',{id:'admin'},{endpoint:subscription.endpoint},now)).status,403);
 assert.equal((await service.operation('push-test','parent',identity,{endpoint:'https://localhost/a'},now)).status,400);
 existing=false;assert.equal((await service.operation('push-test','parent',identity,{endpoint:subscription.endpoint},now)).status,409);
 existing=true;allowed=false;assert.equal((await service.operation('push-test','parent',identity,{endpoint:subscription.endpoint},now)).status,429);
 assert.equal(sent,0);
 allowed=true;assert.equal((await service.operation('push-test','parent',identity,{endpoint:subscription.endpoint},now)).accepted,true);
 fail=true;assert.equal((await service.operation('push-test','parent',identity,{endpoint:subscription.endpoint},now)).status,410);
 assert.equal(deleted,true);assert.equal(sent,2);
});
