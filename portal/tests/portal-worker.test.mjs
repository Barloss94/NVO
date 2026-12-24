import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../worker/portal-sw.js',import.meta.url),'utf8');
const scope='https://barloss94.github.io/NVO/medewerkersportaal/';
const valid={title:'NVO proefportaal · Medewerker 1',body:'Testmelding',tag:'nvo-0123456789abcdef01234567'};
function worker(currentScope=scope,windows=[]){
 const events=new Map(),notifications=[],opened=[];
 const self={registration:{scope:currentScope,showNotification:async(...args)=>{notifications.push(args);}},clients:{matchAll:async()=>windows,openWindow:async url=>{opened.push(url);}},addEventListener:(name,fn)=>events.set(name,fn)};
 runInNewContext(source,{self});
 const dispatch=async(name,event)=>{const pending=[];events.get(name)({...event,waitUntil:p=>pending.push(p)});await Promise.all(pending);return pending.length;};
 return {notifications,opened,dispatch};
}
const payload=value=>({data:{json:()=>value}});

test('scoped worker displays valid notifications and rejects malformed or unrelated payloads',async()=>{
 const w=worker();
 assert.equal(await w.dispatch('push',payload(valid)),1);
 assert.equal(w.notifications.length,1);
 const [title,options]=w.notifications[0];assert.equal(title,valid.title);assert.equal(options.body,valid.body);assert.equal(options.tag,valid.tag);assert.equal(options.data.url,scope);
 await w.dispatch('push',{data:{json:()=>{throw Error('invalid JSON');}}});
 for(const message of [null,{...valid,title:'Other service'},{...valid,tag:'arbitrary-tag'},{...valid,body:123}]) await w.dispatch('push',payload(message));
 assert.equal(w.notifications.length,1);
});

test('wrong origin, path or nested registration scope cannot display notifications or open windows',async()=>{
 for(const wrong of ['https://nederlandseverkeersondersteuning.nl/medewerkersportaal/', 'https://barloss94.github.io/NVO/',scope+'other/']){
  const w=worker(wrong);let closed=0;
  assert.equal(await w.dispatch('push',payload(valid)),0);
  assert.equal(await w.dispatch('notificationclick',{notification:{close:()=>closed++}}),0);
  assert.equal(closed,1);assert.equal(w.notifications.length,0);assert.equal(w.opened.length,0);
 }
});

test('a click focuses only a portal window or opens the fixed portal URL',async()=>{
 let focused=0,unrelated=0,closed=0;
 const other={url:'https://barloss94.github.io/NVO/',focus:()=>unrelated++};
 const own={url:scope+'?test=1',focus:()=>focused++};
 const w=worker(scope,[other,own]);
 await w.dispatch('notificationclick',{notification:{close:()=>closed++,data:{url:'https://unrelated.invalid/'}}});
 assert.equal(focused,1);assert.equal(unrelated,0);assert.equal(closed,1);assert.equal(w.opened.length,0);
 const second=worker(scope,[other]);await second.dispatch('notificationclick',{notification:{close:()=>{},data:{url:'https://unrelated.invalid/'}}});
 assert.deepEqual(second.opened,[scope]);
});
