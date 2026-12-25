import test from 'node:test';
import assert from 'node:assert/strict';
import {availabilityForShift,validateAvailability,consultationScope,authorizeAvailability,authorizeVacationChange} from '../../src/lib/portal/workforce-availability.mjs';
const date='2027-01-16'; // Saturday
const shift={id:'s1',date,start:'09:00',end:'17:00',overnight:false};
const profile={weekly:[{day:6,start:'08:00',end:'18:00',status:'available'}],exceptions:[]};
const scope=consultationScope('m1',shift);
const legal={mayRequire:true,mayVoluntarilyAssign:true};
const gate=(patch={})=>authorizeAvailability({employee:'m1',shift,status:'unavailable',legal,...patch});
const record=(patch={})=>({scope,channel:'phone',source:'verified-planner',at:'2027-01-10T12:00:00Z',outcome:'accepted',...patch});
test('recurring windows and dated overrides apply only to the affected minutes',()=>{
 assert.equal(availabilityForShift(profile,shift).status,'available');
 const result=availabilityForShift({...profile,exceptions:[{date,start:'12:00',end:'14:00',status:'unavailable'}]},shift);
 assert.equal(result.status,'unavailable');
 assert.deepEqual(result.segments.map(x=>[x.from,x.to,x.status]),[[540,720,'available'],[720,840,'unavailable'],[840,1020,'available']]);
 assert.equal(availabilityForShift({weekly:[],exceptions:[]},shift).status,'unknown');
});
test('gaps, adjacent windows, midnight, and date-specific availability are separate',()=>{
 const overnight={...shift,start:'22:00',end:'02:00',overnight:true};
 const p={weekly:[{day:6,start:'22:00',end:'24:00',status:'available'},{day:7,start:'00:00',end:'01:00',status:'available'}],exceptions:[]};
 assert.equal(availabilityForShift(p,overnight).status,'unknown');
 p.exceptions.push({date:'2027-01-17',start:'01:00',end:'02:00',status:'consult'});
 assert.equal(availabilityForShift(p,overnight).status,'consult');
 p.exceptions[0].status='available';
 assert.equal(availabilityForShift(p,overnight).status,'available');
});
test('invalid dates, invalid ranges, overlap and forged status rejected',()=>{
 for(const bad of [{date:'2027-02-29',start:'00:00',end:'24:00',status:'available'},{date,start:'18:00',end:'08:00',status:'available'},{date,start:'08:00',end:'09:00',status:'fake'}])assert.throws(()=>validateAvailability({weekly:[],exceptions:[bad]}));
 assert.throws(()=>validateAvailability({weekly:[...profile.weekly,{day:6,start:'17:00',end:'19:00',status:'consult'}],exceptions:[]}),/overlappen/);
});
test('ordinary unavailability requires actual contact; exact scope matters',()=>{
 assert.equal(gate().allowed,false);
 assert.equal(gate({consultation:record()}).code,'agreed');
 assert.equal(gate({consultation:record({scope:{...scope,employee:'m2'}})}).allowed,false);
 assert.equal(gate({consultation:record({scope:{...scope,start:'08:00'}})}).allowed,false);
 assert.equal(gate({consultation:record({scope:{...scope,shift:'s2'}})}).allowed,false);
 assert.equal(gate({status:'unknown'}).allowed,false);
 assert.equal(gate({status:'available'}).code,'normal');
});
test('portal response must be verified employee; phone and physical do not require double confirmation',()=>{
 assert.equal(gate({consultation:record({channel:'portal'})}).allowed,false);
 assert.equal(gate({consultation:record({channel:'portal',source:'verified-employee'})}).allowed,true);
 assert.equal(gate({consultation:record({channel:'in-person'})}).allowed,true);
 assert.equal(gate({consultation:record({outcome:'pending'})}).allowed,false);
});
test('refusal requires lawful compulsory assignment and documented consideration, conditional agreement requires conditions met',()=>{
 const obj=record({outcome:'objected',decisionReason:'Gemotiveerde beslissing',interestsConsidered:true});
 assert.equal(gate({consultation:obj}).code,'after-consultation');
 assert.equal(gate({consultation:obj,legal:{mayRequire:false,mayVoluntarilyAssign:true}}).allowed,false);
 assert.equal(gate({consultation:{...obj,interestsConsidered:false}}).allowed,false);
 assert.equal(gate({consultation:record({outcome:'conditional',conditions:'Andere eindtijd'})}).allowed,false);
 assert.equal(gate({consultation:record({outcome:'conditional',conditions:'Andere eindtijd',conditionsMet:true})}).allowed,true);
});
test('legal stop is not overridable; available is not voluntary acceptance',()=>{
 assert.equal(gate({consultation:record(),legal:{mayRequire:false,mayVoluntarilyAssign:false}}).allowed,false);
 assert.equal(gate({status:'available',legal:{mayRequire:false,mayVoluntarilyAssign:true}}).allowed,false);
 assert.equal(gate({legal:null,consultation:record()}).allowed,false);
});
test('critical attempt requires verified exceptional assessment and does not apply to a vacation',()=>{
 const attempt=record({outcome:'unreachable',businessCritical:true,approvedBy:'management',decisionReason:'Noodzakelijke inzet',alternatives:'Andere inzet niet mogelijk',interestsConsidered:true});
 assert.equal(gate({consultation:attempt}).code,'critical-attempt');
 assert.equal(gate({consultation:{...attempt,approvedBy:'planner'}}).allowed,false);
 assert.equal(gate({consultation:{...attempt,alternatives:''}}).allowed,false);
 assert.equal(gate({consultation:attempt,legal:{mayRequire:false,mayVoluntarilyAssign:true}}).allowed,false);
 assert.equal(gate({consultation:attempt,establishedVacation:true}).code,'vacation');
 assert.equal(gate({consultation:record(),establishedVacation:true}).allowed,false);
});
test('a separate vacation change requires actual contact, weighty reason and compensation handling',()=>{
 const review={employee:'m1',vacationId:'v1',legal:{changePermitted:true},record:{employee:'m1',vacationId:'v1',channel:'phone',source:'verified-planner',at:'2027-01-10T12:00:00Z',outcome:'objected',weightyReason:'Vastgestelde gewichtige reden',interestsConsidered:true,compensation:'compensation-arranged',compensationNote:'Afhandeling vastgelegd'}};
 assert.equal(authorizeVacationChange(review).allowed,true);
 assert.equal(authorizeVacationChange({...review,record:{...review.record,outcome:'unreachable',businessCritical:true,approvedBy:'management'}}).allowed,false);
 assert.equal(authorizeVacationChange({...review,record:{...review.record,compensationNote:''}}).allowed,false);
 assert.equal(authorizeVacationChange({...review,record:{...review.record,weightyReason:''}}).allowed,false);
 assert.equal(authorizeVacationChange({...review,record:{...review.record,vacationId:'v2'}}).allowed,false);
 assert.equal(authorizeVacationChange({...review,legal:null}).allowed,false);
});
