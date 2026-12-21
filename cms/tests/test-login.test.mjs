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
function factory({member=false,limit=true,mediaRows=[],clock=Date.now}={}){
 let w=null,s=null,uploads=[];const paths=[],calls=[];
 const database=async(path,o={})=>{calls.push(path);if(path.startsWith('rpc/'))return limit;if(path.startsWith('nvo_cms_members'))return member?[{user_id:uid}]:[];
 if(path.startsWith('nvo_cms_import_staging'))return path.includes('kind=eq.media-reference')?mediaRows:rows;
 if(path.startsWith('nvo_cms_demo_releases')||path.startsWith('nvo_cms_demo_live'))return [];
 if(path.startsWith('nvo_cms_test_media')){if(o.method==='POST'){uploads.push(JSON.parse(o.body));return null;}if(o.method==='DELETE'){uploads=uploads.filter(f=>!path.includes('id=eq.'+f.id));return null;}return uploads;}
 if(path.startsWith('nvo_cms_test_workspaces')){if(o.method==='POST'){w={version:1,drafts:JSON.parse(o.body).drafts};return null;}if(o.method==='PATCH'){const p=JSON.parse(o.body);w={version:p.version,drafts:p.drafts};return [w];}return w?[w]:[];}
 if(path.startsWith('nvo_cms_test_sessions')){if(o.method==='POST'){s=JSON.parse(o.body);return null;}if(o.method==='DELETE'){if(path.includes('token_hash'))s=null;return null;}if(o.method==='PATCH'&&s&&path.includes(s.token_hash)){s={...s,...JSON.parse(o.body)};return [s];}return s&&path.includes(s.token_hash)?[s]:[];}
 throw Error('Unexpected '+path);};
 const handler=makeTestLogin({env,database,clock,fetcher:async(url)=>{paths.push(String(url));if(String(url).includes('/storage/v1/object/'))return new Response('test-photo',{headers:{'Content-Type':'image/jpeg'}});return Response.json({user:{id:uid,email:data.email},access_token:'secret',refresh_token:'secret'});}});
 return {handler,paths,calls};
}
test('test login password only, private seed, opaque test token and no Supabase Auth tokens',async()=>{
 const {handler,paths,calls}=factory(),r=await handler(req(data));assert.equal(r.status,200);const d=await r.json();assert.equal(d.ok,true);assert.match(d.testToken,/^[0-9a-f]{64}$/);assert.ok(d.drafts.length>2);assert.equal(d.drafts.filter(x=>x.kind==='legal').length,2);assert.equal(d.drafts[0].demo,true);assert.equal(d.drafts[1].payload.result,'C');assert.ok(!JSON.stringify(d).includes('secret'));assert.deepEqual(paths,['https://example.test/auth/v1/token?grant_type=password']);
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
test('private imported media is allowlisted, associates original album photos without publication clearance',async()=>{
 const {importedMedia,attachImportedPhotos}=await import('../edge/test-workspace.mjs');
 const path='images/team/test.jpg',prefix='8ff8017032bb87e7d355a8888376f8714855d0c8/';
 const r={kind:'media-reference',payload:{path,storage_path:prefix+path,storage_bucket:'nvo-cms-import-media',sha256:'a'.repeat(64),mime:'image/jpeg',bytes:123,uploaded:true}};
 const files=importedMedia([r,{...r,payload:{...r.payload,storage_path:'../sensitive'}},{...r,payload:{...r.payload,storage_bucket:'nvo-cms-private'}}]);
 assert.equal(files.length,1);
 const photos=[{kind:'photo',key:'test',payload:{path:'images/team/test.webp',alt:'Test',album:'team'}}];
 const d=attachImportedPhotos(seedWorkspace(photos),photos,files);assert.equal(d[0].payload.asset,files[0].id);assert.equal(d[0].payload.cleared,false);
 const {handler,paths}=factory({mediaRows:[r]});assert.equal((await handler(req({id:files[0].id},{},'media'))).status,401);const d0=await (await handler(req(data))).json();const h={'x-nvo-test-session':d0.testToken};assert.equal(d0.media.length,1);assert.equal(d0.media[0].storagePath,undefined);assert.equal((await handler(req({id:'invalid'},h,'media'))).status,404);const res=await handler(req({id:files[0].id},h,'media'));assert.equal(res.status,200);assert.equal(await res.text(),'test-photo');assert.equal(paths.at(-1),'https://example.test/storage/v1/object/authenticated/nvo-cms-import-media/'+prefix+path);
});
test('test upload accepts bounded valid static WebP only with isolated session and storage path',async()=>{
 const sharp=(await import('sharp')).default,bytes=await sharp({create:{width:64,height:32,channels:3,background:'red'}}).webp().toBuffer();
 const {handler,paths,calls}=factory(),d=await (await handler(req(data))).json();
 const upload=(body,token,contentType='image/webp')=>new Request(u+'upload',{method:'POST',headers:{origin,'Content-Type':contentType,...(token?{'x-nvo-test-session':token}:{})},body});
 assert.equal((await handler(upload(bytes))).status,401);
 assert.equal((await handler(upload(bytes,d.testToken,'image/png'))).status,415);
 assert.equal((await handler(upload(new Uint8Array([0,1]),d.testToken))).status,400);
 const r=await handler(upload(bytes,d.testToken));assert.equal(r.status,201);const f=await r.json();assert.equal(f.mime,'image/webp');assert.equal(f.bytes,bytes.length);assert.equal(f.storagePath,undefined);
 assert.ok(paths.at(-1).startsWith('https://example.test/storage/v1/object/nvo-cms-test-media/test/'+uid+'/'));
 assert.ok(calls.includes('nvo_cms_test_media'));assert.ok(!calls.some(p=>p.startsWith('nvo_cms_assets')));const h={'x-nvo-test-session':d.testToken};assert.equal((await handler(req({id:'invalid'},h,'remove-media'))).status,404);assert.equal((await handler(req({id:f.id},h,'remove-media'))).status,200);assert.equal((await handler(req({id:f.id},h,'media'))).status,404);
});
test('existing detail references link to existing private files without clearing demonstration status or replacing selections',async()=>{
 const {attachImportedDetailImages}=await import('../edge/test-workspace.mjs');
 const media=[{id:'one',mime:'image/jpeg',path:'images/bouw-infra/tijdelijke-verkeersmaatregelen-binnenstad.jpg'},{id:'two',mime:'image/jpeg',path:'images/team/nvo-verkeersregelaars-duo.jpg'}];
 const records=[{id:'project:case',kind:'project',demo:true,source:true,payload:{sector:'Bouw & Infra'}},{id:'news:voorbereiding',kind:'news',demo:true,source:true,payload:{}},{id:'vacancy:beroepsverkeersregelaar',kind:'vacancy',demo:true,source:true,payload:{}},{id:'news:new',kind:'news',demo:false,source:true,payload:{}},{id:'news:voorbereiding2',kind:'news',demo:true,source:true,payload:{asset:'chosen'}}];
 const mapped=attachImportedDetailImages(records,media);
 assert.deepEqual(mapped.map(d=>d.payload.asset),['one','one','two',undefined,'chosen']);
 assert.equal(mapped[0].demo,true);
});
test('menu status and resume require a valid isolated session and never expose token or storage paths',async()=>{
 const {handler,paths}=factory(),d=await (await handler(req(data))).json(),h={'x-nvo-test-session':d.testToken};
 for(const op of ['session-status','resume'])assert.equal((await handler(req({}, {},op))).status,401);
 const status=await (await handler(req({},h,'session-status'))).json();
 assert.equal(status.role,'demo-admin');assert.ok(Date.parse(status.expiresAt)>Date.now());assert.equal(status.drafts,undefined);
 const resumed=await (await handler(req({},h,'resume'))).json();
 assert.deepEqual(resumed.drafts,d.drafts);assert.equal(resumed.version,d.version);assert.equal(resumed.testToken,undefined);
 assert.equal(paths.length,1); // No second password login or email.
 await handler(req({},h,'logout'));
 for(const op of ['session-status','resume'])assert.equal((await handler(req({},h,op))).status,401);
});

test('demo inactivity expires at 15 minutes; active sessions have an eight-hour absolute maximum',async()=>{
 let now=Date.now();const {handler}=factory({clock:()=>now});
 let d=await (await handler(req(data))).json();let h={'x-nvo-test-session':d.testToken};
 now+=15*60*1000;assert.equal((await handler(req({},h,'session-status'))).status,401);
 d=await (await handler(req(data))).json();h={'x-nvo-test-session':d.testToken};
 const start=now;while(now-start<8*60*60*1000-60_000){now+=60_000;assert.equal((await handler(req({},h,'session-status'))).status,200);}
 now=start+8*60*60*1000;assert.equal((await handler(req({},h,'resume'))).status,401);
});
