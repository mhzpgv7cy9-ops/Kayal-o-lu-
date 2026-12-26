const consentKey='ks-install-metrics-choice-v1',idKey='ks-install-metrics-id-v1',dayKey='ks-install-metrics-day-v1';
const localDay=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function installationPlatform(nav,windowObject){
 const ua=nav.userAgent||'';
 if(/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&nav.maxTouchPoints>1))return 'ios';
 if(/Android/i.test(ua))return 'android';
 return 'other';
}
export function createInstallTracker({win=globalThis.window,doc=globalThis.document,nav=globalThis.navigator,storage,cryptoObject=globalThis.crypto,fetcher=globalThis.fetch,now=Date.now}={}){
 const installed=()=>win.matchMedia('(display-mode: standalone)').matches||nav.standalone===true||win.matchMedia('(display-mode: fullscreen)').matches;
 const get=k=>{try{return (storage??win.localStorage).getItem(k)}catch{return null}};
 const set=(k,v)=>{try{(storage??win.localStorage).setItem(k,v);return true}catch{return false}};
 let inProgress=false,lastAttempt=0;
 async function record(){
  if(!installed()||doc.visibilityState!=='visible'||nav.onLine===false||get(consentKey)!=='yes'||inProgress)return false;
  const time=now(),day=localDay(time);
  if(get(dayKey)===day||time-lastAttempt<30000&&lastAttempt!==0)return false;
  let id=get(idKey);
  if(!id){if(typeof cryptoObject?.randomUUID!=='function')return false;id=cryptoObject.randomUUID();if(!set(idKey,id))return false}
  lastAttempt=time;inProgress=true;
  try{
   const r=await fetcher('/api/push',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',cache:'no-store',body:JSON.stringify({action:'recordInstall',installationId:id,platform:installationPlatform(nav,win)})});
   if(!r.ok)return false;if(get(consentKey)==='yes')set(dayKey,day);return true;
  }catch{return false}finally{inProgress=false}
 }
 function choose(yes){
  if(!set(consentKey,yes?'yes':'no'))return false;
  if(yes){lastAttempt=0;void record()}
  return true;
 }
 return {installed,choice:()=>get(consentKey),choose,record};
}
export function installConsentCard({E,button,tracker,toast}){
 if(!tracker.installed())return null;
 const c=E('section','card install-metrics-consent');
 const render=()=>{const value=tracker.choice();c.replaceChildren(
  E('h3','','Uygulama istatistikleri'),
  E('p','meta','Kurulu uygulamanın kullanımını ölçmek için isteğe bağlı rastgele bir cihaz anahtarı ve yalnızca iPhone/Android/diğer kategorisi kullanılır. Kimlik, konum veya hesap bilgileri ölçüme eklenmez. Sunucuda bireysel kayıt yerine yaklaşık toplu sayılar tutulur. İzni istediğiniz zaman kapatabilirsiniz; geçmiş toplu sayılar değişmez.'),
  E('p','meta',value==='yes'?'İstatistik paylaşımı açık':value==='no'?'İstatistik paylaşımı kapalı':'İstatistik paylaşımı isteğe bağlıdır.'),
  E('div','form-actions',value==='yes'?null:button('İzin ver',()=>{if(!tracker.choose(true))toast('Ölçüm tercihi kaydedilemedi.');render()},'secondary'),value==='no'?null:button(value==='yes'?'Paylaşımı kapat':'İzin verme',()=>{if(!tracker.choose(false))toast('Ölçüm tercihi kaydedilemedi.');render()},'outline'))
 )};
 render();return c;
}
export function installStatsView({E,button,fetcher=globalThis.fetch}){
 const section=E('section','card install-metrics'),result=E('div','install-metrics-results',E('p','meta','İstatistikler yükleniyor…'));
 let loading=false;
 const fmt=n=>new Intl.NumberFormat('tr-TR').format(Number(n)||0);
 const load=async()=>{if(loading)return;loading=true;result.replaceChildren(E('p','meta','İstatistikler yükleniyor…'));try{
  const r=await fetcher('/api/push?installStats=1',{cache:'no-store',credentials:'same-origin'});
  if(!r.ok)throw Error('İstatistikler alınamadı.');
  const d=await r.json(),metric=(title,num,detail)=>E('article','install-metric-card',E('span','meta',title),E('strong','install-metric-value',fmt(num)),E('small','meta',detail));
  result.replaceChildren(
   E('p','notice',d.firstDay?'Ölçüm başlangıcı: '+d.firstDay+' • Ana ekrandan açıp ölçüme izin veren cihazlar.':'Henüz ölçüme izin veren kurulu uygulama açılışı kaydedilmedi.'),
   E('div','install-metrics-grid',metric('Toplam kurulu uygulama',d.total,'Tahmini tekil cihaz'),metric('Bugün aktif',d.activeToday,'Türkiye saati'),metric('Bildirim aboneliği',d.pushSubscriptions,'Kayıtlı push adresi (kişi sayısı değil)')),
   E('h3','','Cihaz dağılımı'),E('div','install-metrics-grid',metric('iPhone / iPad',d.platforms.ios,'iOS / iPadOS'),metric('Android',d.platforms.android,'Android'),metric('Diğer',d.platforms.other,'Diğer kurulumlar')),
   E('h3','','Son 7 gün'),E('div','install-daily-list',d.daily.map(row=>E('div','admin-row',E('span','',row.day.split('-').reverse().join('.')),E('strong','',fmt(row.count))))),
   E('p','meta','Sayılar ölçüme izin veren ve ana ekrandan uygulamayı açan kurulumların yaklaşık sayısıdır. Geçmiş indirmeler, kaldırılan uygulamalar ve tarayıcı ziyaretleri ölçülmez. Aynı kişi birden fazla cihazda sayılabilir; uygulama verilerinin silinmesi yeniden sayılmaya neden olabilir.')
  );
 }catch{result.replaceChildren(E('p','notice','İstatistikler şu anda alınamadı. Tekrar deneyin.'))}finally{loading=false}};
 section.append(E('div','section-top',E('h2','','Uygulama istatistikleri'),button('Yenile',load,'outline')),result);void load();return section;
}
