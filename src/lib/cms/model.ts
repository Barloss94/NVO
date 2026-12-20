import {copyRegistry} from './copy-registry.ts';
export type Field = { key: string; label: string; type?: 'text'|'textarea'|'date'|'select'|'number'|'checkbox'|'asset'|'album'; required?: boolean; options?: string[]; readonly?: boolean };
const title: Field={key:'title',label:'Titel',required:true};
const summary: Field={key:'summary',label:'Korte samenvatting',type:'textarea',required:true};
const body: Field={key:'body',label:'Tekst',type:'textarea',required:true};
const image:Field={key:'asset',label:'Foto kiezen',type:'asset'};
const sector:Field={key:'sector',label:'Sector',type:'select',required:true,options:['Bouw & Infra','Mobiliteit & Evenementen']};
export const sections = {
 album:{label:'Fotoalbums',fields:[title,{key:'description',label:'Omschrijving',type:'textarea'}]},
 photo:{label:"Foto’s",fields:[title,{...image,required:true},{key:'album',label:'Album',type:'album',required:true},{key:'alt',label:'Beschrijving voor toegankelijkheid',required:true},{key:'cleared',label:'Beeldmateriaal vrijgegeven voor publicatie',type:'checkbox',required:true}]},
 news:{label:'Nieuws',fields:[title,image,summary,{key:'category',label:'Categorie',type:'select',required:true,options:['Bedrijfsnieuws','Bouw & Infra','Mobiliteit & Evenementen','Kennis & Veiligheid','Werken bij NVO']},{key:'date',label:'Publicatiedatum',type:'date',required:true},body]},
 vacancy:{label:'Vacatures',fields:[title,image,{key:'region',label:'Regio',required:true},{key:'hours',label:'Uren per week',required:true},summary,body,{key:'tasks',label:'Werkzaamheden',type:'textarea',required:true},{key:'requirements',label:'Functie-eisen',type:'textarea',required:true},{key:'terms',label:'Arbeidsvoorwaarden',type:'textarea'},{key:'expires',label:'Sluitingsdatum',type:'date'},{key:'closed',label:'Vacature gesloten',type:'checkbox'}]},
 project:{label:'Projecten',fields:[title,image,sector,{key:'region',label:'Regio',required:true},{key:'year',label:'Jaar',type:'number'},summary,{key:'situation',label:'Situatie',type:'textarea',required:true},{key:'deployment',label:'Inzet',type:'textarea',required:true},{key:'result',label:'Resultaat',type:'textarea',required:true},{key:'services',label:'Diensten',type:'textarea'},{key:'precision',label:'Locatieweergave',type:'select',options:['Alleen regio','Indicatief','Exact','Niet tonen']},{key:'featured',label:'Uitgelicht op homepage',type:'checkbox'}]},
 page:{label:'Websiteteksten',fields:[{key:'page',label:'Pagina',type:'select',required:true,options:['Algemeen','Home','Diensten','Bouw & Infra','Mobiliteit & Evenementen','Over NVO','Projecten','Nieuws','Werken bij','Contact']},{key:'block',label:'Tekstonderdeel',readonly:true},title,body]},
 company:{label:'Bedrijfsgegevens',fields:[{key:'name',label:'Bedrijfsnaam',required:true},{key:'address',label:'Adres',required:true},{key:'kvk',label:'KVK-nummer',required:true},{key:'branch',label:'Vestigingsnummer'},{key:'phone',label:'Telefoon',required:true},{key:'email',label:'E-mail',required:true},{key:'availability',label:'Bereikbaarheid',type:'textarea',required:true}]},
 legal:{label:'Juridische teksten',fields:[{key:'page',label:'Document',type:'select',required:true,options:['Privacyverklaring','Algemene voorwaarden']},title,body]},
} satisfies Record<string,{label:string;fields:Field[]}>;
export type Kind=keyof typeof sections;
export type Payload=Record<string,string|boolean>;
export const kinds=Object.keys(sections) as Kind[];
export function validate(kind:Kind, payload:Payload):string[]{
 const errors=(sections[kind].fields as Field[]).flatMap(f=>{ const v=payload[f.key]; if(f.required&&(f.type==='checkbox'?v!==true:typeof v!=='string'||!v.trim()))return [`Vul ${f.label.toLowerCase()} in.`]; if(typeof v==='string'&&(v.length>(f.type==='textarea'?25000:500)))return [`${f.label} is te lang.`]; if(v&&f.type==='asset'&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(v)))return ['Kies een geldige foto.']; if(v&&f.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(String(v))||!Number.isFinite(Date.parse(String(v)))||new Date(String(v)).toISOString().slice(0,10)!==v))return ['Kies een geldige datum.']; if(v&&f.options&&!f.options.includes(String(v)))return [`Kies een geldige waarde voor ${f.label.toLowerCase()}.`]; return []; });
 if(kind==='page'&&payload.block){const key=String(payload.block);if(!Object.hasOwn(copyRegistry,key)||copyRegistry[key].page!==payload.page)errors.push('Onbekend tekstonderdeel voor deze pagina.');else if(copyRegistry[key].kind==='meta'&&String(payload.body||'').length>300)errors.push('De SEO-tekst is te lang.');}
 return errors;
}
export function slug(title:string){return title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100).replace(/-$/,'');}
