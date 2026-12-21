const ISSUER='https://token.actions.githubusercontent.com';
export const AUDIENCE='nvo-cms-release-v1';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
export function allowedClaims(c,{now=Math.floor(Date.now()/1000),probe=false,repositoryId}={}){
 const ref=c.ref;
 return c.iss===ISSUER&&c.aud===AUDIENCE&&c.repository==='Barloss94/NVO'&&c.repository_id===(repositoryId||'1501382124')&&c.repository_visibility==='public'&&c.runner_environment==='github-hosted'&&
  (ref==='refs/heads/main'||(probe&&ref==='refs/heads/phase-8-cms'))&&c.workflow_ref==='Barloss94/NVO/.github/workflows/nvo-cms-release.yml@'+ref&&
  ['workflow_dispatch','schedule',...(probe?['push']:[])].includes(c.event_name)&&Number.isFinite(c.exp)&&Number.isFinite(c.nbf)&&Number.isFinite(c.iat)&&c.exp>now&&c.nbf<=now+10&&c.iat<=now+10&&c.exp-c.iat<=900;
}
export async function verifyGithub(token,{probe=false,repositoryId,fetcher=fetch}={}){
 if(typeof token!=='string'||token.length>12000)throw new Error('Invalid identity');
 const parts=token.split('.');if(parts.length!==3)throw new Error('Invalid token');
 const h=json(parts[0]),c=json(parts[1]);if(h.alg!=='RS256'||typeof h.kid!=='string'||!allowedClaims(c,{probe,repositoryId}))throw new Error('Denied claims');
 const r=await fetcher(ISSUER+'/.well-known/jwks',{signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Key retrieval failed');
 const jwk=(await r.json()).keys.find(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));if(!jwk)throw new Error('Unknown key');
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw new Error('Invalid signature');
 return c;
}
