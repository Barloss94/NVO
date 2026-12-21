import {test} from 'node:test';import assert from 'node:assert/strict';import sharp from 'sharp';
import {makeDemoSnapshot} from '../edge/demo-publication.mjs';import {makeTestLogin} from '../edge/test-login.mjs';import {parseSnapshot} from '../../src/lib/cms/publication.mjs';import {siteMediaUrl,SITE_MEDIA} from '../../src/lib/cms/site-media.mjs';import {rewriteMediaReferences} from '../../scripts/rewrite-site-media.mjs';
const env={SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'server-test'};
const id='22222222-2222-4222-8222-222222222222',uid='11111111-1111-4111-8111-111111111111';
const news={id:'news:proef',kind:'news',status:'Goedgekeurd',payload:{title:'Goedgekeurd',summary:'Test',category:'Bedrijfsnieuws',date:'2020-01-01',body:'Publiceer dit'}};
test('demo snapshot includes only approved edits and retains earlier released content',async()=>{
 const s=await makeDemoSnapshot({drafts:[news,{...news,id:'news:prive',status:'Concept',payload:{...news.payload,body:'Privé'}}],files:[],env});assert.equal(s.mode,'demo');assert.equal(s.entries.length,1);assert.equal(parseSnapshot(s).length,1);assert.ok(!JSON.stringify(s).includes('Privé'));
 const result=await makeDemoSnapshot({drafts:[{...news,id:'news:nieuw'}],previous:s.entries,files:[],env});assert.equal(result.entries.length,2);
 await assert.rejects(makeDemoSnapshot({drafts:[{...news,status:'Concept'}],files:[],env}));await assert.rejects(makeDemoSnapshot({drafts:[{...news,payload:{title:'Onvolledig'}}],files:[],env}));
});
test('only approved photos use fixed canonical Supabase URLs',async()=>{
 const bytes=await sharp({create:{width:64,height:32,channels:3,background:'blue'}}).webp().toBuffer(),calls=[];
 const file={id,mime:'image/webp',name:'Oefenfoto',bucket:'nvo-cms-test-media',storagePath:'test/'+uid+'/'+id+'.webp'};
 const snap=await makeDemoSnapshot({drafts:[{...news,payload:{...news.payload,asset:id}}],files:[file],env,fetcher:async(url,o)=>{calls.push(String(url));return o.method==='POST'?new Response(null,{status:201}):new Response(bytes);}});
 const entry=parseSnapshot(snap)[0];assert.match(entry.asset.src,/nvo-demo-public-media\/sha256\//);assert.equal(calls.length,2);assert.throws(()=>parseSnapshot({...snap,entries:[{...snap.entries[0],asset:{...snap.entries[0].asset,demoSrc:'https://evil.invalid/private'}}]}));
 const existing=await makeDemoSnapshot({drafts:[{...news,payload:{...news.payload,asset:id}}],files:[{...file,bucket:'nvo-cms-import-media',path:'images/team/nvo-verkeersregelaars-duo.jpg'}],env,fetcher:async()=>{throw Error('No private source should be copied');}});assert.equal(parseSnapshot(existing)[0].asset.src,siteMediaUrl('images/team/nvo-verkeersregelaars-duo.webp'));
});
test('public endpoint reads only detached published demo, no login or production content',async()=>{
 const s=await makeDemoSnapshot({drafts:[news],files:[],env});const paths=[];const handler=makeTestLogin({env,database:async path=>{paths.push(path);return path.startsWith('nvo_cms_demo_live')?[{release_id:id}]:[{id,snapshot:s}];}});
 const r=await handler(new Request('https://example.test/nvo-cms-test/published'));assert.equal(r.status,200);assert.equal((await r.json()).snapshot.entries[0].slug,'proef');assert.equal(paths.length,2);assert.ok(paths.every(x=>x.startsWith('nvo_cms_demo_')));
});
test('fixed media rewrite covers logos, srcset and mp4 without rewriting external URLs',()=>{
 assert.equal(Object.keys(SITE_MEDIA).length,50);const path='images/team/nvo-verkeersregelaars-duo.webp';const h=`<img src="/NVO/${path}" srcset="/NVO/${path} 768w"><source src="/NVO/videos/verkeersbegeleiding-zandvoort.mp4"><img src="https://evil.invalid/NVO/${path}">`;
 const v=rewriteMediaReferences(h,'/NVO');assert.ok(v.includes(siteMediaUrl(path)));assert.ok(v.includes(siteMediaUrl('videos/verkeersbegeleiding-zandvoort.mp4')));assert.ok(v.includes('https://evil.invalid/NVO/'+path));assert.equal(rewriteMediaReferences(v,'/NVO'),v);
});
