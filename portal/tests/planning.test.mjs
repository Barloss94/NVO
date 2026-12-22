import test from 'node:test';
import assert from 'node:assert/strict';
import {initialPlanning,applyPlanning,employeeView,postScope,linksForPost} from '../../src/lib/portal/planning.mjs';
const go=(state,kind,value,actor='planner',coordinator='m6')=>applyPlanning(state,{kind,value,actor,coordinator});
test('planner creates draft project, post and shift with deferred assignment then releases it',()=>{
 let s=go(initialPlanning(),'project',{id:'p2',name:'Proefbouw',sector:'Bouw & Infra',briefing:'Oefenproject'});
 s=go(s,'post',{id:'p4',project:'p2',name:'Post A',zone:'noord',lat:52.3,lon:4.7,instruction:'Oefenpost'});
 s=go(s,'shift',{id:'s2',project:'p2',date:'2027-01-16',start:'22:00',end:'06:00',overnight:true,coordinator:'m6',briefing:'Oefendienst',postIds:['p4']});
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
