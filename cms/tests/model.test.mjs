import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validate,slug,sections,kinds} from '../../src/lib/cms/model.ts';
test('all approved content modules have fields',()=>{assert.equal(kinds.length,8);for(const k of kinds)assert.ok(sections[k].fields.length)});
test('incomplete content cannot be submitted',()=>{assert.ok(validate('news',{}).length>0);assert.ok(validate('photo',{title:'Foto',album:'Team',alt:'Team',cleared:false}).length>0)});
test('valid news and invalid category',()=>{const p={title:'Test',summary:'Test',category:'Bedrijfsnieuws',date:'2026-12-20',body:'Test'};assert.deepEqual(validate('news',p),[]);assert.ok(validate('news',{...p,category:'x'}).length)});
test('safe slug',()=>{assert.equal(slug('Verkéér & Infra / 2026'),'verkeer-infra-2026')});
