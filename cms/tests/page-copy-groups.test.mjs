import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pageCopyGroups} from '../../src/lib/cms/page-copy-groups.ts';
import {copyRegistry} from '../../src/lib/cms/copy-registry.ts';
import {pageLayoutSections} from '../../src/lib/cms/model.ts';
test('page sections group existing copy without duplicate or cross-page identifiers',()=>{
 for(const [page,groups] of Object.entries(pageCopyGroups)){
  assert.deepEqual(Object.keys(groups).filter(k=>k!=='fixed-intro'),Object.keys(pageLayoutSections[page]));
  const ids=Object.values(groups).flat();assert.equal(ids.length,new Set(ids).size);
  for(const id of ids)assert.equal(copyRegistry[id]?.page,page);
 }
});
