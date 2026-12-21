import {test} from 'node:test';
import assert from 'node:assert/strict';
import {invitationService,validEmail,validPassword} from '../server/invites.mjs';
test('invite validates a single email and strong password',()=>{assert.equal(validEmail('test@example.invalid'),true);for(const invalid of ['a,b@example.invalid','a@example.invalid\r\nBcc: other@example.invalid','a@b','a@example.invalid,other@example.invalid'])assert.equal(validEmail(invalid),false);assert.equal(validPassword('short'),false);assert.equal(validPassword('abcdefghijklmno'),true);});
test('editor and email session cannot invite, admin invitation is single use and no token stored raw',async()=>{
 let stored,link,created=0;const db=async(path,o={})=>{if(path.startsWith('nvo_cms_invites?on_conflict')){stored=JSON.parse(o.body);return null;}if(path.startsWith('nvo_cms_invites?token_hash')){const result=stored;stored=null;return result?[result]:[];}if(path.startsWith('nvo_cms_members?'))return [{user_id:'admin'}];return null;};
 const service=invitationService({db,origin:'https://example.invalid',send:async(_,x)=>{link=x},createUser:async()=>{created++;return {id:'user'}},removeUser:async()=>{}});
 const s={member:{role:'admin'},method:'passkey',created_at:new Date().toISOString(),user_id:'admin'};
 await assert.rejects(service.invite({...s,member:{role:'editor'}},'a@example.invalid','editor'));await assert.rejects(service.invite({...s,method:'email'},'a@example.invalid','editor'));await assert.rejects(service.invite(s,'a@example.invalid','admin'));
 await service.invite(s,'a@example.invalid','editor');const token=link.split('#invite=')[1];assert.notEqual(token,stored.token_hash);await service.accept(token,'long-safe-test-password');await assert.rejects(service.accept(token,'long-safe-test-password'));assert.equal(created,1);
});
