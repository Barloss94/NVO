import {copyRegistry} from './copy-registry.ts';
export type Field = { key: string; label: string; type?: 'text'|'textarea'|'date'|'select'|'number'|'checkbox'|'asset'|'album'; required?: boolean; options?: string[]; readonly?: boolean };
const title: Field={key:'title',label:'Titel',required:true};
const summary: Field={key:'summary',label:'Korte samenvatting',type:'textarea',required:true};
const body: Field={key:'body',label:'Tekst',type:'textarea',required:true};
const image:Field={key:'asset',label:'Foto kiezen',type:'asset'};
export const sectionPages=['Home','Diensten','Bouw & Infra','Mobiliteit & Evenementen','Over NVO','Projecten','Nieuws','Werken bij','Contact'];
export const isCustomSection=(block:unknown):block is string=>typeof block==='string'&&/^section-[a-z0-9-]+-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(block);
export function customSectionKey(page:string,id:string){return 'section-'+slug(page)+'-'+id;}
// The introductory hero and global CTA are fixed; all body sections can be reordered.
export const pageLayoutSections:Record<string,Record<string,string>>={
 'Home':{'diensten':'Onze diensten','kernwaarden':'Waar wij voor staan','projecten':'Uitgelichte projecten','kaart':'Projectenkaart'},
 'Diensten':{'sectoren':'Onze sectoren'},
 'Bouw & Infra':{'vraagstukken':'Mobiliteitsvraagstukken','werkwijze':'Werkwijze','faq':'Veelgestelde vragen','spoed':'Spoedinzet'},
 'Mobiliteit & Evenementen':{'vraagstukken':'Mobiliteitsvraagstukken','werkwijze':'Werkwijze','faq':'Veelgestelde vragen','spoed':'Spoedinzet'},
 'Over NVO':{'intro':'Wie wij zijn en wat wij doen','kernwaarden':'Onze kernwaarden','samenwerking':'Zelfstandig georganiseerd. Landelijk schaalbaar.','kwaliteit':'Kwaliteit & certificering','team':'De mensen achter NVO','video':'NVO in beeld – video','album':'Fotoalbum'},
 'Projecten':{'overzicht':'Projectenoverzicht en kaart'},
 'Nieuws':{'overzicht':'Nieuwsoverzicht'},
 'Werken bij':{'intro':'Werken bij NVO en opleiding','overzicht':'Vacatures'},
 'Contact':{'gegevens':'Bedrijfsgegevens en locatie'},
};
export const layoutKey=(page:string)=>'layout-'+slug(page);
export const isPageLayout=(page:unknown,block:unknown)=>typeof page==='string'&&Object.hasOwn(pageLayoutSections,page)&&block===layoutKey(page);
export const parseLayout=(body:unknown):string[]=>typeof body==='string'?body.split('\n').filter(Boolean):[];
export function validLayout(page:string,body:unknown){
 const ids=parseLayout(body);return ids.length>0&&ids.length<=600&&new Set(ids).size===ids.length&&ids.every(id=>Object.hasOwn(pageLayoutSections[page]??{},id)||isCustomSection(id)&&id===customSectionKey(page,id.slice(-36)));
}
export function orderedPageBlocks(page:string,custom:string[],body?:unknown){
 const defaults=[...Object.keys(pageLayoutSections[page]??{}),...custom];
 const allowed=new Set(defaults);
 const chosen=validLayout(page,body)?parseLayout(body).filter(id=>allowed.has(id)):[];
 return [...chosen,...defaults.filter(id=>!chosen.includes(id))];
}
export function validPageBlock(page:unknown,block:unknown){return typeof page==='string'&&typeof block==='string'&&(Object.hasOwn(copyRegistry,block)?copyRegistry[block].page===page:isPageLayout(page,block)||isCustomSection(block)&&sectionPages.includes(page)&&block===customSectionKey(page,block.slice(-36)));}
const sector:Field={key:'sector',label:'Sector',type:'select',required:true,options:['Bouw & Infra','Mobiliteit & Evenementen']};
export const sections = {
 album:{label:'Fotoalbums',fields:[title,{key:'description',label:'Omschrijving',type:'textarea'}]},
 photo:{label:"Foto’s",fields:[title,{...image,required:true},{key:'album',label:'Album',type:'album',required:true},{key:'alt',label:'Beschrijving voor toegankelijkheid',required:true},{key:'cleared',label:'Beeldmateriaal vrijgegeven voor publicatie',type:'checkbox',required:true}]},
 news:{label:'Nieuws',fields:[title,image,summary,{key:'category',label:'Categorie',type:'select',required:true,options:['Bedrijfsnieuws','Bouw & Infra','Mobiliteit & Evenementen','Kennis & Veiligheid','Werken bij NVO']},{key:'date',label:'Publicatiedatum',type:'date',required:true},body]},
 vacancy:{label:'Vacatures',fields:[title,image,{key:'region',label:'Regio',required:true},{key:'hours',label:'Uren per week',required:true},summary,body,{key:'tasks',label:'Werkzaamheden',type:'textarea',required:true},{key:'requirements',label:'Functie-eisen',type:'textarea',required:true},{key:'terms',label:'Arbeidsvoorwaarden',type:'textarea'},{key:'expires',label:'Sluitingsdatum',type:'date'},{key:'closed',label:'Vacature gesloten',type:'checkbox'}]},
 project:{label:'Projecten',fields:[title,image,sector,{key:'region',label:'Regio',required:true},{key:'year',label:'Jaar',type:'number'},summary,{key:'situation',label:'Situatie',type:'textarea',required:true},{key:'deployment',label:'Inzet',type:'textarea',required:true},{key:'result',label:'Resultaat',type:'textarea',required:true},{key:'services',label:'Diensten',type:'textarea'},{key:'precision',label:'Locatieweergave',type:'select',options:['Alleen regio','Indicatief','Exact','Niet tonen']},{key:'locationName',label:'Plaats of gebied (optioneel)'},{key:'latitude',label:'Breedtegraad'},{key:'longitude',label:'Lengtegraad'},{key:'featured',label:'Uitgelicht op homepage',type:'checkbox'}]},
 page:{label:'Websiteteksten',fields:[{key:'page',label:'Pagina',type:'select',required:true,options:['Algemeen','Home','Diensten','Bouw & Infra','Mobiliteit & Evenementen','Over NVO','Projecten','Nieuws','Werken bij','Contact']},{key:'block',label:'Tekstonderdeel',readonly:true},title,body,{key:'order',label:'Volgorde (1–999)',type:'number'},{key:'hidden',label:'Sectie verbergen op website',type:'checkbox'}]},
 company:{label:'Bedrijfsgegevens',fields:[{key:'name',label:'Bedrijfsnaam',required:true},{key:'address',label:'Adres',required:true},{key:'kvk',label:'KVK-nummer',required:true},{key:'branch',label:'Vestigingsnummer'},{key:'phone',label:'Telefoon',required:true},{key:'email',label:'E-mail',required:true},{key:'availability',label:'Bereikbaarheid',type:'textarea',required:true}]},
 legal:{label:'Juridische teksten',fields:[{key:'page',label:'Document',type:'select',required:true,options:['Privacyverklaring','Algemene voorwaarden']},title,body]},
} satisfies Record<string,{label:string;fields:Field[]}>;
export type Kind=keyof typeof sections;
export type Payload=Record<string,string|boolean>;
export const kinds=Object.keys(sections) as Kind[];
export function validate(kind:Kind, payload:Payload):string[]{
 const errors=(sections[kind].fields as Field[]).flatMap(f=>{ const v=payload[f.key]; if(f.required&&(f.type==='checkbox'?v!==true:typeof v!=='string'||!v.trim()))return [`Vul ${f.label.toLowerCase()} in.`]; if(typeof v==='string'&&(v.length>(f.type==='textarea'?25000:500)))return [`${f.label} is te lang.`]; if(v&&f.type==='asset'&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(v)))return ['Kies een geldige foto.']; if(v&&f.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(String(v))||!Number.isFinite(Date.parse(String(v)))||new Date(String(v)).toISOString().slice(0,10)!==v))return ['Kies een geldige datum.']; if(v&&f.options&&!f.options.includes(String(v)))return [`Kies een geldige waarde voor ${f.label.toLowerCase()}.`]; return []; });
 if(kind==='project'){
  const location=projectLocation(payload);
  if(['Indicatief','Exact'].includes(String(payload.precision))&&!location)errors.push('Wijs een geldige locatie op de kaart aan.');
  if(!['Indicatief','Exact'].includes(String(payload.precision))&&(payload.latitude||payload.longitude))errors.push('Wis de kaartlocatie wanneer deze niet getoond mag worden.');
 }
 if(kind==='page'&&payload.block){const key=String(payload.block);if(!validPageBlock(payload.page,key))errors.push('Onbekend tekstonderdeel voor deze pagina.');else if(copyRegistry[key]?.kind==='meta'&&String(payload.body||'').length>300)errors.push('De SEO-tekst is te lang.');}
 if(kind==='page'){
  if(isPageLayout(payload.page,payload.block)&&!validLayout(String(payload.page),payload.body))errors.push('Ongeldige volgorde van paginaonderdelen.');
  if(isCustomSection(payload.block)){if(payload.order&&(!/^\d{1,3}$/.test(String(payload.order))||Number(payload.order)<1))errors.push('Kies een volgorde tussen 1 en 999.');}
  else if(payload.order||payload.hidden===true)errors.push('Volgorde en verbergen zijn alleen beschikbaar voor nieuwe tekstsecties.');
 }
 return errors;
}
export function slug(title:string){return title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100).replace(/-$/,'');}

// Location is opt-in. Indicative positions are rounded before reaching the public website.
export function projectLocation(payload:Payload){
 const precision=payload.precision;
 if(precision!=='Indicatief'&&precision!=='Exact')return null;
 const decimal=/^\d{1,2}(?:\.\d{1,6})?$/;
 if(typeof payload.latitude!=='string'||typeof payload.longitude!=='string'||!decimal.test(payload.latitude)||!decimal.test(payload.longitude))return null;
 const lat=Number(payload.latitude),lon=Number(payload.longitude);
 if(lat<50.7||lat>53.6||lon<3.2||lon>7.3)return null;
 const digits=precision==='Indicatief'?2:5;
 return {latitude:Number(lat.toFixed(digits)),longitude:Number(lon.toFixed(digits)),locationPrecision:precision==='Indicatief'?'indicatief' as const:'exact' as const};
}

