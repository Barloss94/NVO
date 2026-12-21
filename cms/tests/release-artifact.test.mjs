import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,access,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archiveTree,restoreTree} from '../edge/runner-artifact.mjs';
import {makeArtifactStore,hashBytes,CHUNK_SIZE} from '../edge/release-artifact.mjs';
import {makeBuildHandler} from '../edge/build-handler.mjs';
import {digestTree} from '../server/release.mjs';
const id='11111111-1111-4111-8111-111111111111';
const env={SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'server-test',NVO_CMS_BUILD_ENABLED:'true',NVO_CMS_ACTIVATE_ENABLED:'true',NVO_CMS_MEDIA_PUBLISH_ENABLED:'true'};
test('private exact archive restoration and rollback, invalid digest and symlink refused',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'nvo-restore-test-'));try{
  const stored=new Map(),parts=[],digests=[];for(const value of ['first approved release','second approved release']){
   const site=join(dir,'site');await mkdir(site);await writeFile(join(site,'index.html'),value);
   digests.push(await digestTree(site));parts.push(await archiveTree(site,join(dir,'site.tgz'),async(k,b)=>stored.set(k,Buffer.from(b))));await rm(site,{recursive:true});
  }
  for(const index of [1,0]){const dest=join(dir,'restore');await restoreTree({parts:parts[index],digest:digests[index],archive:join(dir,'restore.tgz'),dir:dest,get:k=>stored.get(k)});assert.equal(await readFile(join(dest,'index.html'),'utf8'),index?'second approved release':'first approved release');await rm(dest,{recursive:true});}
  await assert.rejects(restoreTree({parts:parts[0],digest:digests[1],archive:join(dir,'restore.tgz'),dir:join(dir,'bad'),get:k=>stored.get(k)}));await assert.rejects(access(join(dir,'bad')));
  const bad=join(dir,'badsite');await mkdir(bad);await symlink('/etc/passwd',join(bad,'link'));await assert.rejects(archiveTree(bad,join(dir,'bad.tgz'),async()=>{}));
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('chunk writes have verified immutable content and corrupt restores are refused',async()=>{
 const objects=new Map();const fetcher=async(url,o={})=>{const key=String(url).split('/').at(-1);if(o.method==='POST'){assert.equal(o.headers['x-upsert'],'false');if(objects.has(key))return new Response(null,{status:409});objects.set(key,o.body);return new Response(null,{status:201});}return objects.has(key)?new Response(objects.get(key)):new Response(null,{status:404});};
 const store=makeArtifactStore({env,fetcher});const bytes=new Uint8Array([1,2,3]),key=await hashBytes(bytes);await store.put(key,bytes);await store.put(key,bytes);assert.deepEqual(await store.get(key),bytes);await assert.rejects(store.put(key,new Uint8Array([9])));await assert.rejects(store.put(key,new Uint8Array(CHUNK_SIZE+1)));objects.set(key,new Uint8Array([4]));await assert.rejects(store.get(key));
});
test('activation is restricted to matched runner and stored artifact; database confirmation occurs only with matching digest',async()=>{
 const key='a'.repeat(64),digest='b'.repeat(64);const writes=[];const job={id,state:'activating',manifest:{entries:[]},created_at:'2026-12-21',artifact_parts:[key],artifact_digest:digest};
 const db=async(path,o={})=>{if(path.startsWith('rpc/')){writes.push(path);return true;}if(path.includes('runner_id=eq.123'))return [job];return [];};
 const handler=makeBuildHandler({env,verify:async()=>({run_id:'123',ref:'refs/heads/main'}),database:db});
 const post=(path,body)=>handler(new Request('https://example.test/nvo-cms-build/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
 assert.equal((await post('confirm/'+id,{digest:key})).status,409);assert.equal(writes.length,0);
 const other=makeBuildHandler({env,verify:async()=>({run_id:'456',ref:'refs/heads/main'}),database:db});assert.equal((await other(new Request('https://example.test/nvo-cms-build/restore/'+id+'/'+key))).status,404);
 assert.equal((await post('promote/'+id,{digest})).status,200);assert.equal((await post('confirm/'+id,{digest})).status,200);assert.deepEqual(writes,['rpc/nvo_cms_record_deployment']);
});
