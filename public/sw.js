const CACHE='ks-shell-v40', SHELL=['/','/index.html','/theme.js?v=40','/app.js?v=40','/style.css?v=40','/manifest.webmanifest','/club-logo.png','/club-icon-192.png','/club-icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ks-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/index.html')));return}
 if(SHELL.includes(u.pathname)||SHELL.includes(u.pathname+u.search))e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))
});

self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(self.registration.showNotification(d.title||'Kayalıoğluspor',{body:d.body||'Yeni kulüp bildirimi',icon:'/club-icon-192.png',badge:'/club-icon-192.png',data:{page:['matches','news','tv'].includes(d.page)?d.page:'home',matchId:d.matchId}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=new URL('/#'+(e.notification.data?.page||'home')+(e.notification.data?.page==='matches'&&e.notification.data?.matchId?'/'+encodeURIComponent(e.notification.data.matchId):''),self.location.origin).href;e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async cs=>{for(const c of cs){if(new URL(c.url).origin===self.location.origin){await c.navigate(url);return c.focus()}}return self.clients.openWindow(url)}))});
