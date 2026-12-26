import {useEffect,useRef,useState} from 'react';
const button='nvo-button nvo-button--outline';
const SIZE=96;
export default function ProfilePhoto({pixels,initials,busy,onSave}:{pixels:string|null;initials:string;busy:boolean;onSave:(pixels:string|null)=>void}){
 const ref=useRef<HTMLCanvasElement>(null),fileRef=useRef<HTMLInputElement>(null),mounted=useRef(true);
 const [pending,setPending]=useState(false),[error,setError]=useState('');
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!pixels||!ref.current)return;
  const ctx=ref.current.getContext('2d');if(!ctx)return;
  try{const bytes=atob(pixels),image=ctx.createImageData(SIZE,SIZE);for(let i=0,j=0;i<bytes.length;i+=3,j+=4){image.data[j]=bytes.charCodeAt(i);image.data[j+1]=bytes.charCodeAt(i+1);image.data[j+2]=bytes.charCodeAt(i+2);image.data[j+3]=255;}ctx.putImageData(image,0,0);}catch{ctx.clearRect(0,0,SIZE,SIZE);}
 },[pixels]);
 const choose=async(file:File)=>{
  setError('');setPending(true);
  try{
   if(file.size>3*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Kies een JPG-, PNG- of WebP-afbeelding van maximaal 3 MB.');
   const bitmap=await createImageBitmap(file);
   let encoded:string;
   try{
    if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>16000000)throw Error('Afbeelding is te groot.');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Afbeelding kan niet worden verwerkt.');
    const side=Math.min(bitmap.width,bitmap.height);ctx.fillStyle='#fff';ctx.fillRect(0,0,SIZE,SIZE);ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,SIZE,SIZE);
    const rgba=ctx.getImageData(0,0,SIZE,SIZE).data;let rgb='';for(let i=0;i<rgba.length;i+=4)rgb+=String.fromCharCode(rgba[i],rgba[i+1],rgba[i+2]);encoded=btoa(rgb);
   }finally{bitmap.close();}
   if(mounted.current)onSave(encoded);
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Afbeelding kan niet worden gelezen.');}
  finally{if(mounted.current){setPending(false);if(fileRef.current)fileRef.current.value='';}}
 };
 return <div className="grid gap-2"><div className="flex items-center gap-3">{pixels?<canvas ref={ref} width={SIZE} height={SIZE} role="img" aria-label="Mijn profielfoto" className="w-16 h-16 rounded-full"/>:<div className="rounded-full bg-nvo-teal text-white w-16 h-16 flex items-center justify-center font-bold" aria-label="Initialen">{initials}</div>}<div><strong>Profielfoto</strong><p className="text-sm">Alleen zichtbaar voor deze testidentiteit.</p></div></div>
 <label>Fictieve profielfoto kiezen<input ref={fileRef} type="file" className="block w-full text-sm" accept="image/jpeg,image/png,image/webp" disabled={busy||pending} onChange={e=>{const f=e.currentTarget.files?.[0];if(f)void choose(f);}}/></label><p className="text-sm">JPG, PNG of WebP. De afbeelding wordt lokaal verkleind; het originele bestand en de metadata worden niet opgeslagen.</p>
 {pixels&&<button type="button" className={button} disabled={busy||pending} onClick={()=>{if(window.confirm('Profielfoto verwijderen?'))onSave(null);}}>Profielfoto verwijderen</button>}{error&&<p role="alert">{error}</p>}</div>;
}
