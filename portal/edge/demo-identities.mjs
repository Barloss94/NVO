// Server-side registry only. Not an authentication provider.
// Never authorize a request from a client-supplied identity ID alone.
const entries = [
  ['admin','Hoofdbeheerder','admin'],
  ['planner','Planner','planner'],
  ...Array.from({length:2},(_,i)=>['coordinator-'+(i+1),'Coördinator '+(i+1),'coordinator']),
  ...Array.from({length:6},(_,i)=>['employee-'+(i+1),'Medewerker '+(i+1),'employee'])
];
const identities = Object.freeze(entries.map(([id,label,role])=>Object.freeze({id,label,role,employeeId:role==='employee'?'m'+id.slice(-1):role==='coordinator'?'m'+(6+Number(id.slice(-1))):null})));
export function demoIdentitiesEnabled(env) {
  return env.NVO_PORTAL_TEST_IDENTITIES === 'true'
    && env.NVO_CMS_ENABLED !== 'true'
    && env.NVO_CMS_TEST_DISABLED !== 'true'
    && env.NVO_PORTAL_DEMO_DISABLED !== 'true';
}
export function listDemoIdentities(env) {
  return demoIdentitiesEnabled(env) ? identities : [];
}
export function resolveDemoIdentity(env,id) {
  return listDemoIdentities(env).find(identity=>identity.id===id) ?? null;
}

// The database activates the predefined synthetic identities; a mismatched row grants nothing.
export function registeredDemoIdentity(env,row) {
 const identity=resolveDemoIdentity(env,row?.id);
 return identity&&row.enabled===true&&row.role===identity.role&&row.employee_id===identity.employeeId?identity:null;
}
