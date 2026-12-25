// First-party, aggregate-only sponsor measurement. A random token is created for
// each event independently; there is no user/device/session identifier sent.
// Tab/day impression deduplication stays in sessionStorage, never on the server.
const idPattern=/^[a-zA-Z0-9-]{1,80}$/;
const storageKey='ks-sponsor-impressions-v1';
const minVisible=0.5,visibleMs=1000;
function today(now){return new Date(now+3*3600000).toISOString().slice(0,10)}
function safeHref(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}
}
function randomEventId(cryptoObject){
 if(typeof cryptoObject?.randomUUID==='function')return cryptoObject.randomUUID();
 if(typeof cryptoObject?.getRandomValues!=='function')return null;
 const b=cryptoObject.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
export function createSponsorTracker(options={}){
 const d=options.document??globalThis.document;
 const fetcher=options.fetcher??globalThis.fetch?.bind(globalThis);
 const cryptoObject=options.crypto??globalThis.crypto;
 const now=options.now??Date.now;
 const delay=options.setTimeout??globalThis.setTimeout.bind(globalThis);
 const clear=options.clearTimeout??globalThis.clearTimeout.bind(globalThis);
 const Observer=options.IntersectionObserver??globalThis.IntersectionObserver;
 const Mutator=options.MutationObserver??globalThis.MutationObserver;
 let storage=options.storage;
 if(storage===undefined)try{storage=globalThis.sessionStorage}catch{}
 const active=new Map(),installed=new WeakSet(),pending=new Set();
 let local={day:'',rows:{}},observer=null,mutator=null,visibilityBound=false;
 function snapshot(day){
  let stored;
  try{stored=JSON.parse(storage?.getItem(storageKey)||'null')}catch{}
  // In-memory state is authoritative within this JS instance. Storage is used
  // across document reloads in this tab only. Discard old day markers.
  if(local.day!==day)local={day,rows:{}};
  if(stored?.day===day&&stored.rows&&typeof stored.rows==='object'){
   for(const [id,row] of Object.entries(stored.rows)){
    if(!idPattern.test(id)||!row||typeof row.eventId!=='string'||!(/^[a-f0-9-]{36}$/i.test(row.eventId)))continue;
    if(!Object.hasOwn(local.rows,id)||row.sent===true)local.rows[id]={eventId:row.eventId,sent:row.sent===true};
   }
  }
  return local.rows;
 }
 function store(day,rows){try{storage?.setItem(storageKey,JSON.stringify({day,rows}))}catch{}}
 async function send(sponsorId,event,eventId){
  if(!fetcher||!eventId)return false;
  try{
   const r=await fetcher('/api/sponsor',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true,body:JSON.stringify({sponsorId,event,eventId})});
   return Boolean(r.ok);
  }catch{return false}
 }
 async function recordVisible(sponsorId){
  const day=today(now()),rows=snapshot(day),key=day+'|'+sponsorId;
  if(rows[sponsorId]?.sent||pending.has(key))return;
  const eventId=rows[sponsorId]?.eventId||randomEventId(cryptoObject);if(!eventId)return;
  rows[sponsorId]={eventId,sent:false};store(day,rows);pending.add(key);
  const ok=await send(sponsorId,'impression',eventId);
  pending.delete(key);
  // A failed/lost response preserves the same per-event nonce for a later
  // actual visibility retry. A successful duplicate response also marks sent.
  if(today(now())!==day)return;
  const latest=snapshot(day);
  if(latest[sponsorId]?.eventId===eventId&&ok){latest[sponsorId]={eventId,sent:true};store(day,latest);}
 }
 function foreground(){return d?.visibilityState==='visible'}
 function cancel(s){if(s.timer!==null){clear(s.timer);s.timer=null}}
 function schedule(card,s){
  cancel(s);
  if(!card.isConnected||!foreground()||s.ratio<minVisible)return;
  if(snapshot(today(now()))[s.id]?.sent)return;
  s.timer=delay(()=>{
   s.timer=null;
   if(card.isConnected&&foreground()&&s.ratio>=minVisible)void recordVisible(s.id);
  },visibleMs);
 }
 function cleanup(){
  for(const [card,s] of active){if(!card.isConnected){cancel(s);observer?.unobserve(card);active.delete(card)}}
  if(active.size===0){mutator?.disconnect();mutator=null;if(visibilityBound){d?.removeEventListener?.('visibilitychange',visibilityChanged);visibilityBound=false}}
 }
 function visibilityChanged(){
  cleanup();for(const [card,s] of active){if(foreground())schedule(card,s);else cancel(s)}
 }
 function observerFor(){
  if(!Observer||!d)return null;
  if(!observer)observer=new Observer(entries=>{
   for(const entry of entries){
    const s=active.get(entry.target);if(!s)continue;
    if(!entry.target.isConnected){cancel(s);observer.unobserve(entry.target);active.delete(entry.target);continue;}
    const ratio=entry.isIntersecting?Number(entry.intersectionRatio)||0:0;
    if((s.ratio>=minVisible)!==(ratio>=minVisible)){s.ratio=ratio;schedule(entry.target,s)}else s.ratio=ratio;
   }
   cleanup();
  },{threshold:[0,minVisible,1]});
  return observer;
 }
 function armCleanup(){
  if(!visibilityBound){d?.addEventListener?.('visibilitychange',visibilityChanged);visibilityBound=true}
  if(!mutator&&Mutator&&d?.body){mutator=new Mutator(cleanup);mutator.observe(d.body,{childList:true,subtree:true})}
 }
 function instrument(card,sponsor){
  const id=sponsor?.id,href=safeHref(sponsor?.website);
  if(!card||typeof id!=='string'||!idPattern.test(id)||installed.has(card))return card;
  installed.add(card);
  if(href){
   const click=e=>{
    // Count only trusted, uncancelled native activation of the sponsor's own
    // outbound URL. Keyboard activation is handled by the normal click event.
    if(e.isTrusted!==true||e.defaultPrevented||(e.type==='auxclick'&&e.button!==1)||(e.type==='click'&&e.button!==undefined&&e.button!==0))return;
    const link=e.target?.closest?.('a[href]');
    if(!link||!card.contains(link)||safeHref(link.href)!==href)return;
    const eventId=randomEventId(cryptoObject);if(eventId)void send(id,'click',eventId);
   };
   card.addEventListener('click',click);card.addEventListener('auxclick',click);
  }
  const obs=observerFor();
  if(obs){active.set(card,{id,ratio:0,timer:null});obs.observe(card);armCleanup()}
  return card;
 }
 return {instrument};
}
let tracker;
export function instrumentSponsorCard(card,sponsor){
 if(!globalThis.document)return card;
 if(!tracker)tracker=createSponsorTracker();
 return tracker.instrument(card,sponsor);
}

function formatDay(day){if(!/^\d{4}-\d{2}-\d{2}$/.test(day||''))return '';const [y,m,d]=day.split('-');return d+'.'+m+'.'+y}
function formatStamp(value){if(!value||!Number.isFinite(Date.parse(value)))return '';return new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}
const count=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('tr-TR'):'—';
export function sponsorAnalyticsView({E,button,sponsors=[],fetcher=globalThis.fetch?.bind(globalThis)}){
 const period=E('select','sponsor-period');period.setAttribute('aria-label','Ölçüm dönemi');
 for(const n of [7,30,90]){const o=E('option','',n+' gün');o.value=String(n);if(n===30)o.selected=true;period.append(o)}
 const output=E('div','sponsor-analytics-output',E('p','meta','Ölçüm verilerini yükleyin.'));
 const hint=E('p','meta sponsor-privacy-note','Bu ölçümler yalnızca uygulama içindeki görünür sponsor kartları ve sponsor bağlantısı tıklamalarıdır. Tekil kişi, reklam dönüşümü, sponsor sitesindeki ziyaret veya satış anlamına gelmez. Üye/cihaz kimliği kaydedilmez.');
 let ticket=0;
 const refresh=button('Ölçümleri yenile',async()=>{
  const t=++ticket;refresh.disabled=true;output.replaceChildren(E('p','meta','Hazırlanıyor…'));
  try{
   if(!fetcher)throw Error('Bağlantı bulunamadı.');
   const r=await fetcher('/api/sponsor?days='+encodeURIComponent(period.value),{cache:'no-store',credentials:'same-origin'});
   const j=await r.json();
   if(!r.ok)throw Error(j.error||'Ölçümler alınamadı.');
   if(ticket!==t)return;
   if(!Array.isArray(j.rows))throw Error('Ölçüm yanıtı geçersiz.');
   const rows=j.rows;
   const totalImpressions=rows.reduce((n,x)=>n+(Number.isSafeInteger(x.impressions)&&x.impressions>=0?x.impressions:0),0);
   const totalClicks=rows.reduce((n,x)=>n+(Number.isSafeInteger(x.clicks)&&x.clicks>=0?x.clicks:0),0);
   const stats=(impressions,clicks)=>E('div','sponsor-measure-grid',E('div','sponsor-measure',E('strong','',count(impressions)),E('span','meta','Kayıtlı gösterim')),E('div','sponsor-measure',E('strong','',count(clicks)),E('span','meta','Bağlantı tıklaması')));
   output.replaceChildren(
    E('p','meta',formatDay(j.from)+' – '+formatDay(j.to)+' • Türkiye saati • '+(j.retentionDays||90)+' gün saklama'),
    E('p','meta',j.trackingStartedAt?'Ölçüm başlangıcı: '+formatStamp(j.trackingStartedAt):'Henüz kaydedilmiş ölçüm yok. Geçmiş gösterimler tahmin edilmedi.'),
    E('section','sponsor-analytics-total',E('h3','','Toplam'),stats(totalImpressions,totalClicks)),
    ...(rows.length?rows.map(x=>E('article','card sponsor-measure-card',E('h3','',String(x.name||'Sponsor')),stats(x.impressions,x.clicks))):[E('p','meta','Kayıtlı sponsor yok.')]),
    E('p','meta',String(j.method||'Uygulama içi anonim toplu ölçüm.'))
   );
  }catch(e){if(ticket===t)output.replaceChildren(E('div','notice',e.message||'Ölçümler alınamadı.'))}finally{if(ticket===t)refresh.disabled=false}
 },'outline');
 period.addEventListener('change',()=>{ticket++;refresh.disabled=false;output.replaceChildren(E('p','meta','Dönem değişti. Ölçümleri yenile düğmesine basın.'))});
 return E('section','card sponsor-centre',E('div','section-top',E('h2','','Sponsor ölçüm merkezi')),hint,E('p','meta',(Array.isArray(sponsors)?sponsors.length:0)+' sponsor kaydı • Yalnızca yönetici'),E('div','sponsor-centre-controls',period,refresh),output);
}
