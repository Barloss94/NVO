// Synthetic demonstration only. Real assignments must come from the production roster.
export const plans = ['vast-01','vast-03','meerdere','flex','flex-noord','niet-ingepland'];
export const posts = [{id:'01',name:'Hoofdingang',zone:'noord'},{id:'02',name:'Parkeerterrein',zone:'noord'},{id:'03',name:'Kruispunt',zone:'zuid'},{id:'04',name:'Calamiteitenroute',zone:'zuid'}];
export const routes = {
  profiel:{label:'Mijn profiel',type:'Persoonlijk document',scope:'medewerker',review:true},
  certificaten:{label:'Mijn certificaten',type:'Certificaat',scope:'medewerker',review:true},
  project:{label:'Mijn project',type:'Projectdocument',scope:'project',review:true},
  dienst:{label:'Mijn dienst',type:'Dienstregistratie',scope:'dienst',review:false},
  post:{label:'Mijn post',type:'Postregistratie',scope:'post',review:false},
  incident:{label:'Incidentmelding',type:'Incidentdocument',scope:'incident',review:true},
  afdeling:{label:'Afdelingsbeheer',type:'Afdelingsdocument',scope:'afdeling',review:true},
  personeel:{label:'Personeelsbeheer',type:'Personeelsdocument',scope:'medewerker',review:true},
  documenten:{label:'Documentbeheer',type:'Bedrijfsdocument',scope:'bedrijf',review:true}
};
export function allowedPosts(plan){
 return posts.filter(p=>plan==='flex'||plan==='flex-noord'&&p.zone==='noord'||plan==='meerdere'&&['01','03'].includes(p.id)||plan==='vast-'+p.id);
}
export function uploadContext(route,plan,post=''){
 if(!Object.hasOwn(routes,route)||!plans.includes(plan))throw Error('Ongeldige route of inzet.');
 const r=routes[route];
 if(['project','dienst','post','incident'].includes(route)&&plan==='niet-ingepland')throw Error('Geen projectinzet.');
 if(route==='post'&&!allowedPosts(plan).some(p=>p.id===post))throw Error('Kies een toegewezen post.');
 if(route!=='post'&&post)throw Error('Ongeldige postkoppeling.');
 const links={medewerker:'Oefenmedewerker 01'};
 if(['project','dienst','post','incident'].includes(route))links.project='Proefevenement Haarlem';
 if(['dienst','post','incident'].includes(route))links.dienst='Oefendienst 12:00–22:00';
 if(route==='post')links.post=post;
 if(route==='afdeling')links.afdeling='Mobiliteit & Evenementen';
 if(route==='documenten')links.bedrijf='NVO';
 if(route==='incident')links.incident='Oefenincident';
 return {route,type:r.type,scope:r.scope,review:r.review,links};
}
const baseDocs=[
 {id:'handboek',name:'Personeelshandboek',scope:'bedrijf',routes:['documenten','dashboard']},
 {id:'afdeling',name:'Werkinstructies evenementen',scope:'afdeling',routes:['afdeling','documenten']},
 {id:'contract',name:'Voorbeeld arbeidsovereenkomst',scope:'medewerker',routes:['profiel','personeel','documenten']},
 {id:'vca',name:'Voorbeeld VCA-certificaat',scope:'medewerker',routes:['certificaten','profiel','documenten']},
 {id:'plan',name:'Verkeersplan proefevenement',scope:'project',routes:['project','dienst','documenten']},
 {id:'briefing',name:'Dagbriefing oefendienst',scope:'dienst',routes:['dienst','project','documenten']},
 ...posts.map(p=>({id:'post-'+p.id,name:'Post '+p.id+' – '+p.name,scope:'post',routes:['post','dienst','project','documenten']}))
];
export function documentsFor(plan,route='documenten'){
 if(!plans.includes(plan))return [];
 return baseDocs.filter(d=>(route==='dashboard'||d.routes.includes(route))&&(!['project','dienst','post'].includes(d.scope)||plan!=='niet-ingepland')&&(d.scope!=='post'||allowedPosts(plan).some(p=>'post-'+p.id===d.id)));
}
export function canRelease({mode,scan,reviewRequired,approved}){
 // Simulation is never a malware result. A missing scanner cannot release bytes.
 return mode==='scanner'&&scan==='clean'&&(!reviewRequired||approved===true);
}
