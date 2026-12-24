const CACHE='ks-shell-v67', SHELL=['/','/index.html','/theme.js?v=67','/app.js?v=67','/style.css?v=67','/manifest.webmanifest','/club-logo.png','/club-icon-192.png','/club-icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ks-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/index.html')));return}
 if(SHELL.includes(u.pathname)||SHELL.includes(u.pathname+u.search))e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))
});

self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(self.registration.showNotification(d.title||'Kayalıoğluspor',{body:d.body||'Yeni kulüp bildirimi',icon:'/club-icon-192.png',badge:'/club-icon-192.png',data:{page:['matches','news','tv','admin'].includes(d.page)?d.page:'home',matchId:d.matchId,noticeId:d.noticeId}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const id=e.notification.data?.noticeId||'';const hash='#notifications'+(id?'/'+encodeURIComponent(id):'');const url=new URL('/?notice='+encodeURIComponent(id||'latest')+hash,self.location.origin).href;e.waitUntil((async()=>{const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of cs){if(new URL(c.url).origin!==self.location.origin)continue;try{await c.focus();c.postMessage({type:'OPEN_NOTIFICATION',hash});return}catch{}}await self.clients.openWindow(url)})())});
