import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

async function walk(dir){
 for(const e of await fs.readdir(dir,{withFileTypes:true})){
  const p=path.join(dir,e.name);
  if(e.isDirectory()){await walk(p);continue;}
  if(!/\.(png|jpe?g)$/i.test(p))continue;
  const branding=p.includes('/branding/');
  const simple=branding&&p.includes('Simple');
  const portrait=p.includes('nvo-verkeersregelaars-duo');
  const out=p.replace(/\.(png|jpe?g)$/i,'.webp');
  await sharp(p).rotate().resize({width:branding?(simple?96:640):1440,withoutEnlargement:true}).webp({quality:branding?90:78}).toFile(out);
  if(branding&&!simple){
   for(const width of [320,480]){
    await sharp(p).rotate().resize({width,withoutEnlargement:true}).webp({quality:85}).toFile(out.replace('.webp','-'+width+'.webp'));
   }
  }else if(!branding){
   for(const width of [480,768]){
    // Keep portrait source geometry so the browser can frame faces at each aspect ratio.
    const options=portrait?{width,withoutEnlargement:true}:{width,height:Math.round(width*9/16),fit:'cover',withoutEnlargement:true};
    const homepageAsset=/mobiele-verkeersregelaars-scooters|verkeersregeling-wegwerkzaamheden|verkeersbegeleiding-zandvoort/.test(p);
    await sharp(p).rotate().resize(options).webp({quality:homepageAsset?70:76}).toFile(out.replace('.webp','-'+width+'.webp'));
   }
  }
  if(portrait){
   // Match the existing 25% vertical focal point in the mobile hero.
   // Preserve the full original and regular portrait sizes for all other uses.
   const {data,info}=await sharp(p).rotate().raw().toBuffer({resolveWithObject:true});
   const cropHeight=Math.round(info.width*10/16);
   const top=Math.max(0,Math.round((info.height-cropHeight)*.25));
   if(cropHeight<=info.height){
    for(const width of [480,640,756]){
     await sharp(data,{raw:{width:info.width,height:info.height,channels:info.channels}})
      .extract({left:0,top,width:info.width,height:cropHeight})
      .resize({width,withoutEnlargement:true})
      .webp({quality:69})
      .toFile(out.replace('.webp','-hero-'+width+'.webp'));
    }
   }
  }
  console.log(p,(await fs.stat(p)).size,'=>',(await fs.stat(out)).size);
 }
}
await walk('public/images');
