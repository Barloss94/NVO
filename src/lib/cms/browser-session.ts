// Memory-only, shared between Astro navigation and the React CMS islands.
// Never persist the opaque credential on the shared GitHub Pages origin.
export type CmsMode = 'demo' | 'live';
const tokens: Record<CmsMode, string> = {demo:'',live:''};
const listeners = new Set<() => void>();
export const getCmsToken = (mode:CmsMode) => tokens[mode];
export function setCmsToken(mode:CmsMode, token:string) {
 if (token && !/^[a-f0-9]{64}$/.test(token)) throw new Error('Ongeldige sessie.');
 if (tokens[mode] === token) return;
 tokens[mode] = token;
 for (const listener of listeners) listener();
}
export function subscribeCmsSession(listener:()=>void) {
 listeners.add(listener);
 return () => {listeners.delete(listener);};
}
export function cmsSessionRequest(mode:CmsMode, path:string, token:string, options:RequestInit={}) {
 const endpoint='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms'+(mode==='demo'?'-test':'')+'/';
 return fetch(endpoint+path,{...options,headers:{[mode==='demo'?'X-NVO-Test-Session':'X-NVO-Session']:token,...options.headers},credentials:'omit',cache:'no-store',redirect:'error'});
}
export async function logoutCms(mode:CmsMode) {
 const token=getCmsToken(mode);
 setCmsToken(mode,'');
 if(!token)return true;
 try {
  const response=await cmsSessionRequest(mode,'logout',token,{method:'POST'});
  return response.ok||response.status===401;
 } catch {return false;}
}
