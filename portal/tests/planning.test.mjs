import test from 'node:test';
import assert from 'node:assert/strict';
import {initialPlanning,applyPlanning,employeeView,postScope,linksForPost,normalizePlanning} from '../../src/lib/portal/planning.mjs';
const go=(state,kind,value,actor='planner',coordinator='m6')=>applyPlanning(state,{kind,value,actor,coordinator});
test('planner creates draft project, post and shift with deferred assignment then releases it',()=>{
 let s=go(initialPlanning(),'project',{id:'p2',name:'Proefbouw',sector:'Bouw & Infra',briefing:'Oefenproject'});
 s=go(s,'post',{id:'p4',project:'p2',name:'Post A',zone:'noord',lat:52.3,lon:4.7,instruction:'Oefenpost'});
 s=go(s,'shift',{id:'s2',project:'p2',date:'2027-01-16',start:'22:00',end:'06:00',overnight:true,coordinator:'m6',meeting:{name:'Meldpunt',lat:52.3,lon:4.7,instruction:'Meld je hier.'},briefing:'Oefendienst',postIds:['p4']});
 s=go(s,'assignment',{id:'a5',shift:'s2',employee:'m5',mode:'pending',postIds:[],zone:''});
 assert.equal(employeeView(s,'m5').length,0);
 s=go(s,'publish',{id:'s2'});
 assert.equal(employeeView(s,'m5')[0].posts.length,0);
 assert.throws(()=>go(s,'assignment',{...s.assignments.at(-1),mode:'fixed',postIds:['post1']},'coordinator'));
 assert.throws(()=>go(s,'assignment',{...s.assignments.at(-1),mode:'fixed',postIds:['p4']},'coordinator','m1'));
 s=go(s,'assignment',{...s.assignments.at(-1),mode:'fixed',postIds:['p4']},'coordinator');
 assert.equal(employeeView(s,'m5')[0].documents.at(-1).id,'instruction-p4');
 assert.equal(employeeView(s,'m5')[0].posts[0].name,'Post A');
});
test('flex keeps all instructions after active post selected, restricted flex never sees other zone',()=>{
 let s=initialPlanning();
 const before=s.assignments.find(a=>a.id==='a3');
 s=go(s,'assignment',{...before,postIds:['post1']},'coordinator');
 assert.equal(employeeView(s,'m3')[0].posts.length,3);
 assert.equal(postScope(s,s.assignments.find(a=>a.id==='a4')).length,2);
 assert.throws(()=>go(s,'assignment',{...s.assignments.find(a=>a.id==='a4'),postIds:['post3']},'coordinator'));
 assert.equal(employeeView(s,'m1')[0].posts.length,1);
 assert.equal(employeeView(s,'m5').length,0);
 assert.equal(employeeView(s,'m6')[0].posts.length,3);
});
test('wrong actor, invalid date, foreign post, duplicate assignment rejected',()=>{
 const s=initialPlanning();
 assert.throws(()=>go(s,'publish',{id:'s1'},'employee'));
 assert.throws(()=>go(s,'shift',{...s.shifts[0],date:'2027-02-31'}));
 assert.throws(()=>go(s,'shift',{...s.shifts[0],postIds:['post2']}));
 assert.throws(()=>go(s,'assignment',{...s.assignments[0],id:'duplicate'}));
 assert.throws(()=>go(s,'post',{...s.posts[0],lat:NaN}));
});
test('navigation uses selected post, no origin and no failed Flitsmeister option',()=>{
 const s=initialPlanning();const a=linksForPost(s.posts[0]),b=linksForPost(s.posts[1]);
 for(const key of ['google','apple','geo','waze']){assert.notEqual(a[key],b[key]);assert.ok(decodeURIComponent(a[key]).includes(a.coordinates));assert.ok(!a[key].includes('origin='));}
 assert.ok(!Object.hasOwn(a,'flitsmeister'));
});
import {makeHandler} from '../edge/handler.mjs';
test('planning API requires existing demo session, persists per user and rejects stale versions',async()=>{
 let saved=null;
 const user='11111111-1111-4111-8111-111111111111',session={user_id:user,last_seen:new Date().toISOString()};
 const handler=makeHandler({SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake'},async (url,opts)=>{
  assert.ok(url.startsWith('https://test.invalid/rest/v1/'));
  const u=new URL(url),path=u.pathname.split('/rest/v1/')[1];
  if(path==='nvo_cms_test_sessions')return Response.json([session]);
  if(path==='nvo_cms_members')return Response.json([]);
  if(path==='rpc/nvo_cms_rate')return Response.json(true);
  assert.equal(path,'nvo_portal_demo_planning');
  if(opts.method==='POST'){saved=JSON.parse(opts.body);assert.equal(saved.user_id,user);return new Response(null,{status:204});}
  assert.equal(u.searchParams.get('user_id'),'eq.'+user);
  if(opts.method==='PATCH'){assert.equal(u.searchParams.get('version'),'eq.'+saved.version);saved={...saved,...JSON.parse(opts.body)};return Response.json([saved]);}
  return Response.json(saved?[saved]:[]);
 });
 const request=(path,body,token='a'.repeat(64))=>handler(new Request('https://test.invalid/'+path,{method:'POST',headers:{origin:'https://barloss94.github.io','x-nvo-test-session':token,'content-type':'application/json'},body:body?JSON.stringify(body):undefined}));
 assert.equal((await request('planning',undefined,'bad')).status,401);
 let result=await (await request('planning')).json();assert.equal(result.version,0);
 const command={kind:'project',actor:'planner',value:{id:'p-test',name:'Fictief',sector:'Bouw & Infra',briefing:''}};
 assert.equal((await request('planning-change',{version:0,command})).status,200);
 assert.equal((await request('planning-change',{version:0,command})).status,409);
 result=await (await request('planning')).json();assert.equal(result.version,1);assert.equal(result.state.projects.at(-1).name,'Fictief');
 assert.equal((await request('planning-change',{version:1,command:{...command,value:{...command.value,name:'Fictief gewijzigd'}}})).status,200);
 assert.equal(saved.version,2);
});
test('overlapping shifts including overnight cannot double-book a coordinator',()=>{
 const s=initialPlanning();
 assert.throws(()=>go(s,'shift',{...s.shifts[0],id:'another',start:'21:00',end:'02:00',overnight:true}));
});
test('central duty needs meeting and instruction, but no post or coordinator',()=>{
 const base=initialPlanning(),meeting={name:'Testlocatie',lat:52.4,lon:4.8,instruction:'Melden bij het testpunt.'};
 const v={id:'central1',project:'p1',date:'2027-01-18',start:'08:00',end:'16:00',overnight:false,coordinator:'',briefing:'',postIds:[],meeting};
 assert.throws(()=>go(base,'shift',{...v,meeting:null}));
 assert.throws(()=>go(base,'shift',{...v,meeting:{...meeting,instruction:'  '}}));
 assert.throws(()=>go(base,'shift',{...v,coordinator:'m6'}));
 let s=go(base,'shift',v);
 s=go(s,'assignment',{id:'central-a',shift:v.id,employee:'m5',mode:'central',postIds:[],zone:''});
 assert.throws(()=>go(s,'assignment',{id:'pending-a',shift:v.id,employee:'m4',mode:'pending',postIds:[],zone:''}));
 s=go(s,'publish',{id:v.id});
 const view=employeeView(s,'m5')[0];
 assert.equal(view.shift.coordinator,'');
 assert.equal(view.shift.meeting.name,'Testlocatie');
 assert.equal(view.posts.length,0);
 assert.ok(!view.documents.some(d=>d.id==='shift-'+v.id));
 assert.doesNotThrow(()=>go(s,'shift',{...v,coordinator:'m6',coordinatorException:true}));
 assert.doesNotThrow(()=>go(s,'shift',{...v,id:'central2',date:'2027-01-19'}));
});
test('existing free-form shifts require explicit meeting before publication, seed survives',()=>{
 let s=initialPlanning();delete s.shifts[0].meeting;
 const v={...s.shifts[0],id:'legacy',date:'2027-01-20'};
 s.shifts.push(v);
 s=normalizePlanning(s);
 assert.equal(s.shifts[0].status,'published');
 assert.equal(s.shifts[1].status,'draft');
 assert.throws(()=>go(s,'publish',{id:'legacy'}));
});
test('deferred assignment needs coordinator; ordinary posts do not',()=>{
 const s=initialPlanning();
 const v={...s.shifts[0],id:'optional-coord',date:'2027-01-20',coordinator:''};
 let next=go(s,'shift',v);
 assert.throws(()=>go(next,'assignment',{id:'pending',shift:v.id,employee:'m5',mode:'pending',postIds:[],zone:''}));
 next=go(next,'assignment',{id:'fixed',shift:v.id,employee:'m5',mode:'fixed',postIds:['post1'],zone:''});
 assert.equal(next.assignments.at(-1).mode,'fixed');
});
import {instructionExport} from '../../src/lib/portal/planning.mjs';
test('export scope: planner project/duty/package; coordinator own post and flex only',()=>{
 const s=initialPlanning(),base={actor:'planner',shiftId:'s1',projectId:'p1'};
 for(const kind of ['project','dienst','pakket'])assert.ok(instructionExport(s,{...base,kind}).blocks.length);
 const co={...base,actor:'coordinator',coordinator:'m6'};
 for(const kind of ['project','dienst','pakket'])assert.throws(()=>instructionExport(s,{...co,kind}));
 const post=instructionExport(s,{...co,kind:'post',postId:'post2'});
 assert.equal(post.blocks.length,1);assert.equal(post.blocks[0].location.name,'02 – Parkeerterrein');assert.ok(!JSON.stringify(post).includes('Oefenmedewerker'));
 assert.equal(instructionExport(s,{...co,kind:'flex'}).blocks.length,3);
 assert.throws(()=>instructionExport(s,{...co,kind:'flex',coordinator:'m1'}));
 assert.throws(()=>instructionExport(s,{...co,kind:'post',postId:'wrong'}));
});
test('PDF contains actual PDF bytes and link targets using the chosen coordinates',async()=>{
 const {makeInstructionPdf}=await import('../../src/lib/portal/instruction-pdf.mjs');
 const document=instructionExport(initialPlanning(),{actor:'planner',kind:'pakket',shiftId:'s1'});
 const pdf=await makeInstructionPdf({version:1,document},'https://barloss94.github.io/NVO/navigeren/');
 const output=pdf.output();
 assert.ok(output.startsWith('%PDF-'));assert.ok(output.includes('navigeren/#52.38932,4.65163'));
 assert.ok(output.includes('/Subtype /Image'));assert.ok(!output.includes('flitsmeister'));
});

test('employee check-in uses server clock and independent coordinator end time',()=>{
 const at=new Date('2027-01-15T11:50:00Z'),end=new Date('2027-01-15T21:08:00Z');
 const command={kind:'check-in',actor:'employee',employee:'m1',value:{id:'m1',shift:'s1',localTime:'2027-01-15T10:00'}};
 assert.throws(()=>applyPlanning(initialPlanning(),{...command,employee:'m2'},at));
 assert.throws(()=>applyPlanning(initialPlanning(),{...command,kind:'check-out'},at));
 let s=applyPlanning(initialPlanning(),command,at);
 assert.equal(s.attendance[0].checkIn,at.toISOString());
 assert.throws(()=>applyPlanning(s,command,at));
 s=applyPlanning(s,{...command,kind:'check-out'},end);
 assert.throws(()=>applyPlanning(s,{...command,kind:'check-out'},end));
 const ending={kind:'attendance',actor:'coordinator',coordinator:'m6',value:{id:'m1',shift:'s1',field:'recordedEnd',localTime:'2027-01-15T22:00'}};
 assert.throws(()=>applyPlanning(s,{...ending,coordinator:'m5'},end));
 s=applyPlanning(s,ending,end);
 assert.equal(s.attendance[0].checkOut,end.toISOString());assert.equal(s.attendance[0].recordedEnd,'2027-01-15T21:00:00.000Z');
 assert.throws(()=>applyPlanning(s,ending,end));
 assert.throws(()=>go(s,'unassign',{id:'a1'}));
 s=applyPlanning(s,{...ending,value:{...ending.value,localTime:'2027-01-15T22:02',reason:'Correctie oefening'}},end);
 assert.equal(s.attendanceLog.at(-1).before.recordedEnd,'2027-01-15T21:00:00.000Z');
 assert.equal(s.attendanceLog.at(-1).reason,'Correctie oefening');
});
test('external slot requires planner; coordinator must register a name and arrival before end',()=>{
 const at=new Date('2027-01-15T21:00:00Z');
 const partner={kind:'external-partner',actor:'planner',value:{id:'partner1',name:'Proefpartner',active:true}};
 const slot={kind:'external',actor:'planner',value:{id:'ext1',shift:'s1',partnerId:'partner1',count:1}};
 assert.throws(()=>applyPlanning(initialPlanning(),{...slot,actor:'coordinator'},at));
 let s=applyPlanning(applyPlanning(initialPlanning(),partner,at),slot,at);
 const cmd={kind:'attendance',actor:'coordinator',coordinator:'m6',value:{id:'ext1',shift:'s1',field:'recordedStart',localTime:'2027-01-15T12:00',name:'Fictieve medewerker'}};
 assert.throws(()=>applyPlanning(s,{...cmd,value:{...cmd.value,name:''}},at));
 assert.throws(()=>applyPlanning(s,{...cmd,value:{...cmd.value,field:'recordedEnd'}},at));
 s=applyPlanning(s,cmd,at);
 assert.equal(s.external[0].name,'Fictieve medewerker');
 s=applyPlanning(s,{...cmd,value:{...cmd.value,field:'recordedEnd',now:true}},at);
 assert.equal(s.attendance[0].recordedEnd,at.toISOString());
 assert.throws(()=>applyPlanning(s,{kind:'external-remove',actor:'planner',value:slot.value},at));
});
