// Client-side selection only. The server independently checks size, format and capacity.
export const ONBOARDING_MAX_BYTES=25*1024*1024;
const MAX_DOCUMENTS=20;
const number=new Intl.NumberFormat('nl-NL');

/** @param {{name:string,size:number}} file */
export function onboardingFileError(file){
 if(file.size>ONBOARDING_MAX_BYTES)
  return 'Bestand is te groot ('+number.format(file.size)+' bytes). Maximaal 25 MiB ('+number.format(ONBOARDING_MAX_BYTES)+' bytes) per bestand.';
 if(file.size===0)return 'Het bestand is leeg.';
 if(!/\.(pdf|png|jpe?g|txt)$/i.test(file.name))return 'Bestandstype niet toegestaan. Kies een PDF, PNG, JPG of TXT.';
 if(file.name.length>120)return 'De bestandsnaam is te lang (maximaal 120 tekens).';
 return '';
}

/**
 * @template {{name:string,size:number}} T
 * @param {T[]} files
 * @param {number} existingCount
 */
export function selectOnboardingFiles(files,existingCount){
 /** @type {T[]} */
 const accepted=[];
 /** @type {{name:string,reason:string}[]} */
 const rejected=[];
 for(const file of files){
  const reason=onboardingFileError(file)||(existingCount+accepted.length>=MAX_DOCUMENTS?'Het maximum van 20 documenten per proefdossier is bereikt.':'');
  if(reason)rejected.push({name:file.name,reason});
  else accepted.push(file);
 }
 return {accepted,rejected};
}
