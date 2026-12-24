// Test portal only: no caching, no auth, no production requests.
self.addEventListener('push', event => {
 if (!self.registration.scope.startsWith('https://barloss94.github.io/NVO/medewerkersportaal/')) return;
 let message;
 try { message=event.data?.json(); } catch { return; }
 if(typeof message?.title!=='string'||!message.title.startsWith('NVO proefportaal · ')||typeof message.body!=='string'||!/^nvo-[a-f0-9]{24}$/.test(message.tag||''))return;
 event.waitUntil(self.registration.showNotification(message.title.slice(0,100),{body:message.body.slice(0,200),tag:message.tag,renotify:false,data:{url:self.registration.scope}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 if(!self.registration.scope.startsWith('https://barloss94.github.io/NVO/medewerkersportaal/'))return;
 event.waitUntil((async()=>{
  const existing=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(c=>c.url.startsWith(self.registration.scope));
  if(existing)return existing.focus();
  return self.clients.openWindow(self.registration.scope);
 })());
});
