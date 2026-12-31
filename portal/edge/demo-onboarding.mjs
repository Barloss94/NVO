// Isolated demo dossiers; no personnel account, payroll record or production release.
export const onboardingRoles=['verkeersregelaar','coordinator','planner','management','brl','overig'];
import {onboardingCategories} from '../../src/lib/portal/onboarding-documents.mjs';
export {onboardingCategories};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const clean=(v,max)=>typeof v==='string'&&v===v.trim()&&v.length>=1&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const fieldList='id,dossier_id,name,category,bytes,created_at,scan_status,attempts,next_attempt_at,review_status,reviewed_at';
const projectTable='nvo_portal_demo_onboardings';
const fileTable='nvo_portal_demo_onboarding_files';
const result=(status,body)=>({status,body});
const fail=(status,error)=>result(status,{error});
const presentFile=f=>Object.fromEntries(fieldList.split(',').map(k=>[k,f[k]]));
const presentDossier=d=>({id:d.id,name:d.name,role:d.role,created_at:d.created_at});
const rpc=(db,operation,payload)=>db('rpc/nvo_onboarding_'+operation,{method:'POST',body:JSON.stringify(payload)});
const first=rows=>Array.isArray(rows)?rows[0]:null;
const validKey=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function onboardingEnabled(env){
 return env.NVO_PORTAL_ONBOARDING_TEST==='true'&&env.NVO_CMS_ENABLED!=='true'&&env.NVO_CMS_TEST_DISABLED!=='true'&&env.NVO_PORTAL_DEMO_DISABLED!=='true';
}
// DB-controlled activation, fail closed. Explicit environment disable always wins.
export async function onboardingEnvironment(env,db){
 if(env.NVO_PORTAL_ONBOARDING_TEST==='false'||env.NVO_CMS_ENABLED==='true'||env.NVO_CMS_TEST_DISABLED==='true'||env.NVO_PORTAL_DEMO_DISABLED==='true')return {...env,NVO_PORTAL_ONBOARDING_TEST:'false'};
 try{return {...env,NVO_PORTAL_ONBOARDING_TEST:(await db('rpc/nvo_onboarding_is_enabled',{method:'POST',body:'{}'}))===true?'true':'false'};}
 catch{return {...env,NVO_PORTAL_ONBOARDING_TEST:'false'};}
}
export const onboardingOperations=['onboarding-list','onboarding-create','onboarding-upload','onboarding-review','onboarding-retry'];
const pathFor=(user,id)=>user+'/onboarding/'+id;

export async function onboardingOperation({env,identity,user,operation,req,db,store,boundedBytes,validFile,hash}){
 if(!onboardingEnabled(env))return fail(404,'Personeelsintake is nog niet beschikbaar.');
 if(identity?.role!=='admin'||!uuid(user))return fail(403,'Geen toegang tot personeelsintake.');
 try{
  if(operation==='onboarding-list'){
   const [dossiers,files]=await Promise.all([
    db(projectTable+'?user_id=eq.'+user+'&select=id,name,role,created_at&order=created_at.desc&limit=10'),
    db(fileTable+'?user_id=eq.'+user+'&select='+fieldList+'&order=created_at.asc&limit=200')
   ]);
   return result(200,{dossiers:dossiers.map(presentDossier),files:files.map(presentFile),scannerConfigured:env.NVO_PORTAL_SCAN_MODE==='scanner'});
  }
  if(operation==='onboarding-create'||operation==='onboarding-review'||operation==='onboarding-retry'){
   let input;try{input=JSON.parse(new TextDecoder().decode(await boundedBytes(req,4096)));}catch{return fail(400,'Ongeldige aanvraag.');}
   if(operation==='onboarding-create'){
    if(!uuid(input?.id)||!clean(input?.name,100)||!onboardingRoles.includes(input?.role)||input?.fictional!==true)return fail(400,'Vul een fictieve medewerker en functie in.');
    const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-onboarding-create:'+user,p_limit:30,p_seconds:3600})});
    if(allowed!==true)return fail(429,'Te veel aanvragen. Probeer later.');
    const d=first(await rpc(db,'create',{p_user:user,p_id:input.id,p_name:input.name,p_role:input.role}));
    return d?result(201,{dossier:presentDossier(d)}):fail(409,'Dossier bestaat al met andere gegevens of het testmaximum van 10 dossiers is bereikt.');
   }
   if(!uuid(input?.dossier)||!uuid(input?.id)||input?.fictional!==true)return fail(400,'Ongeldige aanvraag.');
   const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-onboarding-actions:'+user,p_limit:120,p_seconds:3600})});
   if(allowed!==true)return fail(429,'Te veel aanvragen. Probeer later.');
   if(operation==='onboarding-retry'){
    const f=first(await rpc(db,'retry',{p_user:user,p_dossier:input.dossier,p_id:input.id}));
    return f?result(200,{file:presentFile(f),releaseEligible:false}):fail(409,'Alleen een mislukte scan kan opnieuw worden ingepland.');
   }
   if(!['approved','rejected'].includes(input?.decision))return fail(400,'Ongeldige proefbeoordeling.');
   const f=first(await rpc(db,'review',{p_user:user,p_dossier:input.dossier,p_id:input.id,p_decision:input.decision}));
   return f?result(200,{file:presentFile(f),releaseEligible:false}):fail(409,'Alleen een schoon, onbeoordeeld document kan worden beoordeeld.');
  }
  if(operation!=='onboarding-upload')return fail(404,'Niet gevonden.');
  const q=new URL(req.url).searchParams,dossier=q.get('dossier'),id=q.get('id'),name=q.get('name'),category=q.get('category');
  if(!uuid(dossier)||!uuid(id)||!clean(name,120)||/[\/\\]/.test(name)||!onboardingCategories.includes(category)||q.get('fictional')!=='yes')return fail(400,'Ongeldig document of dossier.');
  if(req.headers.get('content-type')!=='application/octet-stream')return fail(415,'Ongeldig bestandstype.');
  // Check ownership before buffering or persisting any bytes.
  const owner=await db(projectTable+'?id=eq.'+dossier+'&user_id=eq.'+user+'&select=id');
  if(owner?.length!==1)return fail(404,'Dossier niet beschikbaar.');
  const allowed=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-onboarding-upload:'+user,p_limit:80,p_seconds:3600})});
  if(allowed!==true)return fail(429,'Te veel uploads. Probeer later.');
  let bytes;try{bytes=await boundedBytes(req);}catch{return fail(413,'Kies een volledig bestand van 1 byte tot 25 MB.');}
  if(!validFile(name,bytes))return fail(415,'Kies een geldige PDF, PNG, JPG of TXT.');
  const digest=await hash(bytes),lease=crypto.randomUUID();
  const reserved=first(await rpc(db,'reserve',{p_user:user,p_dossier:dossier,p_id:id,p_name:name,p_category:category,p_bytes:bytes.length,p_sha:digest,p_lease:lease}));
  if(!reserved)return fail(409,'Bestandsgegevens gewijzigd of het maximum van 20 documenten per dossier is bereikt.');
  if(reserved.lease_token!==lease){
   // A previous response may have been lost. Do not duplicate or overwrite a queued file.
   if(reserved.scan_status==='uploading'||reserved.scan_status==='upload_error')return fail(409,'Upload wordt nog verwerkt. Vernieuw het dossier en probeer zo nodig later opnieuw.');
   return result(200,{file:presentFile(reserved),releaseEligible:false});
  }
  const path=pathFor(user,id);
  let stored=false;
  try{
   const response=await store(path,{method:'POST',headers:{'Content-Type':'application/octet-stream','x-upsert':'false'},body:bytes});
   stored=response.ok;
  }catch{}
  // If a previous upload succeeded but acknowledgement was lost, verify the existing
  // immutable object with a bounded read and SHA-256. Never overwrite or delete it.
  if(!stored){
   try{
    const response=await store(path,{method:'GET'});
    if(response.ok){const existing=await boundedBytes(response);stored=existing.length===bytes.length&&await hash(existing)===digest;}
   }catch{}
  }
  const f=first(await rpc(db,'uploaded',{p_user:user,p_id:id,p_lease:lease,p_ok:stored}));
  if(!f)return fail(409,'Uploadstatus wordt hersteld. Vernieuw het dossier.');
  if(!stored)return fail(502,'Opslaan mislukt. Selecteer hetzelfde bestand om opnieuw te proberen.');
  return result(201,{file:presentFile(f),releaseEligible:false});
 }catch{return fail(503,'Personeelsintake tijdelijk niet beschikbaar. Vernieuw het dossier.');}
}

// Protected scheduled job: a single database lease and exactly one object per invocation.
// The worker never returns document data, secret values or hashes to callers.
export async function onboardingJob({env,req,db,store,boundedBytes,hash,scanBytes}){
 if(!onboardingEnabled(env)||env.NVO_PORTAL_SCAN_MODE!=='scanner')return fail(503,'Scanwachtrij niet actief.');
 const ticket=req.headers.get('x-nvo-onboarding-job');
 if(req.method!=='POST'||!validKey(ticket))return fail(403,'Niet toegestaan.');
 try{
  const ticketHash=await hash(new TextEncoder().encode(ticket));
  if(await rpc(db,'consume_ticket',{p_hash:ticketHash})!==true)return fail(403,'Niet toegestaan.');
  const lease=crypto.randomUUID();
  const f=first(await rpc(db,'claim',{p_lease:lease}));
  if(!f)return result(200,{processed:false});
  let scan='error';
  try{
   if(uuid(f.id)&&uuid(f.user_id)&&f.lease_token===lease){
    const object=await store(pathFor(f.user_id,f.id),{method:'GET'});
    if(object.ok){
     const bytes=await boundedBytes(object);
     if(bytes.length===f.bytes&&await hash(bytes)===f.sha256){
      const response=await scanBytes(env,bytes,f.sha256);
      if(response==='clean'||response==='blocked')scan=response;
     }
    }
   }
  }catch{}
  const saved=first(await rpc(db,'finish',{p_id:f.id,p_lease:lease,p_result:scan}));
  return saved?result(200,{processed:true,status:saved.scan_status}):fail(409,'Scanlease verlopen.');
 }catch{return fail(503,'Scanwachtrij tijdelijk niet beschikbaar.');}
}

