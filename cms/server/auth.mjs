import {Buffer} from 'node:buffer';
import {randomBytes,randomInt,createHmac,timingSafeEqual} from 'node:crypto';
import {generateAuthenticationOptions,verifyAuthenticationResponse,generateRegistrationOptions,verifyRegistrationResponse} from '@simplewebauthn/server';
import {sessionHash,validSession} from './access.mjs';
const enc=encodeURIComponent;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deny=()=>{throw new Error('Verificatie mislukt.');};
export function authService({db,origin,rpID,otpSecret,supabaseUrl,publishableKey,mail,emailOtp}){
 if(new URL(origin).protocol!=='https:'||new URL(origin).hostname!==rpID||(!emailOtp&&Buffer.byteLength(otpSecret||'')<32))throw new Error('Invalid authentication configuration');
 const first=async path=>(await db(path))[0];
 const post=(path,body)=>db(path,{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});
 const patch=(path,body)=>db(path,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});
 const member=async id=>first('nvo_cms_members?user_id=eq.'+enc(id)+'&active=eq.true&select=user_id,role,active,enroll_until');
 const challenge=async(purpose,proof,user_id=null,session_hash=null)=>{const [c]=await post('nvo_cms_challenges',{purpose,proof,user_id,session_hash,expires_at:new Date(Date.now()+300000).toISOString()});return c.id;};
 const consume=async(id,purpose)=>{if(!uuid.test(id||''))deny();const [c]=await db('nvo_cms_challenges?id=eq.'+enc(id)+'&purpose=eq.'+purpose+'&expires_at=gt.'+enc(new Date().toISOString()),{method:'DELETE',headers:{Prefer:'return=representation'}});if(!c)deny();return c;};
 const makeSession=async(user_id,method)=>{const m=await member(user_id);if(!m)deny();const token=randomBytes(32).toString('hex');await post('nvo_cms_sessions',{token_hash:sessionHash(token),user_id,method});await post('nvo_cms_audit',{actor:user_id,action:'login_'+method});return token;};
 const session=async token=>{if(!/^[a-f0-9]{64}$/.test(token||''))return null;const token_hash=sessionHash(token);const row=await first('nvo_cms_sessions?token_hash=eq.'+token_hash);if(!row)return null;row.member=await member(row.user_id);if(!validSession(row))return null;const changed=await patch('nvo_cms_sessions?token_hash=eq.'+token_hash+'&revoked_at=is.null',{last_seen:new Date().toISOString()});return changed.length?row:null;};
 const otpProof=(code,user)=>createHmac('sha256',otpSecret).update(user+':'+code).digest('hex');
 return {
  session,
  async emailStart(email,password){
   if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>1024)deny();
   const response=await fetch(new URL('/auth/v1/token?grant_type=password',supabaseUrl),{method:'POST',headers:{apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
   if(!response.ok)deny();const a=await response.json();const m=await member(a.user?.id);if(!m||!a.user?.email_confirmed_at||!a.user?.email)deny();
   // Do not return or retain Supabase user tokens. CMS has its own verified session.
   if(emailOtp){await emailOtp.start(a.user.email);return {id:await challenge('email',a.user.email,m.user_id)};}
   const code=String(randomInt(10000000,100000000));const id=await challenge('email',otpProof(code,m.user_id),m.user_id);
   await mail(a.user.email,code);return {id};
  },
  async emailVerify(id,code){const c=await consume(id,'email');if(emailOtp){if(!/^\d{6,8}$/.test(code||'')||(await emailOtp.verify(c.proof,code))!==c.user_id)deny();return makeSession(c.user_id,'email');}if(!/^\d{8}$/.test(code||'')||!timingSafeEqual(Buffer.from(otpProof(code,c.user_id)),Buffer.from(c.proof)))deny();return makeSession(c.user_id,'email');},
  async passkeyStart(){const options=await generateAuthenticationOptions({rpID,userVerification:'required'});return {id:await challenge('login',options.challenge),options};},
  async passkeyVerify(id,response){const c=await consume(id,'login');const key=await first('nvo_cms_passkeys?credential_id=eq.'+enc(response?.id||''));if(!key||!(await member(key.user_id)))deny();
   const result=await verifyAuthenticationResponse({response,expectedChallenge:c.proof,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true,credential:{id:key.credential_id,publicKey:Buffer.from(key.public_key,'base64url'),counter:Number(key.counter),transports:key.transports}});
   if(!result.verified||!result.authenticationInfo.userVerified)deny();const updated=await patch('nvo_cms_passkeys?credential_id=eq.'+enc(key.credential_id)+'&counter=eq.'+key.counter,{counter:result.authenticationInfo.newCounter});if(updated.length!==1)deny();return makeSession(key.user_id,'passkey');
  },
  async registrationStart(s){if(!s)deny();const keys=await db('nvo_cms_passkeys?user_id=eq.'+s.user_id);const firstEnrollment=keys.length===0&&Date.parse(s.member.enroll_until)>Date.now();if(!firstEnrollment&&!(s.method==='passkey'&&Date.now()-Date.parse(s.created_at)<300000))deny();
   const options=await generateRegistrationOptions({rpName:'NVO',rpID,userName:s.user_id,userID:Buffer.from(s.user_id),attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'},excludeCredentials:keys.map(k=>({id:k.credential_id,transports:k.transports}))});return {id:await challenge('register',options.challenge,s.user_id,s.token_hash),options};
  },
  async registrationVerify(s,id,response){if(!s)deny();const c=await consume(id,'register');if(c.user_id!==s.user_id||c.session_hash!==s.token_hash)deny();const keys=await db('nvo_cms_passkeys?user_id=eq.'+s.user_id);if(!(keys.length===0&&Date.parse(s.member.enroll_until)>Date.now())&&!(s.method==='passkey'&&Date.now()-Date.parse(s.created_at)<300000))deny();
   const result=await verifyRegistrationResponse({response,expectedChallenge:c.proof,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true});if(!result.verified||!result.registrationInfo.userVerified)deny();const key=result.registrationInfo.credential;await post('nvo_cms_passkeys',{credential_id:key.id,user_id:s.user_id,public_key:Buffer.from(key.publicKey).toString('base64url'),counter:key.counter,transports:key.transports??[]});await patch('nvo_cms_members?user_id=eq.'+s.user_id,{enroll_until:null});await post('nvo_cms_audit',{actor:s.user_id,action:'passkey_registered'});return {ok:true};
  },
  async logout(token){if(/^[a-f0-9]{64}$/.test(token||''))await patch('nvo_cms_sessions?token_hash=eq.'+sessionHash(token),{revoked_at:new Date().toISOString()});}
 };
}
