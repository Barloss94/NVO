import {makeDb} from '../server/access.mjs';
const origin='https://barloss94.github.io';
const email='info@nvo.academy';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Vary':'Origin'};
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
// This endpoint only unlocks the browser-local mock CMS. It never issues CMS
// sessions, grants a database role or sends email. A production member is denied.
export function makeTestLogin({env,fetcher=fetch,database=null}){
 return async req=>{
  if(req.headers.get('origin')!==origin)return reply(403,{error:'Niet toegestaan.'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST'||!new URL(req.url).pathname.endsWith('/nvo-cms-test/login'))return reply(404,{error:'Niet gevonden.'});
  if(env.NVO_CMS_ENABLED==='true'||env.NVO_CMS_TEST_DISABLED==='true')return reply(503,{error:'Testlogin gesloten.'});
  try{
   if(!req.headers.get('content-type')?.startsWith('application/json'))return reply(400,{error:'Ongeldige aanvraag.'});
   const stream=req.body?.getReader();if(!stream)throw new Error('Empty request');
   let size=0;const chunks=[];for(;;){const {done,value}=await stream.read();if(done)break;size+=value.length;if(size>4096){await stream.cancel();throw new Error('Too large');}chunks.push(value);}
   const data=JSON.parse(await new Blob(chunks).text());
   if(typeof data.email!=='string'||data.email.trim().toLowerCase()!==email||typeof data.password!=='string'||data.password.length<1||data.password.length>256)return reply(401,{error:'E-mailadres of wachtwoord onjuist.'});
   const db=database||makeDb({url:env.SUPABASE_URL,key:env.SUPABASE_SERVICE_ROLE_KEY,fetcher});
   const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-cms-test-login',p_limit:5,p_seconds:900})});
   if(allowed!==true)return reply(429,{error:'Te veel pogingen. Probeer het later opnieuw.'});
   const response=await fetcher(new URL('/auth/v1/token?grant_type=password',env.SUPABASE_URL),{method:'POST',headers:{apikey:env.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password:data.password}),signal:AbortSignal.timeout(15000)});
   if(!response.ok)return reply(401,{error:'E-mailadres of wachtwoord onjuist.'});
   const result=await response.json(),user=result.user;
   if(!user?.id||user.email?.toLowerCase()!==email||!/^[a-f0-9-]{36}$/i.test(user.id))return reply(401,{error:'E-mailadres of wachtwoord onjuist.'});
   const members=await db('nvo_cms_members?user_id=eq.'+encodeURIComponent(user.id)+'&select=user_id');
   if(!Array.isArray(members)||members.length!==0)return reply(403,{error:'Testlogin gesloten.'});
   // Discard all Auth tokens. No production authorization is created.
   return reply(200,{ok:true,role:'demo-admin'});
  }catch{return reply(400,{error:'Inloggen niet gelukt. Probeer het later opnieuw.'});}
 };
}
