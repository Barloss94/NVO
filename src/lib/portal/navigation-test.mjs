// Fixed synthetic coordinates only; never use the visitor's location.
export const testPosts=[
 {id:'a',label:'Proefpost A',lat:52.38095,lon:4.63985},
 {id:'b',label:'Proefpost B',lat:52.38932,lon:4.65163}
];
export const testApps=[
 {id:'fm-android',label:'Flitsmeister – Android / Chrome',note:'Experimenteel: gerichte geo-intent naar Flitsmeister'},
 {id:'fm-ios',label:'Flitsmeister – iPhone',note:'Experimentele app-link; ondersteuning niet bevestigd'},
 {id:'geo',label:'Standaard kaartapp (Android)',note:'Kan een appkeuzescherm tonen; start niet per se een route'},
 {id:'google',label:'Google Maps',note:'Route naar de proefcoördinaten'},
 {id:'waze',label:'Waze',note:'Navigeren naar de proefcoördinaten'},
 {id:'apple',label:'Apple Kaarten',note:'Route naar de proefcoördinaten'}
];
export function navigationLinks(postId,pageUrl){
 const p=testPosts.find(p=>p.id===postId);if(!p)throw Error('Ongeldige proefpost');
 const coordinates=p.lat.toFixed(5)+','+p.lon.toFixed(5);
 const fallback=new URL(pageUrl);fallback.search='';fallback.hash='';
 if(!['https:','http:'].includes(fallback.protocol))throw Error('Ongeldige testpagina');
 fallback.searchParams.set('post',p.id);fallback.searchParams.set('fallback','flitsmeister');
 return {
  coordinates,
  urls:{
   'fm-android':'intent:'+coordinates+'#Intent;scheme=geo;action=android.intent.action.VIEW;package=nl.flitsmeister;S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end',
   'fm-ios':'flitsmeister://?geo='+coordinates,
   geo:'geo:'+coordinates,
   google:'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(coordinates)+'&travelmode=driving',
   waze:'https://waze.com/ul?ll='+encodeURIComponent(coordinates)+'&navigate=yes',
   apple:'https://maps.apple.com/directions?destination='+encodeURIComponent(coordinates)+'&mode=driving'
  }
 };
}
