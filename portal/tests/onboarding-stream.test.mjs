import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_UPLOAD_BYTES,scanStoredObject} from '../edge/handler.mjs';
import {createHash} from 'node:crypto';
const env={NVO_PORTAL_SCAN_MODE:'scanner',NVO_PORTAL_SCANNER_URL:'https://scanner.invalid/scan',NVO_PORTAL_SCANNER_TOKEN:'x'.repeat(64)};
const sha=b=>createHash('sha256').update(b).digest('hex');
function streamOf(total,chunk=65536){
 let remaining=total;
 return new ReadableStream({pull(controller){if(!remaining){controller.close();return;}const n=Math.min(remaining,chunk);remaining-=n;controller.enqueue(new Uint8Array(n).fill(65));}});
}
const response=(n,declared=n)=>new Response(streamOf(n),{headers:{'Content-Length':String(declared)}});
const validateScanner=async(_url,opts)=>{
 assert.ok(opts.body instanceof ReadableStream);
 const digest=createHash('sha256');let bytes=0;
 for await(const chunk of opts.body){digest.update(chunk);bytes+=chunk.length;}
 const verified=digest.digest('hex');
 if(bytes!==Number(opts.headers['Content-Length'])||verified!==opts.headers['X-NVO-SHA256'])return new Response('{}',{status:400});
 return new Response(JSON.stringify({sha256:verified,status:'clean'}));
};
test('exactly 25 MiB storage object is streamed in bounded chunks with original length and digest',async()=>{
 const hash=createHash('sha256');for(let i=0;i<MAX_UPLOAD_BYTES/65536;i++)hash.update(Buffer.alloc(65536,65));
 assert.equal(await scanStoredObject(env,response(MAX_UPLOAD_BYTES),MAX_UPLOAD_BYTES,hash.digest('hex'),validateScanner),'clean');
});
test('tampered, truncated, oversized or encoded storage objects cannot get a clean result',async()=>{
 const d=sha(Buffer.alloc(10,65));
 assert.equal(await scanStoredObject(env,response(10),10,'a'.repeat(64),validateScanner),'error');
 assert.equal(await scanStoredObject(env,response(9,10),10,d,validateScanner),'error');
 assert.equal(await scanStoredObject(env,response(11,10),10,d,validateScanner),'error');
 assert.equal(await scanStoredObject(env,response(10,9),10,d,validateScanner),'error');
 assert.equal(await scanStoredObject(env,new Response(streamOf(10),{headers:{'Content-Encoding':'gzip'}}),10,d,validateScanner),'error');
});
test('scanner must consume the complete stream and return the exact original digest',async()=>{
 const d=sha(Buffer.alloc(10,65));
 assert.equal(await scanStoredObject(env,response(10),10,d,async()=>new Response(JSON.stringify({status:'clean',sha256:d}))), 'error');
 assert.equal(await scanStoredObject(env,response(10),10,d,async(_url,opts)=>{for await(const _ of opts.body){};return new Response(JSON.stringify({status:'clean',sha256:'b'.repeat(64)}))}), 'error');
});
