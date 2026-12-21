import test from 'node:test';
import assert from 'node:assert/strict';
import {allowedPosts,documentsFor,uploadContext,canRelease} from '../../src/lib/portal/model.mjs';
import {validFile,boundedBytes,scanBytes,makeHandler} from '../edge/handler.mjs';
test('Flex, restricted flex, fixed, multiple and unassigned routes',()=>{
 for(const [plan,n] of [['flex',4],['flex-noord',2],['vast-01',1],['meerdere',2],['niet-ingepland',0]]){
  assert.equal(allowedPosts(plan).length,n);
  assert.equal(documentsFor(plan,'dienst').filter(d=>d.scope==='post').length,n);
 }
 assert.throws(()=>uploadContext('post','vast-01','03'));
 assert.throws(()=>uploadContext('dienst','niet-ingepland'));
 assert.equal(uploadContext('post','flex','04').links.post,'04');
 assert.throws(()=>uploadContext('profiel','flex','04'));
});
test('Document routes reuse identifiers, uploads inherit context',()=>{
 assert.equal(documentsFor('flex','project').find(d=>d.id==='plan').id,documentsFor('flex','dienst').find(d=>d.id==='plan').id);
 assert.equal(uploadContext('dienst','flex').links.project,'Proefevenement Haarlem');
 assert.equal(uploadContext('incident','flex').review,true);
});
test('Unconfigured scanner cannot release; digest mismatch fails closed',async()=>{
 assert.equal(await scanBytes({},new Uint8Array([1]),'abc'),'waiting');
 assert.equal(canRelease({mode:'demo',scan:'clean',reviewRequired:false}),false);
 assert.equal(canRelease({mode:'scanner',scan:'waiting',reviewRequired:false}),false);
 assert.equal(canRelease({mode:'scanner',scan:'clean',reviewRequired:true,approved:false}),false);
 assert.equal(await scanBytes({NVO_PORTAL_SCAN_MODE:'scanner',NVO_PORTAL_SCANNER_URL:'https://scanner.invalid/scan',NVO_PORTAL_SCANNER_TOKEN:'x'},new Uint8Array([1]),'abc',async()=>Response.json({status:'clean',sha256:'other'})),'error');
});
test('Upload checks and authentication before storage',async()=>{
 assert.equal(validFile('fake.pdf',new TextEncoder().encode('not a pdf')),false);
 assert.equal(validFile('demo.txt',new TextEncoder().encode('oefen')),true);
 await assert.rejects(boundedBytes(new Request('https://x.invalid',{method:'POST',body:'1234'}),3));
 const handler=makeHandler({},async()=>{throw Error('must not fetch')});
 assert.equal((await handler(new Request('https://x.invalid/upload',{method:'POST',headers:{origin:'https://barloss94.github.io'}}))).status,401);
 assert.equal((await handler(new Request('https://x.invalid/upload',{method:'POST',headers:{origin:'https://not-nvo.invalid'}}))).status,403);
 assert.equal((await makeHandler({NVO_CMS_ENABLED:'true'})(new Request('https://x.invalid/upload',{method:'POST',headers:{origin:'https://barloss94.github.io'}}))).status,503);
});
