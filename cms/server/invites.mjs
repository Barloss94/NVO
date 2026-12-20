import {randomBytes} from 'node:crypto';
import {sessionHash} from './access.mjs';
const enc=encodeURIComponent;
export const validEmail=email=>typeof email==='string'&&email.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)&&!/[\r\n]/.test(email);
export const validPassword=password=>typeof password==='string'&&password.length>=14&&password.length<=128;
export function invitationService({db,origin,send,createUser,removeUser}){
 const post=(path,data,headers)=>db(path,{method:'POST',headers,body:JSON.stringify(data)});
 return {
  async invite(s,email,role){
   if(s.member.role!=='admin'||s.method!=='passkey'||Date.now()-Date.parse(s.created_at)>=300000||!validEmail(email)||!['editor','reviewer'].includes(role))throw new Error('Forbidden invitation');
   email=email.trim().toLowerCase();const token=randomBytes(32).toString('hex'),hash=sessionHash(token);
   const expires_at=new Date(Date.now()+48*3600000).toISOString();
   await post('nvo_cms_invites?on_conflict=email',{token_hash:hash,email,role,invited_by:s.user_id,expires_at,created_at:new Date().toISOString()},{Prefer:'resolution=merge-duplicates'});
   try{await send(email,origin+'/beheer/#invite='+token);}
   catch(e){await db('nvo_cms_invites?token_hash=eq.'+hash,{method:'DELETE'});throw e;}
   await post('nvo_cms_audit',{actor:s.user_id,action:'invite_sent'});return {ok:true};
  },
  async accept(token,password){
   if(!/^[a-f0-9]{64}$/.test(token||'')||!validPassword(password))throw new Error('Invalid invitation');
   const [invite]=await db('nvo_cms_invites?token_hash=eq.'+sessionHash(token)+'&expires_at=gt.'+enc(new Date().toISOString()),{method:'DELETE',headers:{Prefer:'return=representation'}});
   if(!invite||!['editor','reviewer'].includes(invite.role))throw new Error('Invalid invitation');
   const [issuer]=await db('nvo_cms_members?user_id=eq.'+invite.invited_by+'&active=eq.true&role=eq.admin&select=user_id');
   if(!issuer)throw new Error('Invalid invitation');
   // Email ownership proven by the emailed single-use token. Existing Auth users are never silently linked.
   const user=await createUser(invite.email,password);
   try{await post('nvo_cms_members',{user_id:user.id,role:invite.role,active:true,display_email:invite.email,enroll_until:new Date(Date.now()+48*3600000).toISOString()});}
   catch(e){await removeUser(user.id).catch(()=>{});throw e;}
   await post('nvo_cms_audit',{actor:invite.invited_by,action:'invite_accepted',target:user.id});return {ok:true};
  }
 };
}
