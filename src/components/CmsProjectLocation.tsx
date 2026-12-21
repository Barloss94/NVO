import {useState} from 'react';
import {projectLocation,type Payload} from '../lib/cms/model';
import type {Project} from './Portfolio';
import WorkMap from './WorkMap';

export default function CmsProjectLocation({payload,onChange}:{payload:Payload;onChange:(next:Payload)=>void}){
 const [open,setOpen]=useState(false),[error,setError]=useState('');
 const precision=String(payload.precision||'Alleen regio'),visible=['Indicatief','Exact'].includes(precision);
 const location=projectLocation(payload);
 const marker:Project[]=location?[{id:'selected',title:'Gekozen locatie',summary:'',sector:'bouw-infra',services:[],featured:false,showOnMap:true,...location}]:[];
 const pick=(lat:number,lon:number)=>{
  const digits=precision==='Indicatief'?2:5;
  const next={...payload,latitude:lat.toFixed(digits),longitude:lon.toFixed(digits)};
  if(!projectLocation(next)){setError('Kies een locatie in het Nederlandse kaartgebied.');return;}
  setError('');onChange(next);
 };
 return <fieldset className="grid gap-3 rounded-lg border border-nvo-steel p-4">
  <legend className="font-semibold px-1">Projectlocatie op de website</legend>
  <label className="grid gap-2">Hoe wilt u de locatie tonen?
   <select className="border rounded-lg p-3" value={precision} onChange={e=>{setError('');setOpen(false);onChange({...payload,precision:e.target.value,latitude:'',longitude:'',locationName:''});}}>
    <option>Alleen regio</option><option>Indicatief</option><option>Exact</option><option>Niet tonen</option>
   </select>
  </label>
  {!visible?<p className="text-sm">{precision==='Niet tonen'?'De locatie en regio verschijnen niet op de website.':'Alleen de regio wordt vermeld; er verschijnt geen marker op de kaart.'} Het project blijft in de projectlijst staan.</p>:<>
   <p className="text-sm">{precision==='Indicatief'?'De positie wordt afgerond tot circa één kilometer.':'De gekozen positie wordt openbaar gedeeld. Kies dit uitsluitend als de locatie voor publicatie is vrijgegeven.'}</p>
   <label className="grid gap-2">Plaats of gebied (optioneel)<input className="border rounded p-3" value={String(payload.locationName||'')} onChange={e=>onChange({...payload,locationName:e.target.value})}/></label>
   <p role="status">{location?'Locatie gekozen.':'Er is nog geen locatie gekozen.'} {error}</p>
   <button type="button" className="nvo-button nvo-button--outline" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Kaart sluiten':location?'Locatie wijzigen':'Locatie op kaart kiezen'}</button>
   {open&&<><p>Klik of tik op de kaart. Met de pijltjestoetsen kunt u de kaart verplaatsen en vervolgens het midden kiezen.</p><WorkMap base={import.meta.env.BASE_URL.replace(/\/$/,'')} projects={marker} onPick={pick}/></>}
   <details><summary>Locatie invoeren zonder kaart</summary><div className="grid gap-2 sm:grid-cols-2 mt-3">{(['latitude','longitude'] as const).map(key=><label key={key}>{key==='latitude'?'Breedtegraad':'Lengtegraad'}<input className="block w-full border rounded p-3" inputMode="decimal" value={String(payload[key]||'')} onChange={e=>onChange({...payload,[key]:e.target.value.replace(',','.')})}/></label>)}</div></details>
   {location&&<button type="button" className="nvo-button nvo-button--outline" onClick={()=>onChange({...payload,latitude:'',longitude:''})}>Locatie wissen</button>}
  </>}
 </fieldset>;
}
