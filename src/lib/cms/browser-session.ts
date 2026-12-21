// Isolated, opaque, tab-scoped credentials; no password, localStorage or cookies.
// GitHub Pages shares its origin with other repositories: use only the demo token there.
export type CmsMode = 'demo' | 'live';
type Session = {token:string;started:number;last:number};
const IDLE=15*60_000, MAX=8*60*60_000;
const modes:CmsMode[]=['demo','live'];
const sessions:Record<CmsMode,Session|null>={demo:null,live:null};
const listeners=new Set<()=>void>();
const timers:Partial<Record<CmsMode,ReturnType<typeof setTimeout>>>={};
const lastPing:Record<CmsMode,number>={demo:0,live:0};
const key=(mode:CmsMode)=>'nvo.cms.v2.'+mode;
const valid=(s:Session|null,now=Date.now())=>Boolean(s&&/^[a-f0-9]{64}$/.test(s.token)&&Number.isFinite(s.started)&&Number.isFinite(s.last)&&s.started<=s.last&&s.last<=now&&now-s.last<IDLE&&now-s.started<MAX);
const browser=typeof window!=='undefined';
function permitted(mode:CmsMode){
 if(!browser)return false;
 return mode==='demo'?location.pathname.startsWith('/NVO/'):!location.pathname.startsWith('/NVO/');
}
function write(mode:CmsMode){
 if(!permitted(mode))return;
 try{const s=sessions[mode];if(s)sessionStorage.setItem(key(mode),JSON.stringify(s));else sessionStorage.removeItem(key(mode));}catch{/* memory fallback if storage is disabled */}
}
function schedule(mode:CmsMode){
 clearTimeout(timers[mode]);const s=sessions[mode];if(!s||!browser)return;
 timers[mode]=setTimeout(()=>{if(!valid(sessions[mode]))void logoutCms(mode);else schedule(mode);},Math.max(1,Math.min(s.last+IDLE,s.started+MAX)-Date.now()));
}
if(browser)for(const mode of modes){
 if(!permitted(mode))continue;
 try{const s=JSON.parse(sessionStorage.getItem(key(mode))||'null');if(valid(s)){sessions[mode]=s;schedule(mode);}else write(mode);}catch{write(mode);}
}
export function getCmsToken(mode:CmsMode){
 if(sessions[mode]&&!valid(sessions[mode])){setCmsToken(mode,'');}
 return sessions[mode]?.token||'';
}
export function setCmsToken(mode:CmsMode,token:string){
 if(token&&!/^[a-f0-9]{64}$/.test(token))throw new Error('Ongeldige sessie.');
 if((sessions[mode]?.token||'')===token)return;
 const now=Date.now();sessions[mode]=token?{token,started:now,last:now}:null;
 lastPing[mode]=now;write(mode);schedule(mode);
 for(const listener of listeners)listener();
}
export function touchCmsSession(mode:CmsMode,token:string){
 if(getCmsToken(mode)!==token||!token)return;
 const s=sessions[mode];if(!s)return;
 s.last=Date.now();write(mode);schedule(mode);
}
export function subscribeCmsSession(listener:()=>void){
 listeners.add(listener);return()=>{listeners.delete(listener);};
}
export function cmsSessionRequest(mode:CmsMode,path:string,token:string,options:RequestInit={}){
 const endpoint='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms'+(mode==='demo'?'-test':'')+'/';
 return fetch(endpoint+path,{...options,headers:{[mode==='demo'?'X-NVO-Test-Session':'X-NVO-Session']:token,...options.headers},credentials:'omit',cache:'no-store',redirect:'error'});
}
export async function logoutCms(mode:CmsMode){
 const token=sessions[mode]?.token||'';
 setCmsToken(mode,'');
 if(!token)return true;
 try{const response=await cmsSessionRequest(mode,'logout',token,{method:'POST'});return response.ok||response.status===401;}catch{return false;}
}
// Only real user activity refreshes the idle timer; no background keepalive.
if(browser){
 const activity=(event:Event)=>{
  if(!event.isTrusted||document.hidden)return;
  for(const mode of modes){
   const token=getCmsToken(mode);if(!token)continue;
   const now=Date.now();const previous=sessions[mode]!.last;
   if(now-previous>=1000)touchCmsSession(mode,token);
   if(now-lastPing[mode]<30_000)continue;
   lastPing[mode]=now;
   void cmsSessionRequest(mode,mode==='demo'?'session-status':'me',token,{method:mode==='demo'?'POST':'GET'}).then(r=>{
    if((r.status===401||r.status===403)&&getCmsToken(mode)===token)setCmsToken(mode,'');
   }).catch(()=>{});
  }
 };
 for(const name of ['pointerdown','keydown','pointermove','scroll'])document.addEventListener(name,activity,{passive:true,capture:true});
}
