import test from 'node:test';
import assert from 'node:assert/strict';
import {demoReleaseEnvironment} from './demo-release-config.mjs';
import {notificationFlags,notificationsEnabled} from '../../src/lib/portal/notifications.mjs';
import {detailsEnabled} from './demo-profile-details.mjs';
import {profileEnabled} from './demo-profile.mjs';
import {dashboardEnabled} from './demo-dashboard.mjs';
import {demoIdentitiesEnabled} from './demo-identities.mjs';
import {makeHandler} from './handler.mjs';
import {packagePortalEdge} from '../../scripts/package-portal-edge.mjs';
const noNetwork=()=>{throw Error('Closed portal attempted DB access');};
const request=op=>new Request('https://api.invalid/'+op,{method:'POST',headers:{origin:'https://barloss94.github.io'}});
test('approved server-only preset is reversible by every explicit flag and all production kill switches',async()=>{
 const runtime={SUPABASE_URL:'https://db.invalid',NVO_PORTAL_SCAN_MODE:'scanner'};
 const active=demoReleaseEnvironment(runtime);
 assert.equal(active.SUPABASE_URL,runtime.SUPABASE_URL);assert.equal(active.NVO_PORTAL_SCAN_MODE,'scanner');assert.ok(notificationsEnabled(active));assert.ok(demoIdentitiesEnabled(active));assert.ok(dashboardEnabled(active));assert.ok(profileEnabled(active));assert.ok(detailsEnabled(active));assert.equal(detailsEnabled(demoReleaseEnvironment({...runtime,NVO_PORTAL_PROFILE_DETAILS_TEST:'false'})),false);assert.equal(profileEnabled(demoReleaseEnvironment({...runtime,NVO_PORTAL_PROFILE_TEST:'false'})),false);assert.equal(dashboardEnabled(demoReleaseEnvironment({...runtime,NVO_PORTAL_DASHBOARD_TEST:'false'})),false);
 for(const flag of notificationFlags)assert.equal(notificationsEnabled(demoReleaseEnvironment({...runtime,[flag]:'false'})),false,flag);
 for(const flag of ['NVO_CMS_ENABLED','NVO_CMS_TEST_DISABLED','NVO_PORTAL_DEMO_DISABLED']){
  const closed=demoReleaseEnvironment({...runtime,[flag]:'true'});assert.equal(demoIdentitiesEnabled(closed),false);assert.equal(notificationsEnabled(closed),false);assert.equal(dashboardEnabled(closed),false);assert.equal(profileEnabled(closed),false);assert.equal(detailsEnabled(closed),false);
  assert.equal((await makeHandler(closed,noNetwork)(request('planning'))).status,503);
  assert.equal((await makeHandler(closed,noNetwork)(request('reminder-job'))).status,403);
 }
 const maintenance=demoReleaseEnvironment({...runtime,NVO_PORTAL_DEMO_DISABLED:'false'},true);
 assert.equal(maintenance.NVO_PORTAL_DEMO_DISABLED,'true');assert.equal((await makeHandler(maintenance,noNetwork)(request('planning'))).status,503);assert.equal((await makeHandler(maintenance,noNetwork)(request('reminder-job'))).status,403);
 assert.equal((await makeHandler(active,noNetwork)(request('planning'))).status,401,'Missing parent-session still denied');
});
test('active and maintenance packages differ only at the tested explicit switch',async()=>{
 const a=await packagePortalEdge(),m=await packagePortalEdge({maintenance:true});
 assert.notEqual(a.manifest.payloadSha256,m.manifest.payloadSha256);assert.equal(a.manifest.maintenance,false);assert.equal(m.manifest.maintenance,true);
 assert.deepEqual(a.payload.files.filter(f=>f.name!=='index.ts'),m.payload.files.filter(f=>f.name!=='index.ts'));
 assert.equal(m.payload.files.find(f=>f.name==='index.ts').content,a.payload.files.find(f=>f.name==='index.ts').content.replace('demoReleaseEnvironment(Deno.env.toObject(),false)','demoReleaseEnvironment(Deno.env.toObject(),true)'));
});
