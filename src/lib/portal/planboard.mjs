// Calendar calculations operate on civil Dutch roster dates, not UTC instants.
import {deploymentCounts} from './deployment-functions.mjs';
export const todayInNetherlands=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export const addDays=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export function boardDates(anchor,view){
 const d=new Date(anchor+'T00:00:00Z');
 if(view==='day')return [anchor];
 if(view==='week'){const start=addDays(anchor,-((d.getUTCDay()+6)%7));return Array.from({length:7},(_,i)=>addDays(start,i));}
 const start=anchor.slice(0,7)+'-01';const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();return Array.from({length:end},(_,i)=>addDays(start,i));
}
export function movePeriod(anchor,view,delta){
 if(view==='month'){const d=new Date(anchor+'T00:00:00Z');return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+delta,1)).toISOString().slice(0,10);}
 return addDays(anchor,delta*(view==='week'?7:1));
}
export function coverage(state,shift){
 const count=state.assignments.filter(a=>a.shift===shift.id).length+(shift.coordinator?1:0);
 const external=state.external.filter(a=>a.shift===shift.id).length;
 const result=deploymentCounts(state,shift);
 const open=Object.values(result.counts).reduce((n,c)=>n+c.open,0);
 return {people:count,external,configured:result.configured,open:result.configured?open:null};
}
export function shiftsForDates(shifts,dates){const allowed=new Set(dates);return shifts.filter(s=>allowed.has(s.date)).sort((a,b)=>(a.date+' '+a.start).localeCompare(b.date+' '+b.start)||a.id.localeCompare(b.id));}
