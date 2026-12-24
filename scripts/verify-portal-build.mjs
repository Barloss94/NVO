import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {join} from 'node:path';
const demo=process.env.NVO_PAGES_DEMO==='true';
const root=process.argv[2]||'dist';
const page=await readFile(join(root,'medewerkersportaal/index.html'),'utf8');
const worker=join(root,'medewerkersportaal/portal-sw.js');
const navigation=join(root,'navigatietest');
async function exists(path){try{await stat(path);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}}
const chunks=await readdir(join(root,'_astro'));
if(demo){
 assert.match(page,/data-pages-demo="true"/);
 assert.match(page,/component-url="[^" ]*PortalDemo[^" ]*\.js"/);
 assert.equal(await readFile(worker,'utf8'),await readFile('portal/worker/portal-sw.js','utf8'),'Demo worker must match its audited source');
 assert(chunks.some(name=>/^PortalDemo\..*\.js$/.test(name)),'Demo portal island missing');
 const navigationPage=await readFile(join(navigation,'index.html'),'utf8');
 assert.match(navigationPage,/<p\b[^>]*\bclass="[^"\n]*\bdemo-notice\b[^"\n]*"[^>]*>Voorbeeldwebsite · fictieve locaties, geen echte inzet<\/p>/);
 assert.match(navigationPage,/Navigeer naar een proefpost/);
}else{
 assert.match(page,/Het productieportaal is nog niet geactiveerd\./);
 assert.doesNotMatch(page,/component-url="[^" ]*PortalDemo|demo-identities|nvo-portal-demo/);
 assert.equal(await exists(worker),false,'Demo worker was included in a non-demo build');
 assert.equal(await exists(navigation),false,'Temporary navigation test was included in a non-demo build');
 for(const name of chunks.filter(name=>name.endsWith('.js'))){
  assert(!/^PortalDemo\./.test(name),'Demo portal bundle was included: '+name);
  assert.doesNotMatch(await readFile(join(root,'_astro',name),'utf8'),/nvo-portal-demo|demo-identity-switch|Testmelding versturen|nvo\.navigation-test\.preference/,'Demo implementation was included in '+name);
 }
}
console.log('Portal artifact isolation verified:',demo?'demo':'non-demo');
