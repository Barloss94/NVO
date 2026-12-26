// All requests use an authenticated parent session. Bind each operation to its original identity.
export function createDemoIdentityClient(request,clock=Date.now){
 let current=null,pending=null,generation=0,switching=false;
 async function select(id,renewalToken){
  const revision=++generation;
  switching=true;
  try{
   const result=await request('demo-identity-switch',{id,...(renewalToken?{renewalToken}:{})});
   if(typeof result?.token!=='string'||!Number.isFinite(result.expiresAt)||result.expiresAt<=clock())throw Error('Ongeldige testsessie');
   if(revision!==generation)throw Error('Testidentiteit gewijzigd');
   current={id,token:result.token,expiresAt:result.expiresAt,...(result.revocable?{revocable:true}:{})};
   return {...current};
  }finally{if(revision===generation)switching=false;}
 }
 return {
  async list(){return (await request('demo-identities',{})).identities;},
  select,
  current(){return current?{...current}:null;},
  clear(){generation++;current=null;pending=null;switching=false;},
  async token(id=current?.id){
   if(!current||current.id!==id||switching&&pending?.id!==id)throw Error('Testidentiteit gewijzigd');
   if(current.expiresAt-clock()>60000&&!switching)return current.token;
   if(!pending||pending.id!==id){
    const task=select(id,current.revocable?current.token:undefined);
    const entry={id,task};pending=entry;
    task.finally(()=>{if(pending===entry)pending=null;}).catch(()=>{});
   }
   const renewed=await pending.task;
   if(current?.id!==id||current?.token!==renewed.token||switching)throw Error('Testidentiteit gewijzigd');
   return renewed.token;
  }
 };
}
