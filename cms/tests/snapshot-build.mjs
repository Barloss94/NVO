import {mkdtemp,writeFile,readFile,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const dir=await mkdtemp(join(tmpdir(),'nvo-cms-test-'));
const file=join(dir,'snapshot.json');
const news={kind:'news',slug:'cms-test-nieuws',status:'approved',payload:{title:'CMS test nieuws',summary:'Test samenvatting',category:'Bedrijfsnieuws',date:'2020-01-01',body:'Testtekst uit snapshot'}};
const job={kind:'vacancy',slug:'cms-test-vacature',status:'approved',payload:{title:'CMS test vacature',region:'Testregio',hours:'32',summary:'Test',body:'Test functie',tasks:'Taak 1\nTaak 2',requirements:'Test',expires:'2020-01-02'}};
const project={kind:'project',slug:'cms-test-project',status:'approved',payload:{title:'CMS test project',summary:'Test',sector:'Bouw & Infra',region:'Testregio',situation:'Test situatie',deployment:'Test inzet',result:'Test resultaat',featured:true,precision:'Niet tonen'}};
const asset='11111111-1111-4111-8111-111111111111';
const mediaRelease='22222222-2222-4222-8222-222222222222';
const attachImage=e=>({...e,payload:{...e.payload,asset},asset:{id:asset,alt:'CMS test foto',cleared:true}});
const extensions=[
 {kind:'album',slug:'test-album',status:'approved',payload:{title:'CMS album test'}},
 {kind:'photo',slug:'test-photo',status:'approved',payload:{title:'CMS foto',asset,album:'test-album',alt:'Test foto',cleared:true},asset:{id:asset,alt:'CMS test foto',cleared:true}},
 {kind:'page',slug:'home',status:'approved',payload:{page:'Home',title:'CMS home blok',body:'CMS aanvullende tekst'}},
 {kind:'page',slug:'home-001',status:'approved',payload:{page:'Home',block:'home-001',title:'Kop',body:'CMS vervangt kop <script>nooit-uitvoeren</script>'}},
 {kind:'page',slug:'home-meta-description',status:'approved',payload:{page:'Home',block:'home-meta-description',title:'SEO',body:'CMS eigen meta-omschrijving'}},
 {kind:'page',slug:'bouw-infra-002',status:'approved',payload:{page:'Bouw & Infra',block:'bouw-infra-002',title:'Kop',body:'CMS nieuwe sectorkop'}},
 {kind:'company',slug:'bedrijfsgegevens',status:'approved',payload:{name:'CMS test BV',address:'Testadres',kvk:'12345678',phone:'06 12345678',email:'test@example.invalid',availability:'Testbereikbaarheid'}},
 {kind:'legal',slug:'privacyverklaring',status:'approved',payload:{page:'Privacyverklaring',title:'CMS privacy test',body:'CMS juridische testtekst\n\n1. Testkop\n\nTestparagraaf'}}
];
try{
 await writeFile(file,JSON.stringify({version:1,mediaRelease,entries:[attachImage(news),attachImage(job),attachImage(project),...extensions,{...news,slug:'cms-toekomstig',payload:{...news.payload,date:'2099-01-01'}}]}));
 const env={...process.env,NVO_PAGES_DEMO:'false',NVO_CONTENT_SNAPSHOT:file};
 const build=spawnSync('npm',['run','build'],{env,stdio:'inherit'});assert.equal(build.status,0);
 const newsPage=await readFile('dist/nieuws/cms-test-nieuws/index.html','utf8');assert.match(newsPage,/Testtekst uit snapshot/);assert.match(newsPage,/https:\/\/vihbxfezjfzjlklwpdtl\.supabase\.co\/storage\/v1\/object\/public\/nvo-cms-public-media\/releases\//);assert.doesNotMatch(newsPage,/Dit is fictieve demonstratie-inhoud/);
 const projectPage=await readFile('dist/projecten/cms-test-project/index.html','utf8');assert.match(projectPage,/Test resultaat/);assert.doesNotMatch(projectPage,/src="\/https:/);assert.match(projectPage,/src="https:\/\/vihbxfezjfzjlklwpdtl\.supabase\.co/);assert.doesNotMatch(projectPage,/Fictief demonstratieproject/);
 const home=await readFile('dist/index.html','utf8');assert.match(home,/cms-test-project/);assert.doesNotMatch(home,/Demonstratieproject/);assert.match(home,/CMS home blok/);assert.match(home,/<h1>CMS vervangt kop &lt;script&gt;nooit-uitvoeren&lt;\/script&gt;<\/h1>/);assert.doesNotMatch(home,/<script>nooit-uitvoeren<\/script>/);assert.match(home,/CMS eigen meta-omschrijving/);assert.match(await readFile('dist/diensten/bouw-infra/index.html','utf8'),/<h1>CMS nieuwe sectorkop<\/h1>/);assert.match(home,/CMS test BV/);assert.match(home,/tel:\+31612345678/);
 const about=await readFile('dist/over-nvo/index.html','utf8');assert.match(about,/CMS album test/);assert.match(about,/CMS test foto/);assert.match(about,new RegExp(asset));
 const privacy=await readFile('dist/privacy/index.html','utf8');assert.match(privacy,/CMS juridische testtekst/);assert.match(privacy,/<h2[^>]*>1\. Testkop<\/h2>/);
 const closed=await readFile('dist/werken-bij/cms-test-vacature/index.html','utf8');assert.match(closed,/Deze vacature is gesloten/);assert.doesNotMatch(closed,/id="application-wizard"/);
 const jobs=await readFile('dist/werken-bij/index.html','utf8');assert.doesNotMatch(jobs,/cms-test-vacature/);
 await assert.rejects(access('dist/nieuws/cms-toekomstig/index.html'));
 const refused=spawnSync('npm',['run','build'],{env:{...env,NVO_PAGES_DEMO:'true'},stdio:'pipe'});assert.notEqual(refused.status,0);assert.match(String(refused.stdout)+String(refused.stderr),/Private snapshot cannot enter public GitHub Pages demo/);
 console.log('CMS snapshot build: content, closed vacancy, future news and GitHub Pages isolation verified.');
}finally{await rm(dir,{recursive:true,force:true});}
