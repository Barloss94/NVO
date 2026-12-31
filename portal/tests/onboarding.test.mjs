import test from 'node:test';
import assert from 'node:assert/strict';
import {onboardingOperation,onboardingJob,onboardingEnvironment} from '../edge/demo-onboarding.mjs';
import {boundedBytes,validFile,makeHandler,scanStoredObject} from '../edge/handler.mjs';
const uuid=()=>crypto.randomUUID();
const user=uuid(),other=uuid(),dossier=uuid(),now='2026-12-31T02:00:00Z';
const env={NVO_PORTAL_ONBOARDING_TEST:'true',NVO_PORTAL_SCAN_MODE:'scanner'};
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
const payload=(s='NVO oefenbestand')=>new TextEncoder().encode(s);
function setup(){
 const docs=new Map([[dossier,{id:dossier,user_id:user,name:'Oefenmedewerker',role:'verkeersregelaar',created_at:now}]]),files=new Map(),storage=new Map(),calls=[];
 const tickets=new Set();
 let failStorage=false,scanResult='clean',stale=false;
 const db=async(path,opts={})=>{
  calls.push(path);
  const a=opts.body?JSON.parse(opts.body):{};
  if(path==='rpc/nvo_cms_rate')return true;
  if(path==='rpc/nvo_onboarding_is_enabled')return true;
  if(path==='rpc/nvo_onboarding_consume_ticket')return tickets.delete(a.p_hash);
  if(path==='rpc/nvo_onboarding_create'){
   const previous=docs.get(a.p_id);
   if(previous)return previous.user_id===a.p_user&&previous.name===a.p_name&&previous.role===a.p_role?[previous]:[];
   const d={id:a.p_id,user_id:a.p_user,name:a.p_name,role:a.p_role,created_at:now};docs.set(d.id,d);return [d];
  }
  if(path==='rpc/nvo_onboarding_reserve'){
   if(docs.get(a.p_dossier)?.user_id!==a.p_user)return [];
   let f=files.get(a.p_id);
   if(f){
    if(f.user_id!==a.p_user||f.dossier_id!==a.p_dossier||f.sha256!==a.p_sha||f.name!==a.p_name||f.category!==a.p_category)return [];
    if(f.scan_status==='upload_error'){f.scan_status='uploading';f.lease_token=a.p_lease;}
    return [structuredClone(f)];
   }
   f={id:a.p_id,dossier_id:a.p_dossier,user_id:a.p_user,name:a.p_name,category:a.p_category,bytes:a.p_bytes,sha256:a.p_sha,scan_status:'uploading',lease_token:a.p_lease,attempts:0,review_status:'pending',created_at:now};
   files.set(f.id,f);return [structuredClone(f)];
  }
  if(path==='rpc/nvo_onboarding_uploaded'){
   const f=files.get(a.p_id);if(f?.scan_status!=='uploading'||f.user_id!==a.p_user||f.lease_token!==a.p_lease)return [];
   f.scan_status=a.p_ok?'waiting':'upload_error';f.lease_token=null;return [structuredClone(f)];
  }
  if(path==='rpc/nvo_onboarding_claim'){
   if([...files.values()].some(f=>f.scan_status==='scanning'))return [];
   const f=[...files.values()].find(f=>f.scan_status==='waiting');if(!f)return [];
   f.scan_status='scanning';f.attempts++;f.lease_token=a.p_lease;return [structuredClone(f)];
  }
  if(path==='rpc/nvo_onboarding_finish'){
   const f=files.get(a.p_id);if(stale||f?.scan_status!=='scanning'||f.lease_token!==a.p_lease)return [];
   f.scan_status=a.p_result==='error'?(f.attempts===5?'error':'waiting'):a.p_result;f.lease_token=null;return [structuredClone(f)];
  }
  if(path==='rpc/nvo_onboarding_review'){
   const f=files.get(a.p_id);if(!f||f.user_id!==a.p_user||f.dossier_id!==a.p_dossier||f.scan_status!=='clean'||f.review_status!=='pending')return [];
   f.review_status=a.p_decision;return [structuredClone(f)];
  }
  if(path==='rpc/nvo_onboarding_retry'){
   const f=files.get(a.p_id);if(!f||f.user_id!==a.p_user||f.dossier_id!==a.p_dossier||f.scan_status!=='error')return [];
   f.scan_status='waiting';f.attempts=0;return [structuredClone(f)];
  }
  if(path.startsWith('nvo_portal_demo_onboardings?')){
   const q=new URLSearchParams(path.split('?')[1]);const u=q.get('user_id').slice(3);
   return [...docs.values()].filter(d=>d.user_id===u&&(!q.get('id')||q.get('id')==='eq.'+d.id));
  }
  if(path.startsWith('nvo_portal_demo_onboarding_files?'))return [...files.values()].filter(f=>path.includes('user_id=eq.'+f.user_id));
  throw Error(path);
 };
 const store=async(path,opts)=>{
  calls.push('store:'+opts.method);
  if(opts.method==='POST'){
   assert.equal(opts.headers['x-upsert'],'false');
   if(failStorage||storage.has(path))return new Response(null,{status:409});
   storage.set(path,opts.body.slice());return new Response(null,{status:200});
  }
  return storage.has(path)?new Response(storage.get(path)):new Response(null,{status:404});
 };
 const op=async(operation,req,extra={})=>onboardingOperation({env,identity:{role:'admin'},user,operation,req,db,store,boundedBytes,validFile,hash,...extra});
 const upload=(id=uuid(),bytes=payload(),name='test.txt',extra={},category='contract')=>op('onboarding-upload',new Request('https://x.invalid/onboarding-upload?'+new URLSearchParams({dossier,id,name,category,fictional:'yes'}),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:bytes}),extra);
 const issue=async()=>{const key=uuid().replaceAll('-','')+uuid().replaceAll('-','');tickets.add(await hash(payload(key)));return key;};
 const job=async(key)=>{key=key??await issue();return onboardingJob({env,req:new Request('https://x.invalid/onboarding-scan-job',{method:'POST',headers:{'x-nvo-onboarding-job':key}}),db,store,hash,scanStoredObject:(e,o,n,d)=>scanStoredObject({...e,NVO_PORTAL_SCANNER_URL:'https://scanner.invalid/scan',NVO_PORTAL_SCANNER_TOKEN:'x'.repeat(64)},o,n,d,async(_url,opts)=>{
  const raw=await new Response(opts.body).arrayBuffer();
  if(raw.byteLength!==Number(opts.headers['Content-Length'])||await hash(raw)!==opts.headers['X-NVO-SHA256'])return new Response('{}',{status:400});
  calls.push('scan');return new Response(JSON.stringify({status:scanResult,sha256:d}),{status:200});
 })});};
 const jsonReq=input=>new Request('https://x.invalid/op',{method:'POST',body:JSON.stringify(input)});
 return {docs,files,storage,calls,op,upload,job,issue,jsonReq,fail:()=>{failStorage=true;},recover:()=>{failStorage=false;},setScan:s=>{scanResult=s;},stale:()=>{stale=true;}};
}
test('feature is closed by default, non-admin and foreign dossier cannot persist bytes',async()=>{
 const s=setup();
 assert.equal((await s.upload(uuid(),payload(),'a.txt',{env:{}})).status,404);
 assert.equal((await s.upload(uuid(),payload(),'a.txt',{identity:{role:'planner'}})).status,403);
 assert.equal((await s.upload(uuid(),payload(),'a.txt',{user:other})).status,404);
 assert.equal(s.storage.size,0);
 const handler=makeHandler({},async()=>{throw Error('must not fetch')});
 assert.equal((await handler(new Request('https://x.invalid/onboarding-scan-job',{method:'POST'}))).status,503);
});
test('create draft requires explicit fictitious consent and is idempotent',async()=>{
 const s=setup(),id=uuid(),data={id,name:'Oefenmedewerker 8',role:'verkeersregelaar'};
 assert.equal((await s.op('onboarding-create',s.jsonReq(data))).status,400);
 const a=await s.op('onboarding-create',s.jsonReq({...data,fictional:true}));
 assert.equal(a.status,201);assert.equal(a.body.dossier.id,id);
 assert.equal((await s.op('onboarding-create',s.jsonReq({...data,fictional:true}))).status,201);
 assert.equal(s.docs.size,2);
});
test('multiple files land independently in private quarantine; retry is idempotent; list omits hashes and lease',async()=>{
 const s=setup(),id=uuid();
 const a=await s.upload(id),b=await s.upload(uuid(),payload('file 2'),'b.txt');
 assert.equal(a.status,201);assert.equal(b.status,201);assert.equal(a.body.file.scan_status,'waiting');assert.equal(a.body.releaseEligible,false);
 assert.equal((await s.upload(id)).status,200);
 assert.equal((await s.upload(id,payload('other'))).status,409);
 assert.equal(s.storage.size,2);assert.equal(s.calls.filter(c=>c==='scan').length,0);
 const list=await s.op('onboarding-list',s.jsonReq({}));
 assert.equal(list.body.files.length,2);
 assert.ok(list.body.files.every(f=>!('sha256' in f)&&!('lease_token' in f)&&!('user_id' in f)));
});
test('invalid file rejected without reservation; one failed storage does not block the rest; same-ID recovery',async()=>{
 const s=setup(),id=uuid();
 assert.equal((await s.upload(uuid(),payload(),'bad.exe')).status,415);
 s.fail();assert.equal((await s.upload(id)).status,502);assert.equal(s.files.get(id).scan_status,'upload_error');
 s.recover();assert.equal((await s.upload(uuid(),payload(),'other.txt')).status,201);
 assert.equal((await s.upload(id)).status,201);assert.equal(s.storage.size,2);
});
test('previous object with lost acknowledgement is recovered only if full SHA-256 matches',async()=>{
 const s=setup(),id=uuid(),key=user+'/onboarding/'+id;
 s.storage.set(key,payload());assert.equal((await s.upload(id)).status,201);
 const id2=uuid();s.storage.set(user+'/onboarding/'+id2,payload('different'));
 assert.equal((await s.upload(id2)).status,502);assert.equal(s.files.get(id2).scan_status,'upload_error');
});
test('exact size is accepted; 25 MiB plus one is rejected without storage',async()=>{
 const s=setup(),max=25*1024*1024;
 assert.equal((await s.upload(uuid(),new Uint8Array(max+1).fill(65),'large.txt')).status,413);
 assert.equal(s.storage.size,0);
 assert.equal((await s.upload(uuid(),new Uint8Array(max).fill(65),'limit.txt')).status,201);
 assert.equal(s.storage.size,1);
});
test('job authorization, one scan per invocation, separate approval and blocked result',async()=>{
 const s=setup(),a=uuid(),b=uuid();await s.upload(a);await s.upload(b,payload('blocked'),'b.txt');
 assert.equal((await s.job('invalid')).status,403);assert.equal(s.calls.filter(c=>c==='scan').length,0);
 const clean=await s.job();assert.deepEqual(clean.body,{processed:true,status:'clean'});
 assert.equal(s.files.get(a).scan_status,'clean');assert.equal(s.files.get(b).scan_status,'waiting');
 s.setScan('blocked');assert.deepEqual((await s.job()).body,{processed:true,status:'blocked'});
 const review=f=>s.op('onboarding-review',s.jsonReq({dossier,id:f,decision:'approved',fictional:true}));
 const approved=await review(a);assert.equal(approved.status,200);assert.equal(approved.body.releaseEligible,false);
 assert.equal((await review(b)).status,409);
 assert.deepEqual((await s.job()).body,{processed:false});
});
test('mismatched hash fails closed, temporary scan errors retry, terminal error can be requeued but not blocked',async()=>{
 const s=setup(),id=uuid();await s.upload(id);s.storage.set(user+'/onboarding/'+id,payload('tampered'));
 for(let i=0;i<5;i++)await s.job();
 assert.equal(s.calls.filter(c=>c==='scan').length,0);
 assert.equal(s.files.get(id).scan_status,'error');
 const retry=await s.op('onboarding-retry',s.jsonReq({dossier,id,fictional:true}));
 assert.equal(retry.status,200);assert.equal(retry.body.file.scan_status,'waiting');
 s.storage.set(user+'/onboarding/'+id,payload());s.setScan('blocked');await s.job();
 assert.equal((await s.op('onboarding-retry',s.jsonReq({dossier,id,fictional:true}))).status,409);
});
test('a stale scan completion is refused',async()=>{
 const s=setup(),id=uuid();await s.upload(id);s.stale();
 assert.equal((await s.job()).status,409);
 assert.equal(s.files.get(id).scan_status,'scanning');
});

test('database flag fails closed and environment disable wins',async()=>{
 const base={NVO_PORTAL_SCAN_MODE:'scanner'};
 assert.equal((await onboardingEnvironment(base,async()=>true)).NVO_PORTAL_ONBOARDING_TEST,'true');
 assert.equal((await onboardingEnvironment(base,async()=>{throw Error('offline')})).NVO_PORTAL_ONBOARDING_TEST,'false');
 assert.equal((await onboardingEnvironment({...base,NVO_PORTAL_ONBOARDING_TEST:'false'},async()=>{throw Error('must not fetch')})).NVO_PORTAL_ONBOARDING_TEST,'false');
});
test('job ticket is single use and an unissued valid-format ticket cannot scan',async()=>{
 const s=setup();await s.upload();await s.upload(uuid(),payload('file 2'),'b.txt');
 assert.equal((await s.job('a'.repeat(64))).status,403);
 const t=await s.issue();assert.equal((await s.job(t)).status,200);
 assert.equal((await s.job(t)).status,403);
 assert.equal(s.calls.filter(c=>c==='scan').length,1);
});


test('document categories and pass sides are stored unchanged; retries cannot switch side',async()=>{
 const s=setup();
 const categories=['aanstelpas_voor','aanstelpas_achter','aanstelpas_beide','rijbewijs_voor','rijbewijs_achter','rijbewijs_beide','vca_certificaat','brl_kwalificatie','contract','aanstelpas','rijbewijs','certificaat','opleiding','overig'];
 for(const category of categories){
  const id=uuid(),b=payload('fictional '+category),name='oefen.txt';
  const r=await s.upload(id,b,name,{},category);
  assert.equal(r.status,201,category);assert.equal(r.body.file.category,category);
  assert.equal(s.files.get(id).category,category);
  const retry=await s.upload(id,b,name,{},category);
  assert.equal(retry.status,200);
  const changed=await s.upload(id,b,name,{},category==='aanstelpas_voor'?'aanstelpas_achter':'aanstelpas_voor');
  assert.equal(changed.status,409);
 }
 const before=s.storage.size;
 assert.equal((await s.upload(uuid(),payload(),'oefen.txt',{},'unknown_category')).status,400);
 assert.equal(s.storage.size,before);
 const result=await s.op('onboarding-list',s.jsonReq({}));
 assert.deepEqual(result.body.files.map(f=>f.category),categories);
});
