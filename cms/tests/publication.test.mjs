import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSnapshot,snapshotNews,snapshotJobs,amsterdamDate} from '../../src/lib/cms/publication.mjs';
const news={kind:'news',slug:'test-nieuws',status:'approved',payload:{title:'Test',summary:'Samenvatting',category:'Bedrijfsnieuws',date:'2026-12-20',body:'Testtekst'}};
const job={kind:'vacancy',slug:'test-vacature',status:'approved',payload:{title:'Test',region:'Testregio',hours:'32',summary:'Test',body:'Test',tasks:'Taak 1\nTaak 2',requirements:'Test',expires:'2026-12-20'}};
test('only approved supported entries, unique safe slugs',()=>{for(const invalid of [{...news,status:'draft'},{...news,slug:'../x'},{...news,kind:'legal'},{...news,payload:{...news.payload,secret:'private'}}])assert.throws(()=>parseSnapshot({version:1,entries:[invalid]}));assert.throws(()=>parseSnapshot({version:1,entries:[news,news]}));});
test('future news and expired jobs stay off the active overview',()=>{const entries=parseSnapshot({version:1,entries:[news,job]});assert.equal(snapshotNews(entries,'2026-12-19').length,0);assert.equal(snapshotNews(entries,'2026-12-20').length,1);assert.equal(snapshotJobs(entries,'2026-12-20')[0].closed,false);assert.equal(snapshotJobs(entries,'2026-12-21')[0].closed,true);assert.deepEqual(snapshotJobs(entries)[0].tasks,['Taak 1','Taak 2']);});
test('impossible dates fail, Amsterdam calendar day',()=>{assert.throws(()=>parseSnapshot({version:1,entries:[{...news,payload:{...news.payload,date:'2026-02-31'}}]}));assert.equal(amsterdamDate(new Date('2026-12-20T23:30:00Z')),'2026-12-21');});
test('project snapshots do not invent or expose locations',async()=>{const {snapshotProjects}=await import('../../src/lib/cms/publication.mjs');const entries=parseSnapshot({version:1,entries:[{kind:'project',slug:'test-project',status:'approved',payload:{title:'Test',summary:'Test',sector:'Bouw & Infra',region:'Haarlem',situation:'Situatie',deployment:'Inzet',result:'Resultaat',featured:true,precision:'Niet tonen'}}]});const p=snapshotProjects(entries)[0];assert.equal(p.data.showOnMap,false);assert.equal(p.data.featured,true);assert.equal(p.data.latitude,undefined);});
test('fixed copy blocks override only their original location and reject unknown or cross-page identifiers',async()=>{
 const {resolvePageCopy}=await import('../../src/lib/cms/publication.mjs');
 const a={kind:'page',slug:'home-001',status:'approved',payload:{page:'Home',block:'home-001',title:'Kop',body:'Gewijzigde kop'}};
 const b={kind:'page',slug:'home-002',status:'approved',payload:{page:'Home',block:'home-002',title:'Intro',body:'Gewijzigde intro'}};
 const s=parseSnapshot({version:1,entries:[a,b]});
 assert.equal(resolvePageCopy(s,'home-001'),'Gewijzigde kop');assert.equal(resolvePageCopy(s,'home-002'),'Gewijzigde intro');assert.equal(resolvePageCopy(null,'home-001'),'Mobiliteit met zekerheid.');
 for(const e of [{...a,slug:'wrong'},{...a,payload:{...a.payload,page:'Nieuws'}},{...a,payload:{...a.payload,block:'not-defined'}}])assert.throws(()=>parseSnapshot({version:1,entries:[e]}));
 assert.throws(()=>parseSnapshot({version:1,entries:[a,{...a,slug:'home-other'}]}));
});
test('controlled project location: explicit selection, public precision and invalid coordinates',async()=>{
 const {snapshotProjects}=await import('../../src/lib/cms/publication.mjs');
 const payload={title:'Test',summary:'Test',sector:'Bouw & Infra',region:'Noord-Holland',situation:'A',deployment:'B',result:'C'};
 const project=p=>({kind:'project',slug:'kaart-test',status:'approved',payload:{...payload,...p}});
 const view=p=>snapshotProjects(parseSnapshot({version:1,entries:[project(p)]}))[0].data;
 assert.equal(view({precision:'Alleen regio'}).showOnMap,false);
 assert.equal(view({precision:'Niet tonen'}).region,undefined);
 assert.equal(view({precision:'Indicatief',latitude:'52.387321',longitude:'4.646789'}).latitude,52.39);
 assert.equal(view({precision:'Exact',latitude:'52.387321',longitude:'4.646789'}).longitude,4.64679);
 for(const p of [{precision:'Exact'},{precision:'Exact',latitude:'100',longitude:'4.6'},{precision:'Exact',latitude:'Infinity',longitude:'4.6'},{precision:'Niet tonen',latitude:'52.3',longitude:'4.6'}])assert.throws(()=>view(p));
});
test('extra text sections are page-bound, separately published, ordered and hideable',async()=>{
 const {snapshotPageSections}=await import('../../src/lib/cms/publication.mjs');
 const {customSectionKey}=await import('../../src/lib/cms/model.ts');
 const make=(id,order,hidden=false)=>{const block=customSectionKey('Over NVO',id);return {kind:'page',slug:block,status:'approved',payload:{page:'Over NVO',block,title:'Sectie '+order,body:'Tekst',order,hidden}};};
 const a=make('11111111-1111-4111-8111-111111111111','200'),b=make('22222222-2222-4222-8222-222222222222','10'),c=make('33333333-3333-4333-8333-333333333333','30',true);
 const entries=parseSnapshot({version:1,entries:[a,b,c]});
 assert.deepEqual(snapshotPageSections(entries,'Over NVO').map(e=>e.title),['Sectie 10','Sectie 200']);
 assert.deepEqual(snapshotPageSections(entries,'Home'),[]);
 for(const payload of [{...a.payload,page:'Home'},{...a.payload,order:'0'},{...a.payload,order:'1000'},{...a.payload,title:''},{...a.payload,hidden:'true'}])assert.throws(()=>parseSnapshot({version:1,entries:[{...a,payload}]}));
});
