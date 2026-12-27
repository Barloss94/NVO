import {organizationEnabled,organizationActions} from './demo-organization.mjs';
import {initialPlanning} from '../../src/lib/portal/planning.mjs';
import {dashboardOptions,defaultDashboardPreferences,validateDashboardPreferences} from '../../src/lib/portal/dashboard-model.mjs';
import {notificationsEnabled} from '../../src/lib/portal/notifications.mjs';
import {registeredDemoIdentity} from './demo-identities.mjs';
// Completely fictional month/day fixtures; no birth year or real personnel records.
import {birthdayFixtures,birthdayFor,detailsEnabled,staffName} from './demo-profile-details.mjs';
const table='nvo_portal_demo_dashboard';
export const dashboardEnabled=env=>notificationsEnabled(env)&&env.NVO_PORTAL_DASHBOARD_TEST==='true';
const scoped=(user,identity)=>table+'?user_id=eq.'+encodeURIComponent(user)+'&identity_id=eq.'+encodeURIComponent(identity.id);
const dayAt=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(now).slice(5);
function readPrefs(row,identity){
 if(!row)return defaultDashboardPreferences(identity);
 return validateDashboardPreferences(identity,{...row.preferences,birthdayOptIn:row.birthday_opt_in});
}
export async function dashboardOperation({db,env,user,identity,operation,input,now}){
 const options=dashboardOptions(identity),path=scoped(user,identity);
 const own=async()=>{const rows=await db(path+'&select=version,preferences,birthday_opt_in');return rows[0]??null;};
 let row=await own();
 if(operation==='dashboard-save'){
  if(!input||Object.keys(input).sort().join(',')!=='preferences,version'||!Number.isSafeInteger(input.version)||input.version<0)return {status:400,error:'Ongeldige dashboardwijziging.'};
  let prefs;try{prefs=validateDashboardPreferences(identity,input.preferences);}catch(e){return {status:400,error:e.message};}
  if((row?.version??0)!==input.version)return {status:409,error:'Dashboard is gewijzigd op een ander apparaat. Vernieuw eerst.'};
  const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-dashboard:'+user,p_limit:60,p_seconds:3600})});
  if(allowed!==true)return {status:429,error:'Te veel dashboardwijzigingen.'};
  const {birthdayOptIn,...preferences}=prefs,record={version:input.version+1,preferences,birthday_opt_in:birthdayOptIn,updated_at:now.toISOString()};
  if(row){
   const changed=await db(path+'&version=eq.'+input.version,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(record)});
   if(!changed.length)return {status:409,error:'Dashboard is gewijzigd. Vernieuw eerst.'};
  }else{
   try{await db(table,{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({...record,user_id:user,identity_id:identity.id})});}
   catch{return {status:409,error:'Dashboard kon niet worden opgeslagen. Vernieuw eerst.'};}
  }
  row=record;
 }
 let birthdays=[],source=null;
 if(organizationEnabled(env)||options.birthday&&detailsEnabled(env)){const [row]=await db('nvo_portal_demo_profile?user_id=eq.'+encodeURIComponent(user)+'&select=state');source=row?.state??{};}
 const birthday=i=>source?birthdayFor(source,i):birthdayFixtures[i.employeeId];
 if(options.birthday){
  const consent=await db(table+'?user_id=eq.'+encodeURIComponent(user)+'&birthday_opt_in=eq.true&select=identity_id');
  const registry=await db('nvo_portal_demo_identities?enabled=eq.true&select=id,role,employee_id,enabled');
  const ids=new Set(consent.map(r=>r.identity_id));
  const today=dayAt(now);
  birthdays=registry.map(r=>registeredDemoIdentity(env,r)).filter(i=>i?.employeeId&&ids.has(i.id)&&birthday(i)).map(i=>({name:organizationEnabled(env)?staffName(source,i):i.label,date:birthday(i)})).sort((a,b)=>Number(a.date<today)-Number(b.date<today)||a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
 }
 let organization;
 if(organizationEnabled(env)){const [plan]=await db('nvo_portal_demo_planning?user_id=eq.'+encodeURIComponent(user)+'&select=state');const seed=initialPlanning();seed.shifts[0].coordinator='m7';organization=organizationActions(source??{},plan?.state??seed,identity,now);}
 return {status:200,...(organization?{organization}:{}),version:row?.version??0,preferences:readPrefs(row,identity),options,birthdays,ownBirthday:options.birthday?birthday(identity):null};
}
