import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {releaseAssets,makeReleaseMedia,STAGE_BUCKET} from '../edge/release-media.mjs';
import {publicMediaUrl,releaseMediaPath,projectImageSrc,MEDIA_BUCKET,RELEASE_WIDTHS} from '../../src/lib/cms/public-media.mjs';
import {publicSnapshot} from '../server/release.mjs';
import {parseSnapshot,snapshotNews,snapshotProjects,imageFor} from '../../src/lib/cms/publication.mjs';
const release='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const photo={id,alt:'Foto',cleared:true};
const news={kind:'news',slug:'nieuws',status:'approved',payload:{title:'Nieuws',summary:'Intro',category:'Bedrijfsnieuws',date:'2020-01-01',body:'Tekst',asset:id},asset:photo};
const job={id:release,state:'building',runner_id:'123',created_at:'2026-12-21T00:00:00Z',manifest:{version:1,entries:[news]}};
const bytes=await sharp({create:{width:64,height:32,channels:3,background:'red'}}).webp().toBuffer();
function fixture(enabled=false){
 const objects=new Map(),writes=[];let cleared=true;
 const db=async()=>[{publication_cleared:cleared,alt_text:'Foto',storage_path:'assets/'+id+'/1920.webp'}];
 const fetcher=async(url,o={})=>{
  const key=new URL(url).pathname.replace('/storage/v1/object/','').replace(/^authenticated\//,'');
  if(o.method==='POST'){writes.push(key);assert.equal(o.headers['x-upsert'],'false');if(objects.has(key))return new Response(null,{status:409});objects.set(key,Uint8Array.from(o.body));return new Response(null,{status:201});}
  return objects.has(key)?new Response(objects.get(key)):new Response(null,{status:404});
 };
 return {objects,writes,revoke:()=>cleared=false,media:makeReleaseMedia({env:{SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'server-test',NVO_CMS_MEDIA_PUBLISH_ENABLED:enabled?'true':'false'},db,fetcher})};
}
test('canonical release URLs are isolated from drafts and cannot point to arbitrary hosts',()=>{
 const snapshot=publicSnapshot(job.manifest,new Date(job.created_at),release);
 const entries=parseSnapshot(snapshot),src=publicMediaUrl(release,id);
 assert.equal(snapshotNews(entries)[0].image.src,src);
 assert.equal(snapshotNews(parseSnapshot({...snapshot,entries:[{...news,asset:{...photo,src:'https://evil.invalid/secret'}}]}))[0].image.src,src);
 assert.equal(imageFor(entries[0]).src,src);
 assert.equal(projectImageSrc('/NVO',src),src);
 assert.equal(projectImageSrc('/NVO','images/example.webp'),'/NVO/images/example.webp');
 assert.equal(projectImageSrc('/NVO','https://evil.invalid/x'),undefined);
 assert.throws(()=>publicMediaUrl('../bad',id));
 assert.throws(()=>parseSnapshot({...snapshot,mediaRelease:'https://evil.invalid'}));
 assert.equal(snapshotNews(parseSnapshot(publicSnapshot(job.manifest)))[0].image.src,'/cms-media/'+id+'/1920.webp');
 const project={kind:'project',slug:'case',status:'approved',payload:{title:'Project',summary:'Test',region:'Noord-Holland',sector:'Bouw & Infra',situation:'A',deployment:'B',result:'C',asset:id},asset:photo};
 assert.equal(snapshotProjects(parseSnapshot({version:1,mediaRelease:release,entries:[project]}))[0].data.image,src);
});
test('private staging, immutable retries, complete verification and explicit promotion gate',async()=>{
 const {media,writes,objects}=fixture();
 for(const width of RELEASE_WIDTHS)await media.stage(job,id,width,bytes);
 assert.equal(writes.length,4);assert.ok(writes.every(x=>x.startsWith(STAGE_BUCKET+'/')));
 await media.stage(job,id,480,bytes);await media.verify(job);
 await assert.rejects(media.promote({...job,state:'activating'}));
 assert.ok(![...objects.keys()].some(x=>x.startsWith(MEDIA_BUCKET+'/')));
 await assert.rejects(media.stage({...job,state:'staged'},id,480,bytes));
 await assert.rejects(media.stage(job,id,500,bytes));
 const other=await sharp({create:{width:64,height:32,channels:3,background:'blue'}}).webp().toBuffer();
 await assert.rejects(media.stage(job,id,480,other));
});
test('activation validates every variant before writing publicly, requires fresh clearance',async()=>{
 const {media,writes,revoke,objects}=fixture(true);
 await media.stage(job,id,480,bytes);
 await assert.rejects(media.promote({...job,state:'activating'}));
 assert.ok(writes.every(x=>x.startsWith(STAGE_BUCKET+'/')));
 for(const width of RELEASE_WIDTHS.slice(1))await media.stage(job,id,width,bytes);
 await assert.rejects(media.promote({...job,state:'staged'}));
 await media.promote({...job,state:'activating'});
 for(const width of RELEASE_WIDTHS)assert.deepEqual(objects.get(MEDIA_BUCKET+'/'+releaseMediaPath(release,id,width)),Uint8Array.from(bytes));
 revoke();await assert.rejects(media.promote({...job,state:'activating'}));
 await assert.rejects(media.verify(job));
});
test('future news and nonapproved assets cannot enter staging',async()=>{
 const {media}=fixture();
 assert.equal(releaseAssets({...job,manifest:{entries:[{...news,payload:{...news.payload,date:'2099-01-01'}}]}}).size,0);
 await assert.rejects(media.stage({...job,manifest:{entries:[{...news,asset:{...photo,cleared:false}}]}},id,480,bytes));
 await assert.rejects(media.stage(job,'33333333-3333-4333-8333-333333333333',480,bytes));
});
test('build endpoint denies media staging without allowed OIDC and with build disabled',async()=>{
 const {makeBuildHandler}=await import('../edge/build-handler.mjs');
 const path='https://example.test/functions/v1/nvo-cms-build/stage/'+release+'/'+id+'/480';
 const request=()=>new Request(path,{method:'POST',headers:{'content-type':'image/webp'},body:bytes});
 const unavailable=makeBuildHandler({env:{},verify:async()=>({ref:'refs/heads/main',run_id:'123'}),database:async()=>{throw Error('must not access DB')}});
 assert.equal((await unavailable(request())).status,503);
 const denied=makeBuildHandler({env:{NVO_CMS_BUILD_ENABLED:'true'},verify:async()=>{throw Error('denied')},database:async()=>{throw Error('must not access DB')}});
 assert.equal((await denied(request())).status,403);
 const writes=[];
 const handler=makeBuildHandler({env:{NVO_CMS_BUILD_ENABLED:'true',SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'server-test'},verify:async()=>({ref:'refs/heads/main',run_id:'123'}),database:async p=>p.startsWith('nvo_cms_releases')?[job]:[{publication_cleared:true,alt_text:'Foto',storage_path:'assets/'+id+'/1920.webp'}],fetcher:async(url,o)=>{writes.push(String(url));assert.equal(o.method,'POST');return new Response(null,{status:201});}});
 assert.equal((await handler(request())).status,201);
 assert.equal(writes.length,1);assert.match(writes[0],/\/nvo-cms-release-media\/releases\//);assert.ok(!writes[0].includes(MEDIA_BUCKET));
});
