import {useEffect,useState} from 'react';
type Identity={id:string;label:string;role:string};
type Session={id:string;token:string;expiresAt:number};
type Client={list():Promise<Identity[]>;select(id:string):Promise<Session>;current():Session|null};
export default function DemoIdentitySwitcher({client,onSelected}:{client:Client;onSelected:(identity:Identity)=>void}){
 const [items,setItems]=useState<Identity[]>([]);
 const [selected,setSelected]=useState(client.current()?.id??'');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{let active=true;setItems([]);setSelected(client.current()?.id??'');client.list().then(list=>{if(active)setItems(list);}).catch(()=>{if(active)setItems([]);});return()=>{active=false;};},[client]);
 if(!items.length)return null;
 async function change(id:string){
  const identity=items.find(item=>item.id===id);
  if(!identity||busy)return;
  setBusy(true);setError('');
  try{await client.select(id);setSelected(id);onSelected(identity);}
  catch{setError('Wisselen mislukt. Probeer opnieuw.');}
  finally{setBusy(false);}
 }
 return <section aria-label="Tijdelijke testidentiteit">
  <label htmlFor="nvo-demo-identity">Testaccount</label>
  <select id="nvo-demo-identity" value={selected} disabled={busy} onChange={event=>void change(event.target.value)}>
   <option value="" disabled>Kies een testaccount</option>
   {Object.entries({admin:'Beheer',planner:'Planning',coordinator:'Coördinatoren',employee:'Medewerkers'}).map(([role,label])=><optgroup key={role} label={label}>{items.filter(item=>item.role===role).map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}
  </select>
  <p>Uitsluitend voor het proefportaal.</p>
  {busy&&<p role="status">Testaccount wisselen…</p>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
