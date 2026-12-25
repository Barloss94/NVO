import {useEffect,useState} from 'react';
import type {DemoIdentity} from './DemoIdentitySwitcher';
type Call=(path:string,opts?:RequestInit)=>Promise<any>;
const base='/NVO/medewerkersportaal/';
const request=(body:unknown):RequestInit=>({headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
const supported=()=>typeof window!=='undefined'&&location.origin==='https://barloss94.github.io'&&location.pathname.startsWith(base)&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const decodeKey=(key:string)=>Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
export default function PortalPushControls({identity,call,general=false}:{identity:DemoIdentity;call:Call;general?:boolean}){
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[available,setAvailable]=useState(false);
 useEffect(()=>{
  let active=true;setAvailable(supported());if(!supported())return;
  (async()=>{try{
   const registration=await navigator.serviceWorker.getRegistration(base);
   const sub=registration?.scope===location.origin+base?await registration.pushManager.getSubscription():null;
   if(sub){const result=await call('push-status',request({endpoint:sub.endpoint}));if(active)setEnabled(result.subscribed===true);}
  }catch{if(active)setMessage('Pushstatus opvragen is niet gelukt.');}})();
  return()=>{active=false;};
 },[identity.id]);
 if(!available)return null;
 const enable=async()=>{
  if(busy)return;setBusy(true);setMessage('');
  try{
   const permission=await Notification.requestPermission();
   if(permission!=='granted')throw Error('Meldingen zijn niet toegestaan in je browser.');
   const {publicKey}=await call('push-key');
   if(typeof publicKey!=='string')throw Error('Pushmeldingen zijn nog niet beschikbaar.');
   const registration=await navigator.serviceWorker.register(base+'portal-sw.js',{scope:base});
   // wait for this portal's own worker; never use another repository's worker
   const ready=await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Meldingen konden niet op tijd worden geactiveerd.')),15000))]);
   if(ready.scope!==registration.scope||registration.scope!==location.origin+base)throw Error('Meldingen konden niet worden geactiveerd.');
   const sub=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(publicKey)});
   await call('push-subscribe',request(sub.toJSON()));
   setEnabled(true);setMessage('Pushmeldingen voor dit testaccount staan aan (30 dagen).');
  }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 };
 const disable=async()=>{
  if(busy)return;setBusy(true);setMessage('');
  try{
   const registration=await navigator.serviceWorker.getRegistration(base);
   const sub=registration?.scope===location.origin+base?await registration.pushManager.getSubscription():null;
   if(sub)await call('push-unsubscribe',request({endpoint:sub.endpoint}));
   setEnabled(false);setMessage('Pushmeldingen voor dit testaccount staan uit.');
  }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 };
 const testPush=async()=>{
  if(busy||!enabled)return;setBusy(true);setMessage('');
  let sub:PushSubscription|null=null;
  try{
   const registration=await navigator.serviceWorker.getRegistration(base);
   sub=registration?.scope===location.origin+base?await registration.pushManager.getSubscription():null;
   if(!sub){setEnabled(false);throw Error('Zet meldingen voor dit apparaat opnieuw aan.');}
   const result=await call('push-test',request({endpoint:sub.endpoint}));
   if(result.accepted!==true)throw Error('Testmelding kon niet worden aangeboden.');
   setMessage('Testmelding aangeboden aan de pushdienst. Controleer of je de melding op dit apparaat ontvangt.');
  }catch(e){const status=(e as {status?:number}).status;if(status===409||status===410)setEnabled(false);if(status===410&&sub)await sub.unsubscribe().catch(()=>false);setMessage((e as Error).message);}finally{setBusy(false);}
 };
 return <section className="nvo-card grid gap-2"><h3 className="font-semibold">{general?'Pushmeldingen':'Aanwezigheidsmeldingen'}</h3><p className="text-sm">{general?'Ontvang belangrijke persoonlijke meldingen'+(identity.employeeId?' en check-in- en check-out-herinneringen':'')+' op dit apparaat, ook wanneer het proefportaal gesloten is. De melding zelf bevat geen persoonlijke details.':'Ontvang check-in- en check-out-herinneringen ook wanneer het proefportaal gesloten is.'}</p><div className="flex flex-wrap gap-2"><button type="button" className="nvo-button nvo-button--outline" disabled={busy} onClick={()=>void (enabled?disable():enable())}>{busy?'Bezig…':enabled?'Pushmeldingen uitzetten':'Pushmeldingen aanzetten'}</button>{enabled&&<button type="button" className="nvo-button nvo-button--outline" disabled={busy} onClick={()=>void testPush()}>Testmelding versturen</button>}</div>{message&&<p role="status">{message}</p>}</section>;
}
