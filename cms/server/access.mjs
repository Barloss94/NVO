import {createHash} from 'node:crypto';
const minute=60_000;
export const sessionHash=token=>createHash('sha256').update(token).digest('hex');
export function validSession(s,now=Date.now()){
 return Boolean(s&&s.revoked_at===null&&s.member?.active===true&&['editor','reviewer','admin'].includes(s.member.role)&&['passkey','email'].includes(s.method)&&Number.isFinite(Date.parse(s.created_at))&&Number.isFinite(Date.parse(s.last_seen))&&now>=Date.parse(s.created_at)&&now>=Date.parse(s.last_seen)&&now-Date.parse(s.created_at)<8*60*minute&&now-Date.parse(s.last_seen)<15*minute);
}
export function canReview(member,kind,action){return action==='submit'||(['admin','reviewer'].includes(member.role)&&(!['company','legal'].includes(kind)||member.role==='admin'));}
// All privileged data is fetched on the server. No service key belongs in Astro public env.
export function makeDb({url,key,fetcher=fetch}){
 if(!url||!key)throw new Error('CMS server configuration missing');
 const api=new URL(url);if(api.protocol!=='https:')throw new Error('CMS database URL must use HTTPS');
 return async (path,options={})=>{
  const res=await fetcher(new URL('/rest/v1/'+path,api),{signal:AbortSignal.timeout(15000),...options,headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',...options.headers}});
  if(!res.ok)throw new Error('Database operation failed');
  const body=await res.text();return body?JSON.parse(body):null;
 };
}
