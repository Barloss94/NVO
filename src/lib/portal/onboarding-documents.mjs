// Canonical document catalog. Pass sides are distinct stored categories so a
// scan, retry and review always refer to the exact side that was selected.
export const onboardingDocumentGroups=[
 {id:'vkr',label:'VKR-pas',fields:[
  {id:'aanstelpas_voor',label:'Voorzijde',multiple:false},
  {id:'aanstelpas_achter',label:'Achterzijde',multiple:false},
  {id:'aanstelpas_beide',label:'Beide zijden in één bestand',multiple:false}
 ]},
 {id:'vca',label:'VCA-certificaat',fields:[{id:'vca_certificaat',label:'Bestand(en) kiezen',multiple:true}]},
 {id:'contract',label:'Arbeidsovereenkomst',fields:[{id:'contract',label:'Bestand(en) kiezen',multiple:true}]},
 {id:'rijbewijs',label:'Rijbewijs',fields:[
  {id:'rijbewijs_voor',label:'Voorzijde',multiple:false},
  {id:'rijbewijs_achter',label:'Achterzijde',multiple:false},
  {id:'rijbewijs_beide',label:'Beide zijden in één bestand',multiple:false}
 ]},
 {id:'opleiding',label:'Opleidingsbewijs',fields:[{id:'opleiding',label:'Bestand(en) kiezen',multiple:true}]},
 {id:'brl',label:'BRL-kwalificatiebewijs',fields:[{id:'brl_kwalificatie',label:'Bestand(en) kiezen',multiple:true}]},
 {id:'certificaat',label:'Certificaat (algemeen)',fields:[{id:'certificaat',label:'Bestand(en) kiezen',multiple:true}]},
 {id:'overig',label:'Overig document',fields:[{id:'overig',label:'Bestand(en) kiezen',multiple:true}]}
];
/** @type {Record<string,string>} */
export const onboardingCategoryLabels={
 // Existing dossiers are left intact; their side cannot be inferred.
 aanstelpas:'VKR-pas (zijde niet opgegeven)',
 rijbewijs:'Rijbewijs (zijde niet opgegeven)',
 ...Object.fromEntries(onboardingDocumentGroups.flatMap(group=>group.fields.map(f=>[
  f.id,group.fields.length===1?group.label:group.label+' – '+f.label
 ])))
};
export const onboardingCategories=Object.freeze(Object.keys(onboardingCategoryLabels));
export const onboardingNewCategories=Object.freeze(onboardingDocumentGroups.flatMap(group=>group.fields.map(f=>f.id)));
