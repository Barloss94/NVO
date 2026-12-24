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
export async function issueDemoIdentity(env,parentHash,id,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(parentHash)||!resolveDemoIdentity(env,id)) throw new Error('Invalid demo identity');
 const expiry=now+15*60*1000;
 const payload=[parentHash,id,expiry].join('.');
 const signature=hex(await crypto.subtle.sign('HMAC',await key(env),encoder.encode(payload)));
 return [id,expiry,signature].join('.');
}
export async function verifyDemoIdentity(env,parentHash,token,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(parentHash)||typeof token!=='string') return null;
 const parts=token.split('.');
 if(parts.length!==3) return null;
 const [id,expiry,sig]=parts;
 const identity=resolveDemoIdentity(env,id);
 if(!identity||!/^\d{13}$/.test(expiry)||Number(expiry)<=now||Number(expiry)>now+900000||!/^[a-f0-9]{64}$/.test(sig)) return null;
 try{
 const bytes=Uint8Array.from(sig.match(/../g),v=>parseInt(v,16));
 const valid=await crypto.subtle.verify('HMAC',await key(env),bytes,encoder.encode([parentHash,id,expiry].join('.')));
 return valid?identity:null;
 }catch{return null;}
}
