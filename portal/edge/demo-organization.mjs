import {securityEnabled,staffName} from './demo-profile-details.mjs';
import {employeeView,shiftPosts} from '../../src/lib/portal/planning.mjs';
import {registeredDemoIdentity} from './demo-identities.mjs';
import {hasServiceCoordination} from './demo-planning-authority.mjs';

export const organizationEnabled=env=>securityEnabled(env)&&env.NVO_PORTAL_ORGANIZATION_TEST==='true';
export const organizationOperations=['organization-view','organization-change'];
const admin=i=>i.id==='admin'&&i.role==='admin';
const planner=i=>i.id==='planner'&&i.role==='planner';
const staff=i=>!!i.employeeId;
const err=(status,error)=>({status,error});
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.split(',').sort().join(',');
const clean=(v,max=120,min=1)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max&&!/[\x00-\x08\x0b-\x1f\x7f]/.test(v);
const date=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const day=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const types=['document','certificate','task','material','expense','absence','training'];
const categories=['personnel','contract','payroll','certificate','knowledge','announcement','instruction','other'];
const publicCategories=['knowledge','announcement','instruction'];
const ownViews=(planning,i)=>staff(i)?employeeView(planning,i.employeeId,planning.deployment?hasServiceCoordination(planning,i):i.role==='coordinator').filter(v=>v.shift.status==='published'):[];
export function staffDirectory(data,roster,i,planning,visible){
 const full=admin(i)||planner(i)||hasServiceCoordination(planning,i);
 const ids=new Set([i.employeeId,...(visible?.shifts??[]).map(s=>s.coordinator),...(visible?.assignments??[]).map(a=>a.employee)]);
 return roster.filter(p=>staff(p)&&(full||ids.has(p.employeeId))).map(p=>({id:p.employeeId,name:staffName(data,p)}));
}
export async function fetchOrganizationContext(db,env,user,i,planning,visible,now){
 const [row]=await db('nvo_portal_demo_profile?user_id=eq.'+encodeURIComponent(user)+'&select=state');
 const registry=await db('nvo_portal_demo_identities?enabled=eq.true&select=id,role,employee_id,enabled');
 return {directory:staffDirectory(row?.state??{},registry.map(r=>registeredDemoIdentity(env,r)).filter(Boolean),i,planning,visible),actions:organizationActions(row?.state??{},planning,i,now)};
}
function scopeValid(s,planning,roster){
 if(!exact(s,'type,id')||typeof s.id!=='string')return false;
 if(s.type==='company')return s.id==='';
 if(s.type==='person')return roster.some(p=>p.employeeId===s.id);
 if(s.type==='project')return planning.projects.some(p=>p.id===s.id);
 if(s.type==='shift')return planning.shifts.some(p=>p.id===s.id);
 // A post is always tied to its exact service, not a reusable post template.
 if(s.type==='post'){const [shift,post,...rest]=s.id.split(':');return !rest.length&&planning.shifts.some(p=>p.id===shift&&shiftPosts(planning,p).some(q=>q.id===post));}
 return false;
}
function docAllowed(r,i,views){
 if(admin(i))return true;
 if(r.status!=='published')return false;
 if(r.scope.type==='person')return r.scope.id===i.employeeId;
 if(!publicCategories.includes(r.category))return false;
 if(planner(i))return true;
 if(!staff(i))return false;
 if(r.scope.type==='company')return true;
 return views.some(v=>r.scope.type==='project'?r.scope.id===v.project.id:r.scope.type==='shift'?r.scope.id===v.shift.id:r.scope.type==='post'?v.posts.some(p=>r.scope.id===v.shift.id+':'+p.id):false);
}
function view(state,data,version,i,roster,planning,now){
 const views=ownViews(planning,i),manager=admin(i);
 const records=state.records.flatMap(r=>{
  if(r.kind==='document'){
   if(!docAllowed(r,i,views))return [];
   if(manager)return [{...r,confirmations:r.confirmations.map(c=>({...c,name:roster.find(p=>p.id===c.actor&&staff(p))?staffName(data,roster.find(p=>p.id===c.actor)):c.actor}))}];
   // A previous draft cannot disclose later edits or other people's acknowledgements.
   const v=r.revisions.find(v=>v.number===r.publishedVersion);
   if(!v)return [];
   return [{id:r.id,kind:r.kind,title:v.title,category:r.category,scope:r.scope,status:r.status,confirmation:v.confirmation,publishedVersion:v.number,revisions:[v],confirmations:r.confirmations.filter(c=>c.actor===i.id),history:[]}];
  }
  if(manager||r.person===i.employeeId){
   const article=r.kind==='material'&&(state.materialCatalog??[]).find(x=>x.id===r.catalogId);
   return [article?{...r,title:article.title,category:article.category}:r];
  }
  if(planner(i)&&r.kind==='certificate')return [{id:r.id,kind:r.kind,person:r.person,title:r.title,start:r.start,end:r.end,status:r.status,history:[]}];
  return [];
 });
 return {status:200,version,actions:organizationActions(data,planning,i,now),asOf:day(now),manager,planner:planner(i),employee:staff(i)?i.employeeId:null,
  roster:manager||planner(i)?staffDirectory(data,roster,i,planning,planning):[],
  scopes:manager?{projects:planning.projects.map(p=>({id:p.id,name:p.name})),shifts:planning.shifts.map(s=>({id:s.id,name:s.date+' · '+(planning.projects.find(p=>p.id===s.project)?.name??'Dienst')})),posts:planning.shifts.flatMap(s=>shiftPosts(planning,s).map(p=>({id:s.id+':'+p.id,name:s.date+' · '+p.name})))}:null,
  materialCatalog:manager?(state.materialCatalog??[]):[],records};
}
// A compact, role-filtered dashboard summary. No record text, contacts or identity list.
export function organizationActions(data,planning,i,now){
 const own=ownViews(planning,i),today=day(now),counts={};
 const add=k=>{counts[k]=(counts[k]??0)+1;};
 for(const r of data.organization?.records??[]){
  if(r.kind==='document'){
   if(admin(i)){if(r.status!=='archived'&&r.revisions.at(-1)?.number!==r.publishedVersion)add('document');}
   else if(staff(i)&&docAllowed(r,i,own)){
    const v=r.revisions.find(x=>x.number===r.publishedVersion);
    if(v&&v.confirmation!=='none'&&!r.confirmations.some(c=>c.actor===i.id&&c.number===v.number))add('document');
   }
   continue;
  }
  if(r.kind==='certificate'&&r.status==='active'&&(admin(i)||planner(i)||r.person===i.employeeId)&&Date.parse(r.end)-Date.parse(today)<=30*86400000){add('certificate');continue;}
  if(admin(i)){
   if(r.kind==='expense'&&r.status==='pending'||r.kind==='absence'&&r.status==='reported'||r.kind==='material'&&r.status==='return-requested'||r.kind==='training'&&r.status==='acknowledged')add(r.kind);
  }else if(staff(i)&&r.person===i.employeeId){
   if(r.kind==='task'&&r.status==='open'||r.kind==='material'&&r.status==='issued'||r.kind==='training'&&r.status==='planned')add(r.kind);
  }
 }
 return counts;
}
function requireValid(condition,message='Ongeldige invoer.'){if(!condition)throw Error(message);}
const label=(v,max=120)=>{requireValid(clean(v,max));return v.trim();};
const optional=(v,max=500)=>{requireValid(clean(v,max,0));return v.trim();};
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export async function organizationOperation({data,identity:i,operation,input,now,version,commit,db,user,roster,planning,planVersion}){
 const state=data.organization??{records:[]},output=v=>view(state,data,v,i,roster,planning,now);
 if(operation==='organization-view')return output(version);
 if(!exact(input,'version,action,record')||input.version!==version)return err(409,'Gegevens gewijzigd. Vernieuw eerst.');
 const rate=await db('rpc/nvo_cms_rate',{method:'POST',body:JSON.stringify({p_key:'nvo-portal-organization:'+user+':'+i.id,p_limit:120,p_seconds:3600})});
 if(rate!==true)return err(429,'Te veel wijzigingen. Probeer later.');
 const {action,record:r}=input,manager=admin(i),at=now.toISOString(),owned=p=>staff(i)&&p===i.employeeId;
 const history=(action,extra={})=>({at,actor:i.id,action,...extra});
 const person=p=>roster.some(x=>x.employeeId===p);
 let planBound=false;
 try{
  requireValid(typeof action==='string'&&r&&typeof r==='object'&&!Array.isArray(r));
  if(action.startsWith('catalog-')){
   if(!manager)return err(403,'Geen bevoegdheid.');
   const catalog=state.materialCatalog??=[];
   if(action==='catalog-create'||action==='catalog-update'){
    requireValid(exact(r,action==='catalog-create'?'title,category,description':'id,title,category,description')&&['clothing','equipment'].includes(r.category));
    const title=label(r.title),description=optional(r.description,500);
    requireValid(!catalog.some(x=>x.id!==r.id&&x.category===r.category&&x.title.toLocaleLowerCase('nl-NL')===title.toLocaleLowerCase('nl-NL')),'Dit artikel bestaat al in de catalogus.');
    if(action==='catalog-create'){
     requireValid(catalog.length<120,'De testcatalogus is vol.');
     catalog.push({id:crypto.randomUUID(),title,category:r.category,description,active:true,history:[history(action)]});
    }else{
     const item=catalog.find(x=>x.id===r.id);if(!item)return err(404,'Artikel niet beschikbaar.');
     requireValid(item.history.length<180,'De historie van dit testartikel is vol.');
     item.history.push(history(action,{previous:{title:item.title,category:item.category,description:item.description}}));
     Object.assign(item,{title,category:r.category,description});
    }
   }else if(action==='catalog-archive'||action==='catalog-restore'){
    requireValid(exact(r,'id'));
    const item=catalog.find(x=>x.id===r.id);if(!item)return err(404,'Artikel niet beschikbaar.');
    requireValid(item.history.length<180&&item.active===(action==='catalog-archive'),'Deze actie is niet meer beschikbaar.');
    item.active=action==='catalog-restore';item.history.push(history(action));
   }else return err(400,'Ongeldige catalogusactie.');
  }else if(action==='material-issue'||action==='material-edit'){
   if(!manager)return err(403,'Geen bevoegdheid.');
   const issuing=action==='material-issue';
   requireValid(exact(r,issuing?'person,catalogId,size,characteristic,quantity,note':'id,catalogId,size,characteristic,quantity,note')&&integer(r.quantity,1,100));
   const item=issuing?null:state.records.find(x=>x.id===r.id&&x.kind==='material');
   if(!issuing&&!item)return err(404,'Uitgifte niet beschikbaar.');
   requireValid(issuing||item.status!=='returned'&&item.history.length<180,'Deze uitgifte kan niet meer worden gewijzigd.');
   const article=(state.materialCatalog??[]).find(x=>x.id===r.catalogId);
   requireValid(issuing?article?.active:item.catalogId?article?.id===item.catalogId:article?.active||r.catalogId==='','Selecteer een geldig catalogusartikel.');
   const details={size:optional(r.size,40),characteristic:optional(r.characteristic,120),quantity:r.quantity,note:optional(r.note)};
   if(issuing){
    requireValid(person(r.person)&&state.records.length<160,'Medewerker onbekend of het testregister is vol.');
    state.records.push({id:crypto.randomUUID(),kind:'material',person:r.person,catalogId:article.id,title:article.title,...details,status:'issued',createdAt:at,history:[history('create')]});
   }else{
    item.history.push(history(action,{previous:{catalogId:item.catalogId??'',size:item.size??'',characteristic:item.characteristic??'',quantity:item.quantity,note:item.note??''}}));
    Object.assign(item,details,article?{catalogId:article.id}:{});
   }
  }else if(action==='create'){
   requireValid(types.includes(r.kind)&&state.records.length<160,'Het testregister is vol of het soort is onbekend.');
   let next={id:crypto.randomUUID(),kind:r.kind,createdAt:at,history:[history('create')]};
   if(r.kind==='document'){
    if(!manager)return err(403,'Geen bevoegdheid.');
    requireValid(exact(r,'kind,title,category,scope,text,confirmation')&&categories.includes(r.category)&&scopeValid(r.scope,planning,roster)&&['none','read','sign'].includes(r.confirmation));
    requireValid(r.scope.type==='person'||publicCategories.includes(r.category),'Personeelsdocumenten moeten aan één medewerker zijn gekoppeld.');
    planBound=['project','shift','post'].includes(r.scope.type)&&planVersion!==null;
    const revision={number:1,title:label(r.title),text:label(r.text,6000),confirmation:r.confirmation,at,actor:i.id};
    next={...next,title:revision.title,category:r.category,scope:r.scope,status:'draft',revisions:[revision],publishedVersion:null,confirmations:[]};
   }else{
    requireValid(person(r.person));
    if(['expense','absence'].includes(r.kind)){if(!owned(r.person))return err(403,'Alleen voor jezelf.');}
    else if(!manager)return err(403,'Geen bevoegdheid.');
    next={...next,person:r.person};
    if(r.kind==='certificate'){
     requireValid(exact(r,'kind,person,title,start,end')&&date(r.start)&&date(r.end)&&r.end>=r.start);
     next={...next,title:label(r.title),start:r.start,end:r.end,status:'active'};
    }else if(r.kind==='task'){
     requireValid(exact(r,'kind,person,title,due,note')&&date(r.due));
     next={...next,title:label(r.title),due:r.due,note:optional(r.note),status:'open'};
    }else if(r.kind==='material'){
     requireValid(exact(r,'kind,person,title,size,quantity')&&integer(r.quantity,1,100));
     next={...next,title:label(r.title),size:optional(r.size,40),quantity:r.quantity,status:'issued'};
    }else if(r.kind==='expense'){
     requireValid(exact(r,'kind,person,category,date,cents,note')&&['travel','parking','meal','other'].includes(r.category)&&date(r.date)&&r.date<=day(now)&&integer(r.cents,1,1000000));
     next={...next,title:'Declaratie',date:r.date,cents:r.cents,category:r.category,note:label(r.note,500),status:'pending'};
    }else if(r.kind==='absence'){
     requireValid(exact(r,'kind,person,start,end')&&date(r.start)&&(!r.end||date(r.end)&&r.end>=r.start)&&r.start<=day(now));
     requireValid(!state.records.some(x=>x.kind==='absence'&&x.person===r.person&&x.status==='reported'),'Er staat al een open afwezigheidsmelding.');
     next={...next,title:'Afwezigheidsmelding',start:r.start,end:r.end||null,status:'reported'};
    }else{
     requireValid(exact(r,'kind,person,title,date,note')&&date(r.date));
     next={...next,title:label(r.title),date:r.date,note:optional(r.note),status:'planned'};
    }
   }
   state.records.push(next);
  }else{
   const item=state.records.find(x=>x.id===r.id);
   if(!item||!manager&&!(item.kind==='document'?docAllowed(item,i,ownViews(planning,i)):owned(item.person)))return err(404,'Onderdeel niet beschikbaar.');
   requireValid(item.history.length<180,'De historie van dit testonderdeel is vol.');
   if(item.kind==='document'){
    if(action==='revise'){
     if(!manager)return err(403,'Geen bevoegdheid.');
     requireValid(exact(r,'id,title,text,confirmation')&&item.status!=='archived'&&item.revisions.length<20&&['none','read','sign'].includes(r.confirmation));
     item.revisions.push({number:item.revisions.length+1,title:label(r.title),text:label(r.text,6000),confirmation:r.confirmation,at,actor:i.id});
    }else if(action==='publish'){
     if(!manager)return err(403,'Geen bevoegdheid.');
     requireValid(exact(r,'id,number')&&item.status!=='archived'&&item.revisions.at(-1).number===r.number&&item.publishedVersion!==r.number&&scopeValid(item.scope,planning,roster));
     planBound=['project','shift','post'].includes(item.scope.type);
     requireValid(!planBound||planVersion!==null,'Sla eerst de bijbehorende proefplanning op.');
     item.publishedVersion=r.number;item.status='published';item.title=item.revisions.at(-1).title;
    }else if(action==='archive'){
     if(!manager)return err(403,'Geen bevoegdheid.');
     requireValid(exact(r,'id')&&item.status!=='archived');item.status='archived';
    }else if(action==='confirm'){
     requireValid(exact(r,'id,number,mode,accepted')&&r.accepted===true&&staff(i)&&item.status==='published'&&item.publishedVersion===r.number);
     const rev=item.revisions.find(x=>x.number===r.number);
     requireValid(rev.confirmation!=='none'&&rev.confirmation===r.mode&&!item.confirmations.some(c=>c.actor===i.id&&c.number===r.number),'Geen open bevestiging.');
     item.confirmations.push({actor:i.id,number:r.number,mode:r.mode,at});
     planBound=['project','shift','post'].includes(item.scope.type);
     requireValid(!planBound||planVersion!==null,'Sla eerst de bijbehorende proefplanning op.');
    }else return err(400,'Ongeldige documentactie.');
   }else{
    const transitions={
     certificate:{revoke:['active','revoked',true]},
     task:{complete:['open','completed',false],reopen:['completed','open',true]},
     material:{acknowledge:['issued','received',false],requestReturn:['received','return-requested',false],return:['return-requested','returned',true]},
     expense:{approve:['pending','approved',true],reject:['pending','rejected',true],withdraw:['pending','withdrawn',false]},
     absence:{close:['reported','closed',true]},
     training:{acknowledge:['planned','acknowledged',false],complete:['acknowledged','completed',true],cancel:['planned','cancelled',true]}
    },t=transitions[item.kind]?.[action];
    if(!t||item.status!==t[0]&&!(item.kind==='material'&&action==='return'&&['issued','received'].includes(item.status)))return err(400,'Deze actie is niet meer beschikbaar.');
    if(t[2]?!manager:!owned(item.person))return err(403,'Geen bevoegdheid.');
    if(action==='reject'||action==='approve'){
     requireValid(exact(r,'id,note'));item.decisionNote=action==='reject'?label(r.note,500):optional(r.note);
    }else if(action==='close'){
     requireValid(exact(r,'id,end')&&date(r.end)&&r.end>=item.start&&r.end<=day(now));item.end=r.end;
    }else requireValid(exact(r,'id'));
    item.status=t[1];
   }
   item.history.push(history(action,action==='publish'||action==='confirm'?{number:r.number}:{}));
  }
  data.organization=state;
  const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
  requireValid(bytes(state)<450000&&bytes(data)<1200000,'Het geïsoleerde testregister is vol.');
 }catch(e){return err(400,e.message);}
 if(!await commit(planBound))return err(409,'Gegevens of planning gewijzigd. Vernieuw eerst.');
 return output(version+1);
}
