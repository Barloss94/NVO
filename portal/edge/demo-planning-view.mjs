import {employeeView,validMeeting,shiftPosts} from '../../src/lib/portal/planning.mjs';
import {personnelRequestsView} from '../../src/lib/portal/personnel-requests.mjs';
import {openServicesView} from '../../src/lib/portal/open-services.mjs';
import {deploymentView} from '../../src/lib/portal/deployment-functions.mjs';
import {hasServiceCoordination} from './demo-planning-authority.mjs';
import {workforceView} from '../../src/lib/portal/workforce-workflow.mjs';
// Only accept identities verified by the server.
export function demoPlanningView(state,identity,now=new Date()){
 if(!identity)throw Error('Geen bevoegdheid.');
 if(identity.role==='planner'&&identity.id==='planner'||identity.role==='admin'&&identity.id==='admin')return {...structuredClone(state),...(state.workforce?{workforce:workforceView(state,identity)}:{}),...(state.deployment?{deployment:deploymentView(state,identity,state)}:{}),...(state.openServices?{openServices:openServicesView(state,identity,now)}:{}),...(state.personnelRequests?{personnelRequests:personnelRequestsView(state,identity,state)}:{}),...(state.hours?{hours:{...structuredClone(state.hours),asOf:new Date(now).toISOString()}}:{})};
 const coordinatorIdentity=identity.role==='coordinator'&&/^coordinator-[12]$/.test(identity.id);
 const coordinator=state.deployment?hasServiceCoordination(state,identity):coordinatorIdentity;
 const employee=identity.role==='employee'&&/^employee-[1-6]$/.test(identity.id);
 if(!coordinatorIdentity&&!employee)throw Error('Geen bevoegdheid.');
 const person='m'+(coordinatorIdentity?6+Number(identity.id.slice(-1)):Number(identity.id.slice(-1)));
 const views=employeeView(state,person,coordinator);
 if(coordinator)for(const shift of state.shifts.filter(s=>s.status==='draft'&&(state.workforce||s.staffingDelegated===true)&&s.coordinator===person&&validMeeting(s.meeting)))views.push({shift,project:state.projects.find(p=>p.id===shift.project),assignment:null,posts:shiftPosts(state,shift),documents:[]});
 const shifts=views.map(v=>v.shift);
 const ids=new Set(shifts.map(s=>s.id));
 const projects=[...new Map(views.map(v=>[v.project.id,v.project])).values()];
 const posts=[...new Map(views.flatMap(v=>v.posts).map(p=>[p.id,p])).values()];
 const ownShift=id=>coordinator&&shifts.some(s=>s.id===id&&s.coordinator===person);
 const visible=structuredClone({
 projects,posts,...(state.workforce?{workforce:workforceView(state,identity)}:{}),
 // The same post ID can have different instructions on different services.
 // Return only each service's authorized effective records, never raw templates or overrides.
 shifts:shifts.map(s=>{const visible=views.find(v=>v.shift.id===s.id).posts;return {...s,staffingDelegated:ownShift(s.id)&&s.staffingDelegated===true,staffingPermissionAt:ownShift(s.id)?s.staffingPermissionAt:null,postIds:visible.map(p=>p.id),postSnapshots:visible,postOverrides:[]};}),
 assignments:state.assignments.filter(a=>ids.has(a.shift)&&(a.employee===person||ownShift(a.shift))),
 // The directory and cross-service history are planner-only. The coordinator receives only the service's slots.
 inhuurPartners:[],
 external:(state.external??[]).filter(a=>ownShift(a.shift)),
 attendance:(state.attendance??[]).filter(a=>ids.has(a.shift)&&(a.person===person||ownShift(a.shift))),
 attendanceLog:[],
 staffingProposals:coordinator?(state.staffingProposals??[]).filter(r=>r.requester===person&&ownShift(r.shift)):[],
 incidents:(state.incidents??[]).filter(a=>ids.has(a.shift)&&a.reporter===person)
 });
 return {...visible,...(state.deployment?{deployment:deploymentView(state,identity,visible)}:{}),...(state.openServices?{openServices:openServicesView(state,identity,now)}:{}),...(state.personnelRequests?{personnelRequests:personnelRequestsView(state,identity,visible)}:{})};
}
