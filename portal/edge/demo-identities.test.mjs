import test from 'node:test';
import assert from 'node:assert/strict';
import {listDemoIdentities,resolveDemoIdentity} from './demo-identities.mjs';
const enabled={NVO_PORTAL_TEST_IDENTITIES:'true'};
test('exactly ten unique identities with approved roles',()=>{
 const identities=listDemoIdentities(enabled);
 assert.equal(identities.length,10);
 assert.equal(new Set(identities.map(x=>x.id)).size,10);
 for(const [role,count] of Object.entries({admin:1,planner:1,coordinator:2,employee:6}))
   assert.equal(identities.filter(x=>x.role===role).length,count);
});
test('disabled by default and by every production or demo kill switch',()=>{
 for(const env of [{},...['NVO_CMS_ENABLED','NVO_CMS_TEST_DISABLED','NVO_PORTAL_DEMO_DISABLED'].map(key=>({...enabled,[key]:'true'}))]){
   assert.deepEqual(listDemoIdentities(env),[]);
   assert.equal(resolveDemoIdentity(env,'admin'),null);
 }
});
test('unknown identities rejected and registry immutable',()=>{
 assert.equal(resolveDemoIdentity(enabled,'unknown'),null);
 assert.ok(Object.isFrozen(listDemoIdentities(enabled)));
 assert.ok(Object.isFrozen(resolveDemoIdentity(enabled,'admin')));
});
