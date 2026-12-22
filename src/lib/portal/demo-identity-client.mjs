// request(operation, body) must use the existing authenticated portal transport.
export function createDemoIdentityClient(request,clock=Date.now){
 let current=null,pending=null,generation=0;
 async function select(id){
  const revision=++generation;
  const result=await request('demo-identity-switch',{id});
  if(typeof result?.token!=='string'||!Number.isFinite(result.expiresAt)||result.expiresAt<=clock())throw Error('Ongeldige testsessie');
  if(revision!==generation)throw Error('Testidentiteit gewijzigd');
  current={id,token:result.token,expiresAt:result.expiresAt};
  return {...current};
 }
 return {
  async list(){return (await request('demo-identities',{})).identities;},
  select,
  current(){return current?{...current}:null;},
  clear(){generation++;current=null;pending=null;},
  async token(){
   if(!current)throw Error('Selecteer een testidentiteit');
   if(current.expiresAt-clock()>60000)return current.token;
   if(!pending){
    const id=current.id;
    const task=select(id);
    pending=task;
    task.finally(()=>{if(pending===task)pending=null;}).catch(()=>{});
   }
   const renewed=await pending;
   if(current?.token!==renewed.token)throw Error('Testidentiteit gewijzigd');
   return renewed.token;
  }
 };
}
