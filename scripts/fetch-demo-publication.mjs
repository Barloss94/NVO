import {writeFile} from 'node:fs/promises';
import {parseSnapshot} from '../src/lib/cms/publication.mjs';
const endpoint='https://vihbxfezjfzjlklwpdtl.supabase.co/functions/v1/nvo-cms-test/published';
const r=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(20000),cache:'no-store'});if(!r.ok)throw Error('Published demo unavailable');const d=await r.json();if(d.snapshot?.mode!=='demo'||!(d.id===null||/^[a-f0-9-]{36}$/.test(d.id)))throw Error('Invalid demo receipt');parseSnapshot(d.snapshot);
const path=process.argv[2];if(!path)throw Error('Missing snapshot path');await writeFile(path,JSON.stringify(d.snapshot),{mode:0o600});console.log(d.id||'original');
