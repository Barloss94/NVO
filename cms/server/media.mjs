import sharp from 'sharp';
const MAX=25*1024*1024;
// Storage integration must store these sanitized derivatives privately until a release is verified.
export async function optimizeImage(input){
 if(!Buffer.isBuffer(input)||input.length===0||input.length>MAX)throw new Error('Bestand maximaal 25 MB.');
 const meta=await sharp(input,{limitInputPixels:40000000,failOn:'error'}).metadata();
 if(!['jpeg','png','webp','heif'].includes(meta.format)||Number(meta.pages??1)>1)throw new Error('Ongeldig of niet-ondersteund afbeeldingsformaat.');
 const results=[];
 for(const width of [480,768,1200,1920]){
  const {data,info}=await sharp(input,{limitInputPixels:40000000,failOn:'error'}).rotate().resize({width,withoutEnlargement:true}).webp({quality:78}).toBuffer({resolveWithObject:true});
  results.push({data,width:info.width,height:info.height,requestedWidth:width});
 }
 return results;
}
