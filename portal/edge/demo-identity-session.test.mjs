import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {issueDemoIdentity,verifyDemoIdentity} from './demo-identity-session.mjs';
if(!globalThis.crypto) Object.defineProperty(globalThis,'crypto',{value:webcrypto});
const env={NVO_PORTAL_TEST_IDENTITIES:'true',NVO_PORTAL_TEST_SIGNING_SECRET:'test-only-secret-not-for-deployment-123456'};
const parent='a'.repeat(64), other='b'.repeat(64), now=1800000000000;
test('signed identity is bound to parent and role',async()=>{
 const token=await issueDemoIdentity(env,parent,'employee-1',now);
 assert.equal((await verifyDemoIdentity(env,parent,token,now)).role,'employee');
 assert.equal(await verifyDemoIdentity(env,other,token,now),null);
 assert.equal(await verifyDemoIdentity(env,parent,token.replace('employee-1','admin'),now),null);
});
test('expiration and renewal under authenticated parent',async()=>{
 const token=await issueDemoIdentity(env,parent,'planner',now);
 assert.equal(await verifyDemoIdentity(env,parent,token,now+900000),null);
 const renewed=await issueDemoIdentity(env,parent,'planner',now+840000);
 assert.equal((await verifyDemoIdentity(env,parent,renewed,now+900000)).id,'planner');
});
test('production lockout invalidates previously issued tokens',async()=>{
 const token=await issueDemoIdentity(env,parent,'admin',now);
 const disabled={...env,NVO_CMS_ENABLED:'true'};
 assert.equal(await verifyDemoIdentity(disabled,parent,token,now),null);
 await assert.rejects(issueDemoIdentity(disabled,parent,'admin',now));
});
test('missing secret and unknown identities fail closed',async()=>{
 await assert.rejects(issueDemoIdentity({...env,NVO_PORTAL_TEST_SIGNING_SECRET:''},parent,'admin',now));
 await assert.rejects(issueDemoIdentity(env,parent,'unknown',now));
});
