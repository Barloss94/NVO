import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationLinks,testPosts} from '../../src/lib/portal/navigation-test.mjs';
test('every navigation target uses the selected coordinates and no origin',()=>{
 for(const p of testPosts){
  const r=navigationLinks(p.id,'https://barloss94.github.io/NVO/navigatietest/');
  for(const name of ['google','apple'])assert.equal(new URL(r.urls[name]).searchParams.get('destination'),r.coordinates);
  assert.equal(new URL(r.urls.waze).searchParams.get('ll'),r.coordinates);
  assert.match(r.urls['fm-android'],/package=nl\.flitsmeister/);
  assert.ok(r.urls['fm-android'].startsWith('intent:'+r.coordinates));
  const fallback=new URL(decodeURIComponent(r.urls['fm-android'].split('S.browser_fallback_url=')[1].split(';')[0]));
  assert.equal(fallback.searchParams.get('post'),p.id);
  assert.equal(fallback.searchParams.get('fallback'),'flitsmeister');
  assert.equal(r.urls.geo,'geo:'+r.coordinates);
  assert.equal(r.urls['fm-ios'],'flitsmeister://?geo='+r.coordinates);
  assert.equal(new URL(r.urls.google).searchParams.has('origin'),false);
 }
 assert.notEqual(navigationLinks('a','https://example.test/').coordinates,navigationLinks('b','https://example.test/').coordinates);
 assert.throws(()=>navigationLinks('c','https://example.test/'));
});
