import {registeredDemoIdentity} from './demo-identities.mjs';
import {initialPlanning,normalizePlanning} from '../../src/lib/portal/planning.mjs';
import {shiftReminders} from '../../src/lib/portal/reminders.mjs';
import {notificationsEnabled,NOTIFICATIONS_VERSION,normalizeNotifications,notificationRecipient,duePersonalNotices} from '../../src/lib/portal/notifications.mjs';
import {normalizeWorkforce} from '../../src/lib/portal/workforce-workflow.mjs';
import {normalizeDeployment} from '../../src/lib/portal/deployment-functions.mjs';
import {normalizeOpenServices} from '../../src/lib/portal/open-services.mjs';
import {normalizePersonnelRequests} from '../../src/lib/portal/personnel-requests.mjs';

const ttl=30*86400000;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const sha256=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&a.split('').reduce((different,c,i)=>different|(c.charCodeAt(0)^b.charCodeAt(i)),0)===0;
const allowedHost=host=>['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(host)||/^[a-z0-9-]+\.notify\.windows\.com$/.test(host);
export function validPushEndpoint(value){
 try{const u=new URL(value);return typeof value==='string'&&value.length<=2048&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&allowedHost(u.hostname)&&u.pathname.length>1;}catch{return false;}
}
const base64url=(value,length)=>typeof value==='string'&&value.length===length&&/^[a-zA-Z0-9_-]+$/.test(value);
export const validPushSubscription=s=>validPushEndpoint(s?.endpoint)&&base64url(s?.keys?.p256dh,87)&&base64url(s?.keys?.auth,22);
const identityQuery=id=>'&identity_id=eq.'+encodeURIComponent(id);
const userQuery=user=>'user_id=eq.'+encodeURIComponent(user);
const subTable='nvo_portal_demo_push_subscriptions';
const deliveryTable='nvo_portal_demo_push_deliveries';
const configTable='nvo_portal_demo_push_config';
const seed=()=>{const s=initialPlanning();s.shifts[0].coordinator='m7';return s;};
export const duePushReminders=(state,person,now)=>shiftReminders(state,person).filter(r=>Date.parse(r.at)<=now&&now-Date.parse(r.at)<300000);

export function makeDemoPush(env,db,push){
 const general=notificationsEnabled(env);
 const permitted=identity=>!!identity?.employeeId||general&&!!notificationRecipient(identity);
 const config=async()=>{const [row]=await db(configTable+'?id=eq.1&select=enabled,job_hash,vapid_public,vapid_private');return row;};
 const keys=async row=>{
  if(row.vapid_public&&row.vapid_private)return {publicKey:row.vapid_public,privateKey:row.vapid_private};
  const generated=push.generateVAPIDKeys();
  const updated=await db(configTable+'?id=eq.1&vapid_private=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({vapid_public:generated.publicKey,vapid_private:generated.privateKey})});
  if(updated.length)return generated;
  const fresh=await config();
  if(!fresh?.vapid_public||!fresh?.vapid_private)throw Error('Meldingen niet beschikbaar.');
  return {publicKey:fresh.vapid_public,privateKey:fresh.vapid_private};
 };
 return {
  async operation(operation,user,identity,input,now){
   if(!permitted(identity))return {status:403,error:'Geen bevoegdheid voor pushmeldingen.'};
   const row=await config();
   if(!row?.enabled||!push)return {status:503,error:'Pushmeldingen zijn nog niet beschikbaar.'};
   if(operation==='push-key')return {status:200,publicKey:(await keys(row)).publicKey};
   const endpoint=input?.endpoint;
   if(!validPushEndpoint(endpoint))return {status:400,error:'Ongeldig pushadres.'};
   const endpointHash=await sha256(endpoint);
   const path=subTable+'?'+userQuery(user)+identityQuery(identity.id)+'&endpoint_hash=eq.'+endpointHash;
   if(operation==='push-status'){
    const [existing]=await db(path+'&expires_at=gt.'+encodeURIComponent(now.toISOString())+'&select=endpoint_hash');
    return {status:200,subscribed:!!existing};
   }
   if(operation==='push-test'){
    const [existing]=await db(path+'&expires_at=gt.'+encodeURIComponent(now.toISOString())+'&select=subscription');
    if(!validPushSubscription(existing?.subscription)||existing.subscription.endpoint!==endpoint)return {status:409,error:'Meldingen zijn voor dit apparaat niet actief. Zet ze opnieuw aan.'};
    const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-demo-push-test:'+user,p_limit:3,p_seconds:60})});
    if(allowed!==true)return {status:429,error:'Maximaal drie testmeldingen per minuut.'};
    const vapid=await keys(row),key=await sha256('test:'+crypto.randomUUID());
    try{
     await push.sendNotification(existing.subscription,JSON.stringify({title:general?'NVO proefportaal · testmelding':'NVO proefportaal · '+identity.label,body:general?'Testmelding: pushmeldingen staan aan voor dit testaccount.':'Testmelding: jouw aanwezigheidsmeldingen zijn ingeschakeld. Dit is geen dienstherinnering.',tag:'nvo-'+key.slice(0,24)}),{TTL:60,urgency:'high',topic:key.slice(0,32),timeout:5000,vapidDetails:{subject:'mailto:info@nvo.academy',publicKey:vapid.publicKey,privateKey:vapid.privateKey}});
     return {status:200,accepted:true};
    }catch(error){
     if([404,410].includes(error?.statusCode)){
      await db(path,{method:'DELETE',headers:{Prefer:'return=minimal'}});
      return {status:410,error:'Dit pushabonnement is verlopen. Zet meldingen opnieuw aan.'};
     }
     return {status:503,error:'Testmelding kon niet worden aangeboden. Probeer het later opnieuw.'};
    }
   }
   if(operation==='push-unsubscribe'){await db(path,{method:'DELETE',headers:{Prefer:'return=minimal'}});return {status:200,subscribed:false};}
   if(operation!=='push-subscribe'||!validPushSubscription(input))return {status:400,error:'Ongeldige pushregistratie.'};
   const list=await db(subTable+'?'+userQuery(user)+identityQuery(identity.id)+'&expires_at=gt.'+encodeURIComponent(now.toISOString())+'&select=endpoint_hash&limit=10');
   if(list.length>=10&&!list.some(s=>s.endpoint_hash===endpointHash))return {status:409,error:'Maximaal tien proefapparaten per identiteit.'};
   await db(subTable+'?on_conflict=user_id,identity_id,endpoint_hash',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({user_id:user,identity_id:identity.id,endpoint_hash:endpointHash,subscription:{endpoint,keys:input.keys},expires_at:new Date(+now+ttl).toISOString()})});
   return {status:200,subscribed:true};
  },
  async job(secret,now=new Date()){
   if(!/^[a-f0-9]{64}$/.test(secret||'')||!push)return {status:403,error:'Niet toegestaan.'};
   const row=await config();
   if(!row?.enabled||!equal(await sha256(secret),row.job_hash))return {status:403,error:'Niet toegestaan.'};
   const vapid=await keys(row);
   const subscriptions=await db(subTable+'?expires_at=gt.'+encodeURIComponent(now.toISOString())+'&select=user_id,identity_id,endpoint_hash,subscription,expires_at&order=user_id,identity_id,endpoint_hash&limit=100');
   const registry=await db('nvo_portal_demo_identities?enabled=eq.true&select=id,role,employee_id,enabled');
   const identities=new Map(registry.map(r=>registeredDemoIdentity(env,r)).filter(Boolean).map(i=>[i.id,i]));
   let sent=0,failed=0;
   for(const sub of subscriptions){
    const identity=identities.get(sub.identity_id);
    if(!permitted(identity)||!validPushSubscription(sub.subscription))continue;
    const members=await db('nvo_cms_members?'+userQuery(sub.user_id)+'&select=user_id');
    if(members.length)continue;
    const current=async()=>{
     const [saved]=await db('nvo_portal_demo_planning?'+userQuery(sub.user_id)+'&select=state'),state=normalizePlanning(saved?.state??seed());
     if(general&&state.workforce){
      state.workforce.notificationsVersion=NOTIFICATIONS_VERSION;
      normalizeWorkforce(state,now);
      if(state.deployment){normalizeDeployment(state);if(state.openServices)normalizeOpenServices(state,now);if(state.personnelRequests)normalizePersonnelRequests(state,now);}
      normalizeNotifications(state,now);
     }
     return state;
    };
    const since=row=>{const expires=Date.parse(row?.expires_at??'');return Number.isFinite(expires)?expires-ttl:Infinity;};
    const due=(state,subscription)=>[...(identity.employeeId?duePushReminders(state,identity.employeeId,+now):[]),...(general?duePersonalNotices(state,identity,+now,since(subscription)):[])];
    // Skip known delivery claims as an optimization; the atomic INSERT below
    // remains the authoritative claim across simultaneous jobs.
    const claimedKeys=new Set(general?(await db(deliveryTable+'?'+userQuery(sub.user_id)+identityQuery(identity.id)+'&endpoint_hash=eq.'+sub.endpoint_hash+'&due_at=gte.'+encodeURIComponent(new Date(+now-86400000).toISOString())+'&select=reminder_key&limit=1000')).map(r=>r.reminder_key):[]);
    let personalClaims=0;
    for(const reminder of due(await current(),sub)){
     const personal=reminder.kind==='personal-notice';
     if(personal&&personalClaims>=3)continue;
     const key=await sha256(reminder.key);if(claimedKeys.has(key))continue;
     // Recheck the latest assignment, unread status, registry and subscription revocation.
     if(!due(await current(),sub).some(r=>r.key===reminder.key))continue;
     const [active]=await db('nvo_portal_demo_identities?id=eq.'+identity.id+'&enabled=eq.true&select=id,role,employee_id,enabled');
     if(!registeredDemoIdentity(env,active))continue;
     const subPath=subTable+'?'+userQuery(sub.user_id)+identityQuery(identity.id)+'&endpoint_hash=eq.'+sub.endpoint_hash;
     const [latest]=await db(subPath+'&expires_at=gt.'+encodeURIComponent(now.toISOString())+'&select=subscription,expires_at');
     if(!validPushSubscription(latest?.subscription)||personal&&Date.parse(reminder.at)<since(latest))continue;
     // Persist the claim before sending: no duplicate delivery from concurrent/repeated cron invocations.
     const record={user_id:sub.user_id,identity_id:identity.id,endpoint_hash:sub.endpoint_hash,reminder_key:key,due_at:reminder.at};
     const claimed=await db(deliveryTable+'?on_conflict=user_id,identity_id,endpoint_hash,reminder_key',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify(record)});
     if(!claimed.length)continue;
     if(personal)personalClaims++;
     const path=deliveryTable+'?'+userQuery(sub.user_id)+identityQuery(identity.id)+'&endpoint_hash=eq.'+sub.endpoint_hash+'&reminder_key=eq.'+key;
     const message=personal?'Je hebt een nieuwe persoonlijke melding. Open het proefportaal om deze te bekijken.':reminder.kind==='check-in-before'?'Je dienst begint over 15 minuten. Vergeet niet in te checken.':reminder.kind==='check-in-late'?'Je dienst is begonnen. Je check-in ontbreekt.':'Je dienst is afgelopen. Je check-out ontbreekt.';
     let status='sent';
     try{
      await push.sendNotification(latest.subscription,JSON.stringify({title:general?(personal?'NVO proefportaal · persoonlijke melding':'NVO proefportaal · aanwezigheidsmelding'):'NVO proefportaal · '+identity.label,body:message,tag:'nvo-'+key.slice(0,24)}),{TTL:personal?3600:300,urgency:personal?'normal':'high',topic:key.slice(0,32),timeout:5000,vapidDetails:{subject:'mailto:info@nvo.academy',publicKey:vapid.publicKey,privateKey:vapid.privateKey}});
      sent++;
     }catch(error){
      failed++;status='failed';
      if([404,410].includes(error?.statusCode))await db(subPath,{method:'DELETE',headers:{Prefer:'return=minimal'}});
     }
     await db(path,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status})});
    }
   }
   return {status:200,sent,failed};
  }
 };
}
