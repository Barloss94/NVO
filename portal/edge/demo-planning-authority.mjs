// Only pass an identity returned by verifyDemoIdentity, never client input.
export function hasServiceCoordination(state,identity){
 return !!state?.deployment&&!!identity?.employeeId&&state.shifts.some(s=>s.coordinator===identity.employeeId);
}
export function bindDemoPlanningCommand(identity,command,state){
 if(!identity||!command||typeof command!=='object')throw Error('Geen bevoegdheid.');
 const {id,role}=identity;
 const value=command.value;
 if((role==='planner'&&id==='planner'||role==='admin'&&id==='admin')){
  if(!state?.deployment&&command.kind==='shift'&&value?.coordinator&&!['m7','m8'].includes(value.coordinator))throw Error('Kies een coördinator uit de actieve testrollen.');
  return {...command,actor:'planner',employee:undefined,coordinator:undefined,reviewerId:id};
 }
 const employee=role==='employee'&&/^employee-[1-6]$/.test(id)?'m'+id.slice(-1):role==='coordinator'&&/^coordinator-[12]$/.test(id)?'m'+(6+Number(id.slice(-1))):null;
 if(!employee)throw Error('Geen planningsbevoegdheid.');
 const own=['check-in','check-out'].includes(command.kind);
 if(own&&value?.id!==employee)throw Error('Je kunt uitsluitend jezelf in- of uitchecken.');
 if(own||(state?.deployment?!hasServiceCoordination(state,identity):role==='employee'))return {...command,actor:'employee',employee,coordinator:undefined,reviewerId:undefined};
 return {...command,actor:'coordinator',coordinator:employee,employee:undefined,reviewerId:undefined};
}
