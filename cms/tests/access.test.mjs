import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validSession,canReview,sessionHash} from '../server/access.mjs';
const now=Date.now();const iso=n=>new Date(n).toISOString();const s={method:'email',created_at:iso(now-1000),last_seen:iso(now-1000),revoked_at:null,member:{active:true,role:'editor'}};
test('deny missing revoked and inactive sessions',()=>{assert.equal(validSession(null,now),false);assert.equal(validSession({...s,revoked_at:iso(now)},now),false);assert.equal(validSession({...s,member:{active:false,role:'admin'}},now),false);assert.equal(validSession(s,now),true)});
test('session limits are enforced',()=>{assert.equal(validSession({...s,last_seen:iso(now-15*60000)},now),false);assert.equal(validSession({...s,created_at:iso(now-8*3600000)},now),false)});
test('review rights restricted',()=>{assert.equal(canReview({role:'editor'},'news','approve'),false);assert.equal(canReview({role:'reviewer'},'company','approve'),false);assert.equal(canReview({role:'reviewer'},'news','approve'),true)});
test('server stores session hash not token',()=>assert.match(sessionHash('secret'),/^[0-9a-f]{64}$/));
