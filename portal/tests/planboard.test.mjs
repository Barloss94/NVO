import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boardDates,movePeriod,todayInNetherlands,coverage,shiftsForDates} from '../../src/lib/portal/planboard.mjs';
import {initialPlanning} from '../../src/lib/portal/planning.mjs';
import {initialDeployment,normalizeDeployment} from '../../src/lib/portal/deployment-functions.mjs';
test('board uses Dutch civil date, Monday week, leap month and New Year navigation',()=>{
 assert.equal(todayInNetherlands(new Date('2027-01-01T23:30:00Z')),'2027-01-02');
 assert.deepEqual(boardDates('2027-01-01','week'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 assert.equal(boardDates('2028-02-20','month').length,29);
 assert.equal(movePeriod('2027-01-31','month',1),'2027-02-01');
 assert.deepEqual(boardDates('2027-03-28','day'),['2027-03-28']);
});
test('coverage never claims full staffing without configured requirements; no double counting of inhuur',()=>{
 const state=initialPlanning(),shift=state.shifts[0];
 assert.deepEqual(coverage(state,shift),{people:5,external:0,configured:false,open:null});
 state.deployment=initialDeployment();normalizeDeployment(state);
 state.deployment.requirements[shift.id]={traffic:7,coordinator:1,planner:0,management:0};
 state.external.push({id:'ex1',shift:shift.id,partnerId:'partner',partner:'Test',name:''});
 const result=coverage(state,shift);assert.equal(result.people,5);assert.equal(result.external,1);assert.equal(result.configured,true);assert.ok(result.open>0);
 const overnight={...shift,id:'later',date:'2027-01-16',start:'22:00',end:'03:00',overnight:true};
 assert.deepEqual(shiftsForDates([overnight,shift],['2027-01-15']).map(s=>s.id),[shift.id]);
});
