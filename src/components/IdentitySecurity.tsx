import {useEffect,useRef,useState} from 'react';
type Call=(path:string,opts?:RequestInit)=>Promise<any>;
type Session={id:string;createdAt:string;expiresAt:string;current:boolean};
const button='nvo-button nvo-button--outline';
const stamp=(v:string)=>new Date(v).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'});
export default function IdentitySecurity({call}:{call:Call}){
 const [rows,setRows]=useState<Session[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const mounted=useRef(true),revision=useRef(0);
 const run=async(id?:string)=>{
  const seq=++revision.current;setBusy(true);setError('');setNotice('');
  try{
   const result=await call(id?'identity-session-revoke':'identity-sessions',id?{headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}:undefined);
   if(mounted.current&&seq===revision.current){setRows(result.sessions);if(id)setNotice('Andere testsessie ingetrokken.');}
  }catch(e){if(mounted.current&&seq===revision.current){setError((e as Error).message);setRows(null);}}
  finally{if(mounted.current&&seq===revision.current)setBusy(false);}
 };
 useEffect(()=>{mounted.current=true;void run();return()=>{mounted.current=false;revision.current++;};},[]);
 return <section aria-label="Accountbeveiliging" className="border rounded-lg p-3 grid gap-3"><h3 className="font-bold">Accountbeveiliging en testsessies</h3>
 <p className="text-sm">Deze virtuele identiteit gebruikt de bestaande testlogin. Er is geen afzonderlijk wachtwoord of passkey; echte accountbeveiliging blijft buiten deze test.</p>
 <p className="text-sm">Bij echte persoonlijke accounts krijgen passkeys voorrang, met e-mailverificatie als terugvaloptie.</p>
 <button type="button" className={button} disabled={busy} onClick={()=>void run()}>Testsessies vernieuwen</button>
 {rows?.map(r=><article key={r.id} className="border rounded-lg p-3 grid gap-2"><strong>{r.current?'Huidige testsessie':'Andere testsessie'}</strong><p className="text-sm">Gestart: {stamp(r.createdAt)} · Geldig tot: {stamp(r.expiresAt)}</p>{!r.current&&<button type="button" className={button} disabled={busy} onClick={()=>{if(window.confirm('Deze andere testsessie intrekken?'))void run(r.id);}}>Testsessie intrekken</button>}</article>)}
 {rows?.length===0&&<p>Geen actieve testsessies.</p>}{rows===null&&!error&&<p>Testsessies laden…</p>}
 {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
 <p className="text-sm">Intrekken blokkeert die virtuele sessie, niet het bestaande ouderaccount. Via de testaccountwisselaar kan de bevoegde tester opnieuw een identiteit selecteren.</p></section>;
}
