import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {optimizeImage} from '../server/media.mjs';
test('creates actual responsive WebP without enlargement and strips metadata',async()=>{const input=await sharp({create:{width:800,height:400,channels:3,background:'#008080'}}).jpeg().withMetadata().toBuffer();const out=await optimizeImage(input);assert.deepEqual(out.map(x=>x.width),[480,768,800,800]);for(const x of out){const m=await sharp(x.data).metadata();assert.equal(m.format,'webp');assert.equal(m.exif,undefined);}});
test('rejects invalid file',async()=>assert.rejects(optimizeImage(Buffer.from('Not an image'))));
