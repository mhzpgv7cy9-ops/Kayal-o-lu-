importScripts('/legacy-browser.js?v=162','/notice-badge.js?v=162');
const CACHE='ks-shell-v236', SHELL=['/legacy-browser.js?v=162','/cast-tv-remote.js?v=233','/tv-schedule.js?v=224','/tv-program-library.js?v=224','/tv-schedule-view.js?v=231','/tv-hourly-feed.js?v=230','/tv-continuous.js?v=230','/tv-schedule.css?v=222','/camera.html','/camera-station.js?v=224','/camera-station.css?v=162','/cast-youtube.js?v=235','/cast-live-control.js?v=235','/cast-live-encoder.js?v=232','/cast-voice.js?v=211','/cast-adaptive.js?v=232','/cast-device.js?v=211','/cast-news.js?v=231','/cast-magazine.js?v=234','/cast-magazine.js?v=231','/cast-bulletin.js?v=230','/cast-showcase.js?v=217','/cast-league-snapshot.js?v=212','/cast-program.js?v=162','/cast-replay.js?v=192','/cast-tools.js?v=162','/cast-overlay.html','/cast-overlay.css?v=212','/cast-overlay.js?v=231','/cast-media.js?v=183','/cast-match.js?v=180','/broadcast-control.js?v=191','/broadcast-studio.js?v=235','/cast-qr.js?v=171','/vendor/cast-qr-vendor.min.js?v=162','/cast-peer.js?v=219','/cast-hybrid.js?v=219','/cast-zoom.js?v=211','/cast-lineup-ocr.js?v=178','/broadcast-studio.css?v=218','/broadcast-legacy.css?v=162','/broadcast-monitor-window.css?v=162','/photo-editor.js','/photo-editor.css?v=162','/splash/tribun-intro.mp4','/splash/tribun-poster.jpg','/install-stats.js?v=162','/splash.css?v=162','/splash.js?v=182','/media/magaza1956-banner-logo.webp','/media/ks-tv-broadcast-logo-transparent.svg','/media/ks-tv-broadcast-logo.png','/media/ks-tv-nav-logo.webp','/media/magaza1956-nav-logo.webp','/media/magaza1956-logo.webp','/media/store-diadora-top-product.svg','/media/store-forma-sari-product.svg','/media/store-forma-cubuklu-product.svg','/storefront.js?v=162','/store-core.js?v=162','/','/index.html','/kayai.js?v=162','/kayai-league.js','/kayai-rules.js','/kayai-fixtures.js?v=162','/kayai.css?v=162','/theme.js?v=162','/app.js?v=236','/match-core.js?v=162','/team-crests.js?v=162','/team-crests.js?v=98','/team-crests.js','/appearance.js?v=162','/notice-badge.js?v=162','/club-media.js?v=162','/live-operator.js?v=162','/style.css?v=162','/fan-community.js?v=162','/fan-community.css?v=162','/stamp-qr.js?v=162','/stamp-qr.js?v=98','/club-memory.js?v=162','/club-memory.css?v=162','/smart-matchday.js?v=162','/smart-matchday.js?v=98','/smart-matchday.js','/smart-matchday.css?v=162','/weather-forecast.js?v=162','/match-calendar.js?v=162','/academy.js?v=162','/academy.css?v=162','/club-inbox.js?v=162','/club-inbox.css?v=162','/media-studio.js?v=162','/media-studio.css?v=162','/sponsor-centre.js?v=162','/sponsor-centre.css?v=162','/away-travel.js?v=162','/away-travel.css?v=162','/magazine-reader.js?v=162','/magazine-reader.css?v=162','/player-profiles.js?v=162','/official-scores-ui.js?v=162','/media/kayai-mascot.svg','/media/sadece-kayaliogluspor.webp','/media/player-firat-aydan.webp','/media/player-mehmet-pala.webp','/media/coach-deniz-kerem-kacar.webp','/media/player-mustafa-cakici.webp','/media/player-emrecan-alkan.webp','/media/player-yunus-emre-gungor.webp','/media/player-hamitcan-duman.webp','/media/player-osman-cakir.webp','/media/player-haktan-morgul.webp','/media/player-halil-akman.webp','/media/player-emre-aydogan.webp','/media/player-erol-bican.webp','/media/player-rasim-akaslan.webp','/media/player-servet-can-hasirci.webp','/media/player-suleyman-kazak.webp','/media/player-mert-ayber.webp','/media/player-mehmet-koray-uslu.webp','/media/player-nurittin-efe-dengiz.webp','/media/player-batuhan-berke-aksu.webp','/media/player-ege-naymanci.webp','/media/player-burak-kucuk-yasar.webp','/media/player-muhammed-tanisman.webp','/manifest.webmanifest','/club-logo.png','/club-icon-192.png','/club-icon-512.png','/crests/karabulut.png','/crests/karakurt.png','/crests/akhisar1922.png','/crests/kirkagac-altay.png','/crests/turgutalp.png','/crests/golmarmara.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ks-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Safari requests bytes when playing inline MP4. Cache the complete media and
// respond with the exact requested slice so the intro also works offline.
async function introVideoResponse(request){
 const cached=await caches.match('/splash/tribun-intro.mp4');
 if(!cached)return fetch(request);
 const range=request.headers.get('range');
 if(!range)return cached;
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);
 const data=await cached.arrayBuffer(),n=data.byteLength;
 const invalid=()=>new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n,'Accept-Ranges':'bytes'}});
 if(!m||(!m[1]&&!m[2]))return invalid();
 let start=m[1]?Number(m[1]):Math.max(0,n-Number(m[2]));
 let end=m[1]&&m[2]?Math.min(n-1,Number(m[2])):n-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||start>=n)return invalid();
 return new Response(data.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${n}`,'Content-Length':String(end-start+1)}});
}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
 if(SHELL.includes(u.pathname+u.search)&&/\.(?:js|css)$/.test(u.pathname)){
  e.respondWith(caches.open(CACHE).then(async cache=>{const hit=await cache.match(e.request);if(hit)return hit;const r=await fetch(e.request);if(r.ok)await cache.put(e.request,r.clone());return r}));return
 }
 if(u.pathname==='/splash/tribun-intro.mp4'){e.respondWith(introVideoResponse(e.request));return}
 if(e.request.mode==='navigate'&&['/cast-youtube-connect.html','/cast-youtube-result.html'].includes(u.pathname))return;
 if(e.request.mode==='navigate'){
  e.respondWith(caches.open(CACHE).then(async cache=>{
   const fallback=await cache.match(u.pathname==='/camera.html'?'/camera.html':'/index.html');
   const net=fetch(e.request,{cache:'no-store'});if(!fallback)return net;
   let timer;try{return await Promise.race([net.catch(()=>fallback),new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),2200)})])}finally{clearTimeout(timer)}
  }));return
 }
 if(SHELL.includes(u.pathname)||SHELL.includes(u.pathname+u.search))e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))
});

let badgeQueue=Promise.resolve();
function updateBadge(action){
 // Concurrent pushes must not apply an older native count after a newer one.
 const task=badgeQueue.then(async()=>{const n=await KSNoticeBadge.update(action);await KSNoticeBadge.native(n);const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});cs.forEach(c=>c.postMessage({type:'NOTICE_BADGE_CHANGED'}))});
 badgeQueue=task.catch(()=>{});return badgeQueue;
}
function noticeId(value){return typeof value==='string'&&/^[a-zA-Z0-9-]{1,128}$/.test(value)?value:''}
function localId(){return 'local-'+crypto.randomUUID()}
async function rememberPublic(d){if(!['matches','news','tv','home'].includes(d.page))return;try{await KSNoticeBadge.snapshots({id:d.noticeId,title:d.title,body:d.body,page:d.page,matchId:d.matchId,created:d.created})}catch{}}
self.addEventListener('push',e=>{
 let d={};try{d=e.data?.json()||{}}catch{}
 const id=noticeId(d.noticeId)||(d.page==='admin'?'':localId()),title=d.title||'Kayalıoğluspor',body=d.body||'Yeni kulüp bildirimi',page=['matches','news','tv','admin'].includes(d.page)?d.page:'home',created=Date.now();
 const shown=self.registration.showNotification(title,{body,icon:'/club-icon-192.png',badge:'/club-icon-192.png',data:{page,matchId:d.matchId,noticeId:id,created}});
 e.waitUntil(Promise.all([
  shown,
  self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>cs.forEach(c=>c.postMessage({type:'CONTENT_CHANGED'}))),
  page==='admin'?Promise.resolve():Promise.all([rememberPublic({noticeId:id,title,body,page,matchId:d.matchId,created}),shown.catch(()=>{}).then(()=>updateBadge({type:'receive',id}))])
 ]));
});
// Bound platform APIs because some iOS versions fail to resolve navigate/focus
// promptly while an installed web app is suspended. Do not block the wake on IDB.
function limited(promise,ms){let timer;return Promise.race([Promise.resolve(promise).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),ms)})]).finally(()=>clearTimeout(timer))}
self.addEventListener('notificationclick',e=>{
 const n=e.notification,d=n.data||{},privateNotice=d.page==='admin',id=noticeId(d.noticeId)||(!privateNotice&&n.title&&n.body?localId():''),hash='#notifications'+(id?'/'+id:'');
 const url=new URL('/?notice='+encodeURIComponent(id||'latest')+hash,self.location.origin).href;
 // Unique tap, even when the same OS notification is opened again.
 const intent={id:id||'latest',token:crypto.randomUUID(),at:Date.now()};
 const message={type:'OPEN_NOTIFICATION',hash,intent};
 n.close();
 e.waitUntil((async()=>{
  const save=Promise.resolve().then(()=>KSNoticeBadge.pendingOpen?.({type:'save',intent})).catch(()=>null);
  const archive=(!privateNotice&&id)?(async()=>{
   if(n.title&&n.body)await rememberPublic({noticeId:id,title:n.title,body:n.body,page:d.page,matchId:d.matchId,created:d.created||Date.now()});
   await updateBadge({type:'read',id});
  })():Promise.resolve();
  const finish=()=>limited(Promise.allSettled([save,archive]),1800);
  const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  // Focus the existing installed window first. Try a direct message before AND
  // after focus, and persist the route so a missed message is recovered on resume.
  for(const c of cs){if(new URL(c.url).origin!==self.location.origin)continue;
   try{
    try{c.postMessage(message)}catch{}
    const focusing=Promise.resolve().then(()=>c.focus()).then(()=>true,()=>false);
    await limited(save,700);
    const focused=await limited(focusing,1500);
    try{c.postMessage(message)}catch{}
    // The direct URL also supports an older already-open client and a full reload.
    // Never assume a successful navigate alone means the suspended view changed.
    if(typeof c.navigate==='function'){
     const next=await limited(Promise.resolve().then(()=>c.navigate(url)),1800);
     if(next){try{next.postMessage(message)}catch{};if(!focused)await limited(Promise.resolve().then(()=>next.focus()),1000);await finish();return}
    }
    if(focused){await finish();return}
   }catch{}
  }
  await limited(save,700);await self.clients.openWindow(url);await finish();
 })());
});
