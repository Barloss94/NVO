import {attendanceFor,localAttendanceTime} from './planning.mjs';

// Pure reminder calculation; delivery must use a persistent unique key and recheck eligibility.
export function shiftReminders(state,employee){
 const result=[];
 for(const s of state.shifts){
  if(s.status!=='published'||!(s.coordinator===employee||state.assignments.some(a=>a.shift===s.id&&a.employee===employee)))continue;
  const a=attendanceFor(state,s.id,employee);
  const endDate=s.overnight?new Date(Date.parse(s.date+'T00:00:00Z')+86400000).toISOString().slice(0,10):s.date;
  let start,end;
  try{start=Date.parse(localAttendanceTime(s.date+'T'+s.start));end=Date.parse(localAttendanceTime(endDate+'T'+s.end));}catch{continue;}
  for(const [kind,at,eligible] of [['check-in-before',start-900000,!a?.checkIn],['check-in-late',start+300000,!a?.checkIn],['check-out-late',end+900000,!!a?.checkIn&&!a?.checkOut]]){
   if(eligible)result.push({key:JSON.stringify([s.id,employee,kind,at]),shift:s.id,employee,kind,at:new Date(at).toISOString()});
  }
 }
 return result.sort((a,b)=>a.at.localeCompare(b.at));
}
