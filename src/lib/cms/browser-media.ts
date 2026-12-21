export async function compressCmsImage(file:File):Promise<Blob>{
 if(file.size>25*1024*1024||file.size===0)throw new Error('Bestand maximaal 25 MB.');
 let bitmap:ImageBitmap;
 try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{throw new Error('Deze foto kan niet worden geopend. Kies JPG, PNG of WebP.');}
 try{
  if(bitmap.width*bitmap.height>40_000_000)throw new Error('De foto is te groot.');
  const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Foto verwerken mislukt.');
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',0.82));
  if(!blob||blob.type!=='image/webp'||blob.size>4*1024*1024)throw new Error('Foto verwerken mislukt. Kies een kleinere foto.');
  return blob;
 }finally{bitmap.close();}
}
