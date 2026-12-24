import {employeeView,validMeeting} from '../../src/lib/portal/planning.mjs';
// Only accept identities verified by the server.
export function demoPlanningView(state,identity){
 if(!identity)throw Error('Geen bevoegdheid.');
 if(identity.role==='planner'&&identity.id==='planner'||identity.role==='admin'&&identity.id==='admin')return structuredClone(state);
 const coordinator=identity.role==='coordinator'&&/^coordinator-[12]$/.test(identity.id);
 const employee=identity.role==='employee'&&/^employee-[1-6]$/.test(identity.id);
 if(!coordinator&&!employee)throw Error('Geen bevoegdheid.');
 const person='m'+(coordinator?6+Number(identity.id.slice(-1)):Number(identity.id.slice(-1)));
 const views=employeeView(state,person,coordinator);
 if(coordinator)for(const shift of state.shifts.filter(s=>s.status==='draft'&&s.staffingDelegated===true&&s.coordinator===person&&validMeeting(s.meeting)))views.push({shift,project:state.projects.find(p=>p.id===shift.project),assignment:null,posts:state.posts.filter(p=>p.project===shift.project&&shift.postIds.includes(p.id)),documents:[]});
 const shifts=views.map(v=>v.shift);
 const ids=new Set(shifts.map(s=>s.id));
 const projects=[...new Map(views.map(v=>[v.project.id,v.project])).values()];
 const posts=[...new Map(views.flatMap(v=>v.posts).map(p=>[p.id,p])).values()];
 const ownShift=id=>coordinator&&shifts.some(s=>s.id===id&&s.coordinator===person);
 return structuredClone({
 projects,posts,
 shifts:shifts.map(s=>({...s,staffingDelegated:ownShift(s.id)&&s.staffingDelegated===true,staffingPermissionAt:ownShift(s.id)?s.staffingPermissionAt:null,postIds:posts.filter(p=>s.postIds.includes(p.id)&&views.find(v=>v.shift.id===s.id)?.posts.some(x=>x.id===p.id)).map(p=>p.id)})),
 assignments:state.assignments.filter(a=>ids.has(a.shift)&&(a.employee===person||ownShift(a.shift))),
 external:(state.external??[]).filter(a=>ownShift(a.shift)),
 attendance:(state.attendance??[]).filter(a=>ids.has(a.shift)&&(a.person===person||ownShift(a.shift))),
 attendanceLog:[],
 staffingProposals:coordinator?(state.staffingProposals??[]).filter(r=>r.requester===person&&ownShift(r.shift)):[],
 incidents:(state.incidents??[]).filter(a=>ids.has(a.shift)&&a.reporter===person)
 });
}
