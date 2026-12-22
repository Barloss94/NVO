// Locally generate PDF from the scoped export returned by the authenticated server.
// No external PDF/QR service, no automatic transmission.
import {jsPDF} from 'jspdf';
import QRCode from 'qrcode';
export async function makeInstructionPdf({version,document:doc},navigationBase){
 const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
 pdf.setProperties({title:doc.title+' – '+doc.project,author:'Nederlandse Verkeersondersteuning B.V.'});
 const width=210, margin=18, lineWidth=width-2*margin;
 let y=0;
 const page=()=>{pdf.setFillColor(20,43,61);pdf.rect(0,0,width,27,'F');pdf.setTextColor(255);pdf.setFont('helvetica','bold');pdf.setFontSize(20);pdf.text('NVO',margin,13);pdf.setFontSize(9);pdf.setFont('helvetica','normal');pdf.text('Nederlandse Verkeersondersteuning B.V.',margin,20);pdf.setTextColor(20,43,61);y=37;};
 const room=h=>{if(y+h>275){pdf.addPage();page();}};
 const lines=(value,size=11,bold=false)=>{pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);const rows=pdf.splitTextToSize(String(value??''),lineWidth);for(const row of rows){room(size*.44+1);pdf.text(row,margin,y);y+=size*.44+1;}};
 page();lines(doc.title,19,true);lines(doc.project,13,true);
 lines('Proefversie – planningversie '+version+' | '+new Intl.DateTimeFormat('nl-NL',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Amsterdam'}).format(new Date()),9);
 if(doc.shift)lines(doc.shift.date+' | '+doc.shift.start+'–'+doc.shift.end+(doc.shift.overnight?' (volgende dag)':''));
 y+=5;
 for(const block of doc.blocks){
  room(25);pdf.setDrawColor(0,128,128);pdf.line(margin,y-3,width-margin,y-3);lines(block.title,14,true);
  if(block.location){
   const p=block.location,coordinates=p.lat.toFixed(5)+','+p.lon.toFixed(5);
   const target=new URL(navigationBase);target.hash=coordinates;
   const data=await QRCode.toDataURL(target.href,{errorCorrectionLevel:'M',margin:4,width:280});
   lines(p.name,11,true);lines(coordinates,10);room(44);
   pdf.addImage(data,'PNG',margin,y,35,35);
   pdf.setFontSize(10);pdf.text('Scan om te navigeren',margin+40,y+11);pdf.textWithLink('Open locatie op je telefoon',margin+40,y+19,{url:target.href});
   y+=40;
  }
  if(block.text)lines(block.text);
  y+=7;
 }
 for(let p=1;p<=pdf.getNumberOfPages();p++){pdf.setPage(p);pdf.setFontSize(9);pdf.setTextColor(80);pdf.text('NVO • Fictieve oefeninstructie',margin,287);pdf.text(p+' / '+pdf.getNumberOfPages(),width-margin,287,{align:'right'});}
 return pdf;
}
