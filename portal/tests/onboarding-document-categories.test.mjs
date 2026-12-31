import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {onboardingDocumentGroups,onboardingCategories,onboardingCategoryLabels,onboardingNewCategories} from '../../src/lib/portal/onboarding-documents.mjs';
import {onboardingCategories as allowedByServer} from '../edge/demo-onboarding.mjs';
import {selectOnboardingFiles,ONBOARDING_MAX_BYTES} from '../../src/lib/portal/onboarding-files.mjs';

test('VKR pass and driving licence have separate front, back and combined pickers',()=>{
 for(const [id,prefix] of [['vkr','aanstelpas'],['rijbewijs','rijbewijs']]){
  const group=onboardingDocumentGroups.find(g=>g.id===id);
  assert.ok(group);
  assert.deepEqual(group.fields.map(f=>f.id),[prefix+'_voor',prefix+'_achter',prefix+'_beide']);
  assert.ok(group.fields.every(f=>f.multiple===false));
  assert.match(onboardingCategoryLabels[group.fields[0].id],/Voorzijde/);
  assert.match(onboardingCategoryLabels[group.fields[1].id],/Achterzijde/);
 }
});

test('picker fields and server and SQL share the catalog; legacy categories remain readable',async()=>{
 const fields=onboardingDocumentGroups.flatMap(g=>g.fields.map(f=>f.id));
 assert.equal(new Set(fields).size,fields.length);
 assert.deepEqual(onboardingNewCategories,fields);
 for(const id of ['vca_certificaat','contract','opleiding','brl_kwalificatie','certificaat','overig'])assert.ok(fields.includes(id));
 assert.equal(allowedByServer,onboardingCategories);
 const migration=await readFile(new URL('../db/demo-onboarding-categories.sql',import.meta.url),'utf8');
 const sqlIds=[...migration.matchAll(/'([a-z_]+)'/g)].map(m=>m[1]).sort();
 assert.deepEqual(sqlIds,[...allowedByServer].sort());
 for(const older of ['aanstelpas','rijbewijs']){
  assert.ok(onboardingCategories.includes(older));assert.ok(!fields.includes(older));
  assert.match(onboardingCategoryLabels[older],/zijde niet opgegeven/);
 }
});

test('selecting files in different categories preserves cumulative capacity and rejects only invalid files',()=>{
 const front={name:'voor.png',size:10},back={name:'achter.png',size:10},large={name:'vca.pdf',size:ONBOARDING_MAX_BYTES+1};
 const a=selectOnboardingFiles([front],18),b=selectOnboardingFiles([large,back],18+a.accepted.length);
 assert.deepEqual(a.accepted,[front]);assert.deepEqual(b.accepted,[back]);
 assert.equal(b.rejected[0].name,large.name);
 assert.match(selectOnboardingFiles([{name:'extra.pdf',size:1}],20).rejected[0].reason,/maximum van 20/);
});
