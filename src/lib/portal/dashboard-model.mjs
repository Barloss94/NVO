// B01: widgets/favorites are presentation settings, never authorization.
import {employeeView,localAttendanceTime,attendanceFor} from './planning.mjs';
export const widgetLabels=Object.freeze({
 'next-duty':'Eerstvolgende dienst','open-services':'Open diensten','availability':'Beschikbaarheid en vakantie','functions':'Mijn inzetfuncties','incidents':'Mijn incidentmeldingen','birthdays':'Verjaardagen',
 'requests':'Personeelsverzoeken','hours':'Urenoverzicht'
});
export const shortcutLabels=Object.freeze({
 'duties':'Mijn diensten','availability':'Beschikbaarheid en vakantie','open-services':'Open diensten','functions':'Inzetfuncties','incidents':'Incidentmeldingen',
 'planning':'Planning beheren','requests':'Personeelsverzoeken','hours':'Urenoverzicht','projects':'Projecten en posten','partners':'Inhuurregister'
});
const person=i=>!!i?.employeeId&&/^m[1-8]$/.test(i.employeeId);
const manager=i=>['admin','planner'].includes(i?.role)&&i.id===i.role;
export function dashboardOptions(identity){
 if(person(identity))return {widgets:['next-duty','open-services','availability','functions','incidents','birthdays'],shortcuts:['duties','availability','open-services','functions','incidents'],birthday:true};
 if(manager(identity))return {widgets:[],shortcuts:['planning','projects','requests','open-services','availability','hours','functions','partners'],birthday:false};
 throw Error('Geen bevoegdheid voor dashboard.');
}
export function defaultDashboardPreferences(identity){
 const o=dashboardOptions(identity);
 return {theme:'system',widgets:o.widgets.filter(x=>x!=='birthdays'),favorites:o.shortcuts.slice(0,3),birthdayOptIn:false};
}
const validList=(value,allowed)=>Array.isArray(value)&&value.length<=allowed.length&&new Set(value).size===value.length&&value.every(v=>typeof v==='string'&&allowed.includes(v));
export function validateDashboardPreferences(identity,value){
 const o=dashboardOptions(identity);
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='birthdayOptIn,favorites,theme,widgets'||!['system','light','dark'].includes(value.theme)||!validList(value.widgets,o.widgets)||!validList(value.favorites,o.shortcuts)||typeof value.birthdayOptIn!=='boolean'||(!o.birthday&&value.birthdayOptIn))throw Error('Ongeldige dashboardinstellingen.');
 return {theme:value.theme,widgets:[...value.widgets],favorites:[...value.favorites],birthdayOptIn:value.birthdayOptIn};
}
export function nextOwnDuty(state,identity,now=new Date()){
 if(!person(identity))return null;
 const n=+new Date(now),views=employeeView(state,identity.employeeId,false);
 return views.flatMap(v=>{
  const s=v.shift;
  try{
   const endDate=s.overnight?new Date(Date.parse(s.date+'T00:00:00Z')+86400000).toISOString().slice(0,10):s.date;
   const start=Date.parse(localAttendanceTime(s.date+'T'+s.start)),end=Date.parse(localAttendanceTime(endDate+'T'+s.end));
   if(end<=n||attendanceFor(state,s.id,identity.employeeId)?.checkOut)return [];
   return [{id:s.id,project:v.project.name,date:s.date,start:s.start,end:s.end,overnight:s.overnight,sort:start,active:start<=n&&end>n}];
  }catch{return [];}
 }).sort((a,b)=>a.sort-b.sort||a.id.localeCompare(b.id))[0]??null;
}
