// Intake accepts canvas-generated static WebP only. Full decoding and sanitization happen
// in the trusted release runner before an image can appear on the public website.
export const MAX_WEBP=4*1024*1024;
export function validateWebp(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<30||bytes.length>MAX_WEBP)throw new Error('Invalid image');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const str=(i,n)=>String.fromCharCode(...bytes.subarray(i,i+n));
 if(str(0,4)!=='RIFF'||str(8,4)!=='WEBP'||v.getUint32(4,true)!==bytes.length-8)throw new Error('Invalid WebP container');
 let pos=12,w=0,h=0,frames=0,extended=false;const seen=new Set();
 while(pos+8<=bytes.length){
  const type=str(pos,4),size=v.getUint32(pos+4,true);const start=pos+8,end=start+size;
  if(end>bytes.length||seen.has(type)||!['VP8X','ALPH','VP8 ','VP8L'].includes(type))throw new Error('Unsupported WebP chunk');seen.add(type);
  if(type==='VP8X'){if(pos!==12||size!==10||(bytes[start]&~16)!==0)throw new Error('Unsupported WebP flags');extended=true;w=1+bytes[start+4]+bytes[start+5]*256+bytes[start+6]*65536;h=1+bytes[start+7]+bytes[start+8]*256+bytes[start+9]*65536;}
  if(type==='VP8 '){if(size<10||str(start+3,3)!=='\x9d\x01\x2a')throw new Error('Invalid lossy frame');const fw=v.getUint16(start+6,true)&16383,fh=v.getUint16(start+8,true)&16383;if(extended&&(w!==fw||h!==fh))throw new Error('Mismatched dimensions');w=fw;h=fh;frames++;}
  if(type==='VP8L'){if(size<5||bytes[start]!==47)throw new Error('Invalid lossless frame');const bits=v.getUint32(start+1,true),fw=(bits&16383)+1,fh=((bits>>>14)&16383)+1;if(extended&&(w!==fw||h!==fh))throw new Error('Mismatched dimensions');w=fw;h=fh;frames++;}
  pos=end+(size%2);
 }
 if(pos!==bytes.length||frames!==1||!w||!h||w>1920||h>1920)throw new Error('Invalid dimensions');
 return {width:w,height:h};
}
