export type DemoIdentity={id:string;label:string;role:'admin'|'planner'|'coordinator'|'employee';employeeId:string|null};
export default function DemoIdentitySwitcher({items,selected,busy,onSelect}:{items:DemoIdentity[];selected:string;busy:boolean;onSelect:(identity:DemoIdentity)=>void}){
 return <section className="portal-test-switcher" aria-label="Tijdelijke testidentiteit">
  <label htmlFor="nvo-demo-identity" className="font-semibold">Testaccount</label>
  <select id="nvo-demo-identity" className="portal-account-select border rounded-lg" value={selected} disabled={busy} onChange={event=>{const identity=items.find(item=>item.id===event.target.value);if(identity)onSelect(identity);}}>
   <option value="" disabled>Kies een testaccount</option>
   {Object.entries({admin:'Beheer',planner:'Planning',coordinator:'Coördinatoren',employee:'Medewerkers'}).map(([role,label])=><optgroup key={role} label={label}>{items.filter(item=>item.role===role).map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}
  </select>
  
  {selected&&<button type="button" className="portal-session-reset" disabled={busy} onClick={()=>{const current=items.find(i=>i.id===selected);if(current)onSelect(current);}}>Testsessie opnieuw starten</button>}
  {busy&&<p role="status">Testaccount wisselen…</p>}
 </section>;
}
