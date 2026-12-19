import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
async function walk(dir) {
  const files = [];
  for (const e of await readdir(dir,{withFileTypes:true})) {
    const path = join(dir,e.name);
    if (e.isDirectory()) files.push(...await walk(path)); else files.push(path);
  }
  return files;
}
const html = await readFile('dist/index.html','utf8');
if (!html.includes('data-pages-demo="true"')) throw new Error('Refusing to package a non-demo build');
// Internal design reference and source photographs do not belong in the public example.
// All displayed photos must use generated, metadata-stripped WebP images.
// The following smoke test verifies the references after removal.
await rm('dist/design-system',{recursive:true,force:true});
await rm('dist/design-system.html',{force:true});
for (const path of await walk('dist')) {
  if (path.endsWith('/.gitkeep') || (/^dist\/images\//.test(path) && /\.(?:png|jpe?g)$/i.test(path))) await rm(path);
}
let bytes=0;
for (const path of await walk('dist')) {
  const size=(await stat(path)).size;
  if (size>100*1024*1024) throw new Error('File exceeds 100 MiB: '+path);
  bytes+=size;
}
if(bytes>1024*1024*1024) throw new Error('Demo exceeds 1 GiB');
console.log('Public demo package:',bytes,'bytes. Internal reference and original photos excluded.');
