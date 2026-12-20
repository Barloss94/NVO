import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeTestLogin} from '../edge/test-login.mjs';
const origin='https://barloss94.github.io',u='https://example.test/functions/v1/nvo-cms-test/login';
const req=(data,extra={})=>new Request(u,{method:'POST',headers:{origin,'Content-Type':'application/json',...extra},body:JSON.stringify(data)});
test('test login calls only password grant; never emits Auth tokens or sends email',async()=>{
 const paths=[];
 const handler=makeTestLogin({env:{SUPABASE_URL:'https://example.test',SUPABASE_ANON_KEY:'test'},database:async(path)=>path.startsWith('rpc/')?true:[],fetcher:async(url)=>{paths.push(String(url));return Response.json({user:{id:'11111111-1111-4111-8111-111111111111',email:'info@nvo.academy'},access_token:'secret',refresh_token:'secret'});}});
 const r=await handler(req({email:'info@nvo.academy',password:'fake-password'}));assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,role:'demo-admin'});assert.deepEqual(paths,['https://example.test/auth/v1/token?grant_type=password']);
 assert.equal((await handler(req({email:'someone@example.invalid',password:'fake-password'}))).status,401);
 assert.equal((await handler(req({email:'info@nvo.academy',password:'fake-password'},{origin:'https://other.invalid'}))).status,403);
 assert.equal(paths.length,1);
});
test('test login closes when production starts, denies production members and limits attempts',async()=>{
 const env={SUPABASE_URL:'https://example.test',SUPABASE_ANON_KEY:'test'},data={email:'info@nvo.academy',password:'fake-password'};
 assert.equal((await makeTestLogin({env:{...env,NVO_CMS_ENABLED:'true'}})(req(data))).status,503);
 assert.equal((await makeTestLogin({env,database:async()=>false})(req(data))).status,429);
 const handler=makeTestLogin({env,database:async(path)=>path.startsWith('rpc/')?true:[{user_id:'x'}],fetcher:async()=>Response.json({user:{id:'11111111-1111-4111-8111-111111111111',email:'info@nvo.academy'}})});
 assert.equal((await handler(req(data))).status,403);
});
