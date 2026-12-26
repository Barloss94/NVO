import {listDemoIdentities} from '../../edge/demo-identities.mjs';
import {notificationFlags} from '../../../src/lib/portal/notifications.mjs';
import {initialPlanning} from '../../../src/lib/portal/planning.mjs';
export const env={...Object.fromEntries(notificationFlags.map(k=>[k,'true'])),NVO_PORTAL_DASHBOARD_TEST:'true',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'unrealistic-test-only-service-key-abcdef012345'};
export const identities=listDemoIdentities(env),byId=id=>identities.find(i=>i.id===id);
export function dashboardFixture(){
 const rows=[],profiles=[],sessions=[],registry=identities.map(i=>({id:i.id,role:i.role,employee_id:i.employeeId,enabled:true}));
 const planning=initialPlanning();planning.shifts[0].coordinator='m7';let planningVersion=1;
 const userFor=token=>token==='a'.repeat(64)?'parent':token==='b'.repeat(64)?'other-parent':null;
 const parents=new Map();
 return {rows,profiles,sessions,registry,planning,fetcher:async(url,opts)=>{
  const u=new URL(url),table=u.pathname.split('/rest/v1/')[1],q=u.searchParams;
  if(table==='nvo_cms_test_sessions'){
   // Resolve hashes in first read; no real user, password or token is used.
   if(!parents.size){for(const token of ['a'.repeat(64),'b'.repeat(64)]){const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');parents.set('eq.'+hash,userFor(token));}}
   const user=parents.get(q.get('token_hash'));return Response.json(user?[{user_id:user,last_seen:new Date(Date.now()-1000).toISOString()}]:[]);
  }
  if(table==='nvo_cms_members'||table==='nvo_portal_demo_uploads')return Response.json([]);
  if(table==='rpc/nvo_cms_rate')return Response.json(true);
  if(table==='nvo_portal_demo_identities')return Response.json(registry.filter(r=>r.enabled&&(!q.get('id')||q.get('id')==='eq.'+r.id)));
  if(table==='nvo_portal_demo_planning'){if(opts.method==='PATCH'){if(q.get('version')!=='eq.'+planningVersion)return Response.json([]);const next=JSON.parse(opts.body);Object.assign(planning,next.state);planningVersion=next.version;}return Response.json([{version:planningVersion,state:planning}]);}
  if(table==='nvo_portal_demo_identity_sessions'){
   const filter=r=>(!q.get('user_id')||q.get('user_id')==='eq.'+r.user_id)&&(!q.get('identity_id')||q.get('identity_id')==='eq.'+r.identity_id)&&(!q.get('id')||q.get('id')==='eq.'+r.id)&&(!q.get('revoked_at')||!r.revoked_at)&&(!q.get('expires_at')||(q.get('expires_at').startsWith('gt.')?r.expires_at>q.get('expires_at').slice(3):r.expires_at<=q.get('expires_at').slice(4)));
   if(opts.method==='POST'){sessions.push(JSON.parse(opts.body));return new Response(null,{status:204});}
   if(opts.method==='DELETE'){for(let i=sessions.length-1;i>=0;i--)if(filter(sessions[i]))sessions.splice(i,1);return new Response(null,{status:204});}
   const matches=sessions.filter(filter);
   if(opts.method==='PATCH')matches.forEach(r=>Object.assign(r,JSON.parse(opts.body)));
   return Response.json(matches);
  }
  if(table==='nvo_portal_demo_profile')return Response.json(profiles.filter(r=>q.get('user_id')==='eq.'+r.user_id));
  if(table==='rpc/nvo_portal_demo_profile_cas'){const p=JSON.parse(opts.body),r=profiles.find(r=>r.user_id===p.p_user_id);if((r?.version??0)!==p.p_version||p.p_plan_version!==null&&p.p_plan_version!==planningVersion)return Response.json(false);if(r){r.version++;r.state=p.p_state;}else profiles.push({user_id:p.p_user_id,version:1,state:p.p_state});return Response.json(true);}
  if(table==='nvo_portal_demo_dashboard'){
   const filter=r=>(!q.get('user_id')||q.get('user_id')==='eq.'+r.user_id)&&(!q.get('identity_id')||q.get('identity_id')==='eq.'+r.identity_id)&&(!q.get('version')||q.get('version')==='eq.'+r.version)&&(!q.get('birthday_opt_in')||r.birthday_opt_in===true);
   if(opts.method==='PATCH'){const matches=rows.filter(filter);matches.forEach(r=>Object.assign(r,JSON.parse(opts.body)));return Response.json(matches);}
   if(opts.method==='POST'){const r=JSON.parse(opts.body);if(rows.some(x=>x.user_id===r.user_id&&x.identity_id===r.identity_id))return new Response('',{status:409});rows.push(r);return new Response(null,{status:204});}
   return Response.json(rows.filter(filter));
  }
  throw Error('Unexpected '+table);
 }};
}
