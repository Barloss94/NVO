import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {makeHandler,readBytes,bearer} from '../edge/handler.mjs';
import {validateWebp} from '../edge/webp.mjs';
const origin='https://nederlandseverkeersondersteuning.nl',url='https://example.test/functions/v1/nvo-cms/';
const req=(path,options={})=>new Request(url+path,{...options,headers:{origin,...options.headers}});
test('disabled edge rejects all requests and rejects GitHub Pages as a real CMS origin',async()=>{const handler=makeHandler({env:{CMS_ORIGIN:origin}});assert.equal((await handler(req('me'))).status,503);assert.throws(()=>makeHandler({env:{CMS_ORIGIN:'https://barloss94.github.io'}}));});
test('session-only CORS; no access via untrusted origin or ordinary Auth token',async()=>{
 const handler=makeHandler({env:{CMS_ORIGIN:origin,NVO_CMS_ENABLED:'true'},database:async()=>true,authOverride:{session:async t=>t==='a'.repeat(64)?{member:{role:'editor'},method:'email',created_at:new Date().toISOString()}:null}});
 assert.equal((await handler(req('me',{headers:{origin:'https://evil.invalid'}}))).status,403);
 assert.equal((await handler(req('me',{headers:{Authorization:'Bearer fake'}}))).status,401);
 const pre=await handler(req('me',{method:'OPTIONS'}));assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),origin);assert.equal(pre.headers.get('access-control-allow-credentials'),null);
 assert.equal((await handler(req('me',{headers:{'x-nvo-session':'a'.repeat(64)}}))).status,200);
 assert.equal((await handler(req('release',{method:'POST',headers:{'x-nvo-session':'a'.repeat(64),'content-type':'application/json'},body:'{}'}))).status,403);
});
test('bounded input, WebP dimensions and exclusion of metadata',async()=>{
 const data=await sharp({create:{width:64,height:32,channels:3,background:'red'}}).webp().toBuffer();assert.deepEqual(validateWebp(data),{width:64,height:32});
 const big=await sharp({create:{width:2000,height:1,channels:3,background:'red'}}).webp().toBuffer();assert.throws(()=>validateWebp(big));assert.throws(()=>validateWebp(new Uint8Array([0,1])));
 await assert.rejects(readBytes(req('x',{method:'POST',body:'1234'}),3));
});
test('edge runner allows only the intended repository, branch and workflow',async()=>{
 const {allowedClaims,AUDIENCE}=await import('../edge/github-oidc.mjs');const now=1700000000;
 const c={iss:'https://token.actions.githubusercontent.com',aud:AUDIENCE,repository:'Barloss94/NVO',repository_id:'1501382124',repository_visibility:'public',runner_environment:'github-hosted',ref:'refs/heads/main',workflow_ref:'Barloss94/NVO/.github/workflows/nvo-cms-release.yml@refs/heads/main',event_name:'schedule',exp:now+300,nbf:now-5,iat:now-5};
 assert.equal(allowedClaims(c,{now}),true);
 for(const x of [{repository_id:'1'},{repository:'Other/NVO'},{ref:'refs/pull/8/merge'},{event_name:'pull_request'},{aud:'other'},{exp:now-1}])assert.equal(allowedClaims({...c,...x},{now}),false);
 const branch={...c,ref:'refs/heads/phase-8-cms',workflow_ref:'Barloss94/NVO/.github/workflows/nvo-cms-release.yml@refs/heads/phase-8-cms',event_name:'push'};
 assert.equal(allowedClaims(branch,{now}),false);assert.equal(allowedClaims(branch,{now,probe:true}),true);
});
test('withdrawal removes all published variants and fails visibly if Storage refuses',async()=>{
 const id='22222222-2222-4222-8222-222222222222',rel='11111111-1111-4111-8111-111111111111';let fail=false;const deleted=[];
 const db=async(path,o={})=>{if(path.startsWith('rpc/'))return true;if(path.startsWith('nvo_cms_releases?select=id'))return [{id:rel}];throw Error(path);};
 const handler=makeHandler({env:{CMS_ORIGIN:origin,NVO_CMS_ENABLED:'true',SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'server-test'},database:db,authOverride:{session:async()=>({user_id:id,member:{role:'admin'},method:'passkey',created_at:new Date().toISOString()})},fetcher:async(url,o)=>{deleted.push(...JSON.parse(o.body).prefixes);return new Response(null,{status:fail?500:200});}});
 const withdraw=()=>handler(req('media/describe',{method:'POST',headers:{'x-nvo-session':'a'.repeat(64),'content-type':'application/json'},body:JSON.stringify({id,alt:'Foto',cleared:false})}));
 assert.equal((await withdraw()).status,200);assert.equal(deleted.length,4);assert.ok(deleted.every(p=>p.startsWith('releases/'+rel+'/'+id+'/')));fail=true;assert.equal((await withdraw()).status,502);
});
