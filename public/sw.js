importScripts('/notice-badge.js?v=111');
const CACHE='ks-shell-v111', SHELL=['/','/index.html','/kayai.js?v=111','/kayai.css?v=111','/theme.js?v=111','/app.js?v=111','/match-core.js?v=111','/team-crests.js?v=111','/team-crests.js','/appearance.js?v=111','/notice-badge.js?v=111','/club-media.js?v=111','/live-operator.js?v=111','/style.css?v=111','/fan-community.js?v=111','/fan-community.css?v=111','/stamp-qr.js?v=111','/club-memory.js?v=111','/club-memory.css?v=111','/smart-matchday.js?v=111','/smart-matchday.js','/smart-matchday.css?v=111','/weather-forecast.js?v=111','/match-calendar.js?v=111','/academy.js?v=111','/academy.css?v=111','/club-inbox.js?v=111','/club-inbox.css?v=111','/media-studio.js?v=111','/media-studio.css?v=111','/sponsor-centre.js?v=111','/sponsor-centre.css?v=111','/away-travel.js?v=111','/away-travel.css?v=111','/magazine-reader.js?v=111','/magazine-reader.css?v=111','/player-profiles.js?v=111','/official-scores-ui.js?v=111','/media/kayai-mascot.jpg','/media/player-firat-aydan.webp','/media/player-mehmet-pala.webp','/media/coach-deniz-kerem-kacar.webp','/media/player-mustafa-cakici.webp','/media/player-emrecan-alkan.webp','/media/player-yunus-emre-gungor.webp','/media/player-hamitcan-duman.webp','/media/player-osman-cakir.webp','/media/player-haktan-morgul.webp','/media/player-halil-akman.webp','/media/player-emre-aydogan.webp','/media/player-erol-bican.webp','/media/player-rasim-akaslan.webp','/media/player-servet-can-hasirci.webp','/media/player-suleyman-kazak.webp','/media/player-mert-ayber.webp','/media/player-mehmet-koray-uslu.webp','/media/player-nurittin-efe-dengiz.webp','/media/player-batuhan-berke-aksu.webp','/media/player-ege-naymanci.webp','/media/player-burak-kucuk-yasar.webp','/media/player-muhammed-tanisman.webp','/manifest.webmanifest','/club-logo.png','/club-icon-192.png','/club-icon-512.png','/crests/karabulut.png','/crests/karakurt.png','/crests/akhisar1922.png','/crests/kirkagac-altay.png','/crests/turgutalp.png','/crests/golmarmara.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ks-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match('/index.html')));return}
 if(SHELL.includes(u.pathname)||SHELL.includes(u.pathname+u.search))e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request)))
});

async function updateBadge(action){try{const n=await KSNoticeBadge.update(action);await KSNoticeBadge.native(n);const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});cs.forEach(c=>c.postMessage({type:'NOTICE_BADGE_CHANGED'}))}catch{}}
function noticeId(value){return typeof value==='string'&&/^[a-zA-Z0-9-]{1,128}$/.test(value)?value:''}
function localId(){return 'local-'+crypto.randomUUID()}
async function rememberPublic(d){if(!['matches','news','tv','home'].includes(d.page))return;try{await KSNoticeBadge.snapshots({id:d.noticeId,title:d.title,body:d.body,page:d.page,matchId:d.matchId,created:d.created})}catch{}}
self.addEventListener('push',e=>{
 let d={};try{d=e.data?.json()||{}}catch{}
 const id=noticeId(d.noticeId)||(d.page==='admin'?'':localId()),title=d.title||'Kayalıoğluspor',body=d.body||'Yeni kulüp bildirimi',page=['matches','news','tv','admin'].includes(d.page)?d.page:'home',created=Date.now();
 e.waitUntil(Promise.all([
  self.registration.showNotification(title,{body,icon:'/club-icon-192.png',badge:'/club-icon-192.png',data:{page,matchId:d.matchId,noticeId:id,created}}),
  self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>cs.forEach(c=>c.postMessage({type:'CONTENT_CHANGED'}))),
  page==='admin'?Promise.resolve():Promise.all([rememberPublic({noticeId:id,title,body,page,matchId:d.matchId,created}),updateBadge({type:'receive',id})])
 ]));
});
self.addEventListener('notificationclick',e=>{
 const n=e.notification,d=n.data||{},privateNotice=d.page==='admin',id=noticeId(d.noticeId)||(!privateNotice&&n.title&&n.body?localId():''),hash='#notifications'+(id?'/'+id:'');
 const url=new URL('/?notice='+encodeURIComponent(id||'latest')+hash,self.location.origin).href;
 e.waitUntil((async()=>{
  if(!privateNotice&&id){
   // Old OS notifications can still supply their real title/body even when originally delivered without an ID.
   if(n.title&&n.body)await rememberPublic({noticeId:id,title:n.title,body:n.body,page:d.page,matchId:d.matchId,created:d.created||Date.now()});
   await updateBadge({type:'read',id});
  }
  n.close();
  const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const c of cs){if(new URL(c.url).origin!==self.location.origin)continue;try{
   // Navigate the existing iOS PWA window to the exact URL: message-only delivery may be missed during wake.
   if(typeof c.navigate==='function'){try{const next=await c.navigate(url);if(next){await next.focus();return}}catch{}}
   await c.focus();c.postMessage({type:'OPEN_NOTIFICATION',hash});return;
  }catch{}}
  await self.clients.openWindow(url);
 })());
});
