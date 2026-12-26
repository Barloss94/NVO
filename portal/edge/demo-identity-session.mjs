import {resolveDemoIdentity} from './demo-identities.mjs';
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
async function key(env){
 let secret=env.NVO_PORTAL_TEST_SIGNING_SECRET;
 // A deployment-specific, domain-separated key if no explicit demo secret was configured.
 if(secret===undefined&&typeof env.SUPABASE_SERVICE_ROLE_KEY==='string'&&env.SUPABASE_SERVICE_ROLE_KEY.length>=32){
  const root=await crypto.subtle.importKey('raw',encoder.encode(env.SUPABASE_SERVICE_ROLE_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  secret=hex(await crypto.subtle.sign('HMAC',root,encoder.encode('nvo-portal-demo-identity:v1')));
 }
 if(typeof secret!=='string'||secret.length<32) throw new Error('Demo signing secret missing');
 return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
// Caller must authenticate the parent demo session before invoking either function.
export async function issueDemoIdentity(env,parentHash,id,now=Date.now(),sessionId=null){
 if(!/^[a-f0-9]{64}$/.test(parentHash)||!resolveDemoIdentity(env,id)) throw new Error('Invalid demo identity');
 const expiry=now+15*60*1000;
 if(sessionId!==null&&!validSessionId(sessionId))throw Error('Invalid session id');
 const claims=[id,expiry,...(sessionId?[sessionId]:[])];
 const payload=[parentHash,...claims].join('.');
 const signature=hex(await crypto.subtle.sign('HMAC',await key(env),encoder.encode(payload)));
 return [...claims,signature].join('.');
}
export const validSessionId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
export async function verifyDemoIdentity(env,parentHash,token,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(parentHash)||typeof token!=='string') return null;
 const parts=token.split('.');
 if(![3,4].includes(parts.length)) return null;
 const [id,expiry]=parts,sig=parts.at(-1),sessionId=parts.length===4?parts[2]:null;
 if(sessionId!==null&&!validSessionId(sessionId))return null;
 const identity=resolveDemoIdentity(env,id);
 if(!identity||!/^\d{13}$/.test(expiry)||Number(expiry)<=now||Number(expiry)>now+900000||!/^[a-f0-9]{64}$/.test(sig)) return null;
 try{
 const bytes=Uint8Array.from(sig.match(/../g),v=>parseInt(v,16));
 const valid=await crypto.subtle.verify('HMAC',await key(env),bytes,encoder.encode([parentHash,...parts.slice(0,-1)].join('.')));
 return valid?(sessionId?{...identity,sessionId}:identity):null;
 }catch{return null;}
}
