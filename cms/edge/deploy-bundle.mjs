import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const collect=async(items)=>Promise.all(items.map(async([path,name])=>({name,content:(await readFile(new URL(path,root),'utf8')).replaceAll("../server/","./").replaceAll("../../src/lib/cms/model.ts","./model.ts")})));
const shared=[['cms/server/access.mjs','access.mjs']];
const main=process.argv.includes('--build');
const files=process.argv.includes('--test')?await collect([...shared,['cms/edge/test-index.ts','index.ts'],['cms/edge/test-login.mjs','test-login.mjs'],['cms/edge/test-workspace.mjs','test-workspace.mjs'],['cms/edge/webp.mjs','webp.mjs'],['src/lib/cms/model.ts','model.ts']]):main?await collect([...shared,['cms/edge/build-index.ts','index.ts'],['cms/edge/build-handler.mjs','build-handler.mjs'],['cms/edge/github-oidc.mjs','github-oidc.mjs']]):await collect([...shared,['cms/edge/index.ts','index.ts'],['cms/edge/handler.mjs','handler.mjs'],['cms/edge/webp.mjs','webp.mjs'],['cms/server/auth.mjs','auth.mjs'],['cms/server/invites.mjs','invites.mjs'],['src/lib/cms/model.ts','model.ts'],['cms/edge/deno.json','deno.json']]);
console.log(JSON.stringify(files));
