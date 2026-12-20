import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeTestLogin} from '../edge/test-login.mjs';
import {seedWorkspace,validateWorkspace} from '../edge/test-workspace.mjs';
const origin='https://barloss94.github.io',u='https://example.test/functions/v1/nvo-cms-test/';
const req=(data,extra={},op='login')=>new Request(u+op,{method:'POST',headers:{origin,'Content-Type':'application/json',...extra},body:JSON.stringify(data)});
const uid='11111111-1111-4111-8111-111111111111';
const env={SUPABASE_URL:'https://example.test',SUPABASE_ANON_KEY:'test'};
const data={email:'info@nvo.academy',password:'fake-password'};
const rows=[{kind:'news',key:'test',demo:true,payload:{title:'Fictief',summary:'Test',date:'2026-12-20',category:'Bedrijfsnieuws',body:'Test',sections:[{title:'Kop',body:'Tekst'}]}},{kind:'project',key:'case',demo:true,payload:{title:'Test',summary:'Test',sector:'bouw-infra',region:'Haarlem',body:'- **Situatie:** A\n- **Inzet:** B\n- **Resultaat (beoogd):** C'}}];
function factory({member=false,limit=true}={}){
 let w=null,s=null;const paths=[],calls=[];
 const database=async(path,o={})=>{calls.push(path);if(path.startsWith('rpc/'))return limit;if(path.startsWith('nvo_cms_members'))return member?[{user_id:uid}]:[];
 if(path.startsWith('nvo_cms_import_staging'))return rows;
 if(path.startsWith('nvo_cms_test_workspaces')){if(o.method==='POST'){w={version:1,drafts:JSON.parse(o.body).drafts};return null;}if(o.method==='PATCH'){const p=JSON.parse(o.body);w={version:p.version,drafts:p.drafts};return [w];}return w?[w]:[];}
 if(path.startsWith('nvo_cms_test_sessions')){if(o.method==='POST'){s=JSON.parse(o.body);return null;}if(o.method==='DELETE'){if(path.includes('token_hash'))s=null;return null;}return s&&path.includes(s.token_hash)?[s]:[];}
 throw Error('Unexpected '+path);};
 const handler=makeTestLogin({env,database,fetcher:async(url)=>{paths.push(String(url));return Response.json({user:{id:uid,email:data.email},access_token:'secret',refresh_token:'secret'});}});
 return {handler,paths,calls};
}
test('test login password only, private seed, opaque test token and no Supabase Auth tokens',async()=>{
 const {handler,paths,calls}=factory(),r=await handler(req(data));assert.equal(r.status,200);const d=await r.json();assert.equal(d.ok,true);assert.match(d.testToken,/^[0-9a-f]{64}$/);assert.equal(d.drafts.length,2);assert.equal(d.drafts[0].demo,true);assert.equal(d.drafts[1].payload.result,'C');assert.ok(!JSON.stringify(d).includes('secret'));assert.deepEqual(paths,['https://example.test/auth/v1/token?grant_type=password']);
 assert.equal((await handler(req({email:'someone@example.invalid',password:'fake-password'}))).status,401);
 assert.equal((await handler(req(data,{origin:'https://other.invalid'}))).status,403);
 assert.ok(calls.every(p=>!p.includes('nvo_cms_entries')&&!p.includes('nvo_cms_releases')));
});
test('workspace persists, prevents stale overwrite, logout revokes, preserves demo label',async()=>{
 const {handler}=factory(),d=await (await handler(req(data))).json();const h={'x-nvo-test-session':d.testToken};
 const drafts=d.drafts.map(x=>({...x,demo:false,payload:{...x.payload,title:'Gewijzigd'}}));
 assert.equal((await handler(req({version:1,drafts},{},'save'))).status,401);
 const saved=await (await handler(req({version:1,drafts},h,'save'))).json();assert.equal(saved.version,2);assert.equal(saved.drafts[0].demo,true);
 assert.equal((await handler(req({version:1,drafts},h,'save'))).status,409);
 const next=await (await handler(req(data))).json();assert.equal(next.drafts[0].payload.title,'Gewijzigd');
 assert.equal((await handler(req({},{'x-nvo-test-session':next.testToken},'logout'))).status,200);assert.equal((await handler(req({version:2,drafts},{'x-nvo-test-session':next.testToken},'save'))).status,401);
});
test('test login closes when production starts, denies production members and limits attempts',async()=>{
 assert.equal((await makeTestLogin({env:{...env,NVO_CMS_ENABLED:'true'}})(req(data))).status,503);
 assert.equal((await factory({limit:false}).handler(req(data))).status,429);
 assert.equal((await factory({member:true}).handler(req(data))).status,403);
});
test('import converter never evaluates source templates, rejects unknown fields',()=>{
 assert.equal(seedWorkspace([{kind:'page-source',payload:{source_astro:'do not execute'}}]).length,0);
 assert.throws(()=>validateWorkspace([{id:'a',kind:'news',status:'Concept',payload:{secret:'x'}}]));
});
