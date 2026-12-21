/**
 * Generate inert, public-safe preview templates from the actual Astro routes.
 * Only repository defaults and synthetic fixtures are permitted in these builds.
 * Never pass the calling process's snapshot, auth, SMTP or deployment credentials.
 */
import {mkdtemp,mkdir,readdir,readFile,writeFile,copyFile,rm} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {spawnSync} from 'node:child_process';
import {copyRegistry} from '../src/lib/cms/copy-registry.ts';
const demo=process.env.NVO_PAGES_DEMO==='true';
if(!demo&&process.env.NVO_CMS_ADMIN_BUILD!=='true')process.exit(0);
if(process.env.NVO_CONTENT_SNAPSHOT||process.env.NVO_CMS_TEMPLATE_MODE)throw new Error('Refusing to generate previews from a supplied snapshot');
const buildOutput=process.env.NVO_CMS_PREVIEW_OUTPUT||'dist';
const output=join(buildOutput,'beheer/voorbeelden');
const base=demo?'/NVO':'';
const field=k=>'NVO__FIELD__'+k+'__END';
const asset='11111111-1111-4111-8111-111111111111';
const image={id:asset,alt:field('alt'),cleared:true};
const make=(kind,slug,payload,withImage=false)=>({kind,slug,status:'approved',payload:{...payload,...(withImage?{asset}:{})},...(withImage?{asset:image}:{})});
const common={title:field('title'),summary:field('summary')};
const company=make('company','bedrijfsgegevens',Object.fromEntries(['name','address','kvk','branch','phone','email','availability'].map(k=>[k,'NVO__COMPANY__'+k+'__END'])));
const entries=[
 make('news','preview-nieuws',{...common,date:'2000-01-01',category:'Bedrijfsnieuws',body:field('body')},true),
 make('vacancy','preview-vacature',{...common,region:field('region'),hours:field('hours'),body:field('body'),tasks:field('tasks'),requirements:field('requirements'),terms:field('terms')},true),
 make('vacancy','preview-gesloten',{...common,region:field('region'),hours:field('hours'),body:field('body'),tasks:field('tasks'),requirements:field('requirements'),terms:field('terms'),closed:true},true),
 make('project','preview-project',{...common,sector:'Bouw & Infra',region:field('region'),year:'2000',situation:field('situation'),deployment:field('deployment'),result:field('result'),services:field('services'),precision:'Alleen regio'},true),
 make('album','preview-album',{title:field('albumTitle'),description:field('albumDescription')}),
 make('photo','preview-foto',{title:'Voorbeeldfoto',album:'preview-album',alt:field('alt'),cleared:true},true),
 make('legal','privacyverklaring',{page:'Privacyverklaring',title:field('title'),body:field('legalBody')}),
 make('legal','algemene-voorwaarden',{page:'Algemene voorwaarden',title:field('title'),body:field('legalBody')}),
 company,
];
const root=await mkdtemp(join(process.cwd(),'.nvo-preview-'));
const index={copy:{},detail:{},unavailable:[]};
async function walk(dir){const result=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())result.push(...await walk(p));else result.push(p);}return result;}
async function compile(mode,fixture){
 const dir=join(root,mode);const snapshot=join(root,'fixture.json');
 if(fixture)await writeFile(snapshot,JSON.stringify({version:1,entries:fixture}),{mode:0o600});
 const env={PATH:process.env.PATH,HOME:process.env.HOME,LANG:'C.UTF-8',NODE_ENV:'production',ASTRO_TELEMETRY_DISABLED:'1',NVO_CMS_TEMPLATE_MODE:'true',NVO_PAGES_DEMO:'false',...(fixture?{NVO_CONTENT_SNAPSHOT:snapshot}:{})};
 const build=spawnSync('node',['node_modules/astro/bin/astro.mjs','build','--outDir',dir],{env,stdio:'inherit'});
 if(build.status!==0)throw new Error('Preview template build failed');
 const assets=join(dir,'_astro');await mkdir(join(output,'styles'),{recursive:true});await mkdir(join(buildOutput,'_astro'),{recursive:true});
 for(const path of await walk(assets)){const name=relative(assets,path);if(/^[a-zA-Z0-9._-]+\.css$/.test(name)){
  const css=(await readFile(path,'utf8')).replaceAll('url(/_astro/','url('+base+'/_astro/');
  await writeFile(join(output,'styles',name),css);
 }else if(/^[a-zA-Z0-9._-]+\.woff2?$/.test(name))await copyFile(path,join(buildOutput,'_astro',name));}
 const routes=(await walk(dir)).filter(p=>p.endsWith('/index.html')&&!relative(dir,p).startsWith('beheer/')&&!relative(dir,p).startsWith('design-system/'));
 for(const path of routes){
  const route=relative(dir,path).replace(/index\.html$/,'');
  const raw=await readFile(path,'utf8');
  // JSON, not a navigable HTML page; strip all scripts before packaging.
  const html=raw.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi,'');
  const keys=[...new Set([...html.matchAll(/NVO__COPY__([a-z0-9-]+)__END/g)].map(m=>m[1]))].filter(k=>Object.hasOwn(copyRegistry,k));
  const detail=mode==='detail'?({'nieuws/preview-nieuws/':'news','projecten/preview-project/':'project','werken-bij/preview-vacature/':'vacancy','over-nvo/':'album','contact/':'company','privacy/':'privacy','algemene-voorwaarden/':'terms'}[route]):null;
  const name=mode+'-'+(route.replaceAll('/','-').replace(/-$/,'')||'home')+'.json';
  const candidates=keys.filter(k=>!index.copy[k]);
  if(!detail&&!candidates.length)continue;
  await writeFile(join(output,name),JSON.stringify({html,mode,route}));
  for(const key of candidates)index.copy[key]=name;
  if(detail)index.detail[detail]=name;
 }
}
try{
 await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});
 // Real demo pages retain the existing example layouts. Detail fixtures use production branches of the same routes.
 await compile('copy',null);
 await compile('detail',entries);
 await compile('empty',[company]);
 index.unavailable=Object.keys(copyRegistry).filter(k=>!index.copy[k]);
 await writeFile(join(output,'index.json'),JSON.stringify(index));
 console.log('CMS preview templates:',Object.keys(index.copy).length,'copy blocks;',Object.keys(index.detail).length,'detail templates; unavailable:',index.unavailable.join(', ')||'none');
 if(index.unavailable.length||Object.keys(index.detail).length!==7)throw new Error('Incomplete preview template coverage');
}finally{await rm(root,{recursive:true,force:true});}
