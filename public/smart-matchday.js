// Upcoming fixture and match-day essentials. No timers or network requests while off-screen.
// Venue/district recognition is explicit, not inferred from the away team's name.
// Kovalık's district and official name: Akhisar Belediye Meclisi, 03.03.2026,
// https://www.akhisar.bel.tr/images/rapor/meclis-kararlari/2026-yili-mart-ayi-meclis-kararlari.pdf#page=23
export const ASKF_FIXTURE_URL='https://manisaaskf.com.tr/fikstur?group=28&league=4&season=1';
export const TV_CHANNEL='https://www.youtube.com/@kayalioglusportv';
const HOUR=3600000,DAY=24*HOUR;
export const WEATHER_HORIZON_DAYS=5;
const DATE_PATTERN=/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const PLACE=Object.freeze({
  kovalik:{district:'Akhisar',name:'Hüseyin Sultan (Kovalık) Futbol Sahası',maps:'Hüseyin Sultan Kovalık Spor Tesisleri, Akhisar, Manisa'},
  kayalioglu:{district:'Akhisar',name:'Kayalıoğlu Stadı',maps:'Kayalıoğlu Stadı, Akhisar, Manisa'},
  soma:{district:'Soma',name:'Soma Atatürk Stadı',maps:'Soma Atatürk Stadı, Soma, Manisa'},
  gordes:{district:'Gördes',name:'Gördes Recep Tayyip Erdoğan Stadı',maps:'Gördes Recep Tayyip Erdoğan Stadı, Gördes, Manisa'},
  kirkagac:{district:'Kırkağaç',name:'Kırkağaç Stadı',maps:'Kırkağaç futbol sahası, Kırkağaç, Manisa'},
  golmarmara:{district:'Gölmarmara',name:'Gölmarmara futbol sahası',maps:'Gölmarmara futbol sahası, Gölmarmara, Manisa'},
});
function key(value){return String(value||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'');}
export function localMatchTime(value){
  if(typeof value!=='string'||!DATE_PATTERN.test(value))return null;
  const date=value.slice(0,10);const day=new Date(date+'T12:00:00Z');
  if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==date)return null;
  const n=Date.parse(value+':00+03:00');return Number.isFinite(n)?n:null;
}
function sameLocalDay(a,b){
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'});
  return fmt.format(a)===fmt.format(b);
}
function ourFixture(m){return (['kayalioglu','kayaliogluspor'].includes(key(m?.home))||['kayalioglu','kayaliogluspor'].includes(key(m?.away)))&&m?.home&&m?.away}
export function selectMatchdayMatch(matches=[],now=Date.now()){
  const rows=(Array.isArray(matches)?matches:[]).filter(ourFixture).map(m=>({m,time:localMatchTime(m.date)})).filter(x=>x.time!==null);
  const active=rows.filter(({m,time})=>m.status==='live'&&sameLocalDay(time,now)&&time<=now+HOUR&&time>=now-6*HOUR).sort((a,b)=>b.time-a.time)[0];
  if(active)return active.m;
  const delayed=rows.filter(({m,time})=>m.status==='scheduled'&&sameLocalDay(time,now)&&time<=now&&time>=now-4*HOUR).sort((a,b)=>b.time-a.time)[0];
  if(delayed)return delayed.m;
  return rows.filter(({m,time})=>m.status==='scheduled'&&time>now).sort((a,b)=>a.time-b.time)[0]?.m||null;
}
export function matchdayCountdown(match,now=Date.now()){
  const time=localMatchTime(match?.date);if(time===null)return {label:'Başlama saati bekleniyor',days:null,hours:null,minutes:null};
  if(match.status==='live')return {label:'Maç canlı — kulüp yönetimi güncelliyor',days:null,hours:null,minutes:null};
  if(time<=now)return {label:'Planlanan başlama saati geldi; resmî maç durumu bekleniyor.',days:null,hours:null,minutes:null};
  const remaining=Math.ceil((time-now)/60000);
  const days=Math.floor(remaining/1440),hours=Math.floor((remaining%1440)/60),minutes=remaining%60;
  return {label:'Başlama vuruşuna',days,hours,minutes};
}
export function matchdayVenue(raw){
  const name=typeof raw==='string'?raw.trim().slice(0,200):'';
  const slug=key(name);
  if(!slug||/^(saha|stadyum|stad|belirsiz|aciklanmadi|bekleniyor|planlanansaha)$/.test(slug))return {name:'Saha henüz açıklanmadı',district:null,mapsUrl:null,weatherUrl:null};
  // Prefer actual venue words. Never look at opponents to guess a district.
  const place=Object.entries(PLACE).find(([v])=>slug.includes(v))?.[1];
  if(!place)return {name,district:null,mapsUrl:null,weatherUrl:null};
  const mapsUrl='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(place.maps);
  const weatherUrl='https://www.mgm.gov.tr/tahmin/il-ve-ilceler.aspx?il=Manisa&ilce='+encodeURIComponent(place.district);
  return {name:place.name,district:place.district,mapsUrl,weatherUrl};
}
function fmtTime(value){return new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(value)}
function fmtDay(value){return new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'long',year:'numeric',weekday:'long'}).format(value)}
function fmtDateTime(value){return fmtDay(value)+' · '+fmtTime(value)}
function validMgmSource(value,district){
  try{
    const u=new URL(value);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&['mgm.gov.tr','www.mgm.gov.tr'].includes(u.hostname)&&u.pathname==='/tahmin/il-ve-ilceler.aspx'&&key(u.searchParams.get('il'))==='manisa'&&key(u.searchParams.get('ilce'))===key(district);
  }catch{return false}
}
// Optional manually verified MGM forecast, supplied by administration; no external forecast requests.
// Contract: {district,start,end,checkedAt,temperatureC,condition?,windKmh?,sourceUrl}
// start/end are local (TSİ), checkedAt actual ISO timestamp, sourceUrl matching official MGM district page.
// Never pass unverified, model-generated, or current observations into this field.
export function matchdayWeather(match,venue,now=Date.now(),manual=match?.weatherForecast){
  const time=localMatchTime(match?.date);
  if(!venue?.district)return {state:'unknown-district',text:'Maç sahasının ilçesi kesinleşince hava tahmini gösterilecek.'};
  const district=venue.district;
  const until=time===null?Infinity:time-now;
  if(until<0)return {state:'past',text:'Maç saati geçmiş; güncel koşullar için MGM sayfasına bakın.',district,url:venue.weatherUrl};
  // MGM publishes daily forecasts for five days; do not extrapolate beyond calendar coverage.
  const dayFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'});
  const dayDiff=time===null?Infinity:(Date.parse(dayFmt.format(time)+'T00:00:00Z')-Date.parse(dayFmt.format(now)+'T00:00:00Z'))/DAY;
  if(dayDiff>=WEATHER_HORIZON_DAYS)return {state:'too-far',text:'Maç tarihi henüz MGM’nin 5 günlük tahmin aralığında değil.',district,url:venue.weatherUrl};
  const stamp=manual?.checkedAt;
  const check=typeof stamp==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(stamp)?Date.parse(stamp):NaN;
  const start=localMatchTime(manual?.start),end=localMatchTime(manual?.end);
  const temp=manual?.temperatureC;
  const sourceOk=validMgmSource(manual?.sourceUrl,district);
  if(key(manual?.district)!==key(district)||start===null||end===null||end<=start||end-start>3*HOUR||time===null||time<start||time>end||
     !Number.isFinite(check)||check>now+60000||now-check>24*HOUR||typeof temp!=='number'||!Number.isFinite(temp)||temp<-60||temp>60||!sourceOk){
    return {state:'awaiting',text:'Maç saati için uygulamada doğrulanmış hava tahmini henüz yok. MGM tahminine bakabilirsiniz.',district,url:venue.weatherUrl};
  }
  const condition=typeof manual.condition==='string'?manual.condition.trim().slice(0,100):'';
  const wind=typeof manual.windKmh==='number'&&Number.isFinite(manual.windKmh)&&manual.windKmh>=0&&manual.windKmh<=250?manual.windKmh:null;
  return {state:'verified',district,url:venue.weatherUrl,temperatureC:temp,condition,windKmh:wind,start,end,checkedAt:check,
    timeRange:fmtDateTime(start)+' – '+(sameLocalDay(start,end)?fmtTime(end):fmtDateTime(end)),checkText:fmtDateTime(check),
    temperatureTime:fmtDateTime(end),text:'MGM ilçe tahmini — sıcaklık tahmini aralığın bitiş saatine aittir; saha ve mahalle koşulları farklı olabilir.'};
}
export function matchdayFixtureSource(match,official){
  if(match?.manual==='yes'||match?.status==='live')return {label:'Kulüp yönetimi · '+(match.status==='live'?'Canlı skor':'Planlanan maç'),detail:'Kulüp yönetiminin kaydı önceliklidir.'};
  if(match?.officialPlanned&&match?.source==='Manisa ASKF'){
    const updated=Date.parse(match.sourceUpdatedAt||official?.fixturesUpdatedAt||'');
    const date=Number.isFinite(updated)?' · Kaynak: '+fmtDateTime(updated):'';
    return {label:'Manisa ASKF · Planlanan resmî fikstür',detail:(official?.fixturesAvailable?'Haftalık bültende değişiklik olabilir.':'Son doğrulanan kayıt; güncel kaynak bağlantısı bekleniyor.')+date};
  }
  return {label:'Kulüp programı · Planlanan maç',detail:'Resmî bülten teyidi bekleniyor; saat ve saha değişebilir.'};
}
export function announcedLineup(value){
  if(typeof value!=='string')return '';
  const text=value.trim();
  if(!text||/^(?:-|–|—|henüz açıklanmadı\.?|açıklanmadı\.?|bekleniyor\.?|belli değil\.?|kadroyu bekliyoruz\.?|yok\.?|tbd)$/i.test(text))return '';
  return text.slice(0,5000);
}
function makeCountdown(E,value){
  if(value.days===null)return E('p','smart-day-count-message',value.label);
  return E('div','smart-day-clock',E('span','smart-day-clock-label',value.label),E('div','smart-day-clock-digits',
    ...[[value.days,'GÜN'],[value.hours,'SAAT'],[value.minutes,'DAKİKA']].map(([n,t])=>E('div','smart-day-clock-cell',E('strong','',String(n).padStart(2,'0')),E('small','',t)))));
}
// Standalone integration contract: renderSmartMatchday({E,button,link,matches,official,teamIdentity,openMatch,go,weatherForecast,now,autoTick}).
// Takes the existing app's component functions. Returns a single section node, safe to include on home and/or a dedicated route.
export function renderSmartMatchday({E,button,link,matches=[],official,teamIdentity,openMatch,go,weatherForecast,now=Date.now,autoTick=true}){
  const timeNow=now(),m=selectMatchdayMatch(matches,timeNow);
  const head=E('div','smart-day-heading',E('span','smart-day-kicker','KAYALIOĞLUSPOR'),E('h2','','Akıllı Maç Günü'));
  if(!m)return E('section','card smart-day',head,E('p','muted','Sıradaki karşılaşma için tarih henüz açıklanmadı.'),go?button('Maç merkezi',()=>go('matches'),'outline'):null,link('Resmî fikstür',ASKF_FIXTURE_URL));
  const kickoff=localMatchTime(m.date),venue=matchdayVenue(m.venue),source=matchdayFixtureSource(m,official);
  const forecast=matchdayWeather(m,venue,timeNow,weatherForecast??m.weatherForecast);
  const lineup=announcedLineup(m.lineup),subs=announcedLineup(m.substitutes);
  const count=E('div','smart-day-count',makeCountdown(E,matchdayCountdown(m,timeNow)));
  const weather=E('div','smart-day-weather',
    E('h3','','Hava durumu'+(forecast.district?' · '+forecast.district:'')),
    forecast.state==='verified'?E('div','smart-day-forecast',E('strong','',String(forecast.temperatureC)+' °C'),E('p','meta','Sıcaklık saati: '+forecast.temperatureTime),forecast.condition?E('p','',forecast.condition):null,
      forecast.windKmh===null?null:E('p','meta','Rüzgâr '+forecast.windKmh+' km/sa'),E('p','meta','Tahmin aralığı: '+forecast.timeRange),E('p','meta','Kontrol: '+forecast.checkText)):null,
    E('p','meta',forecast.text),forecast.url?link('MGM ilçe hava tahmini',forecast.url):null);
  const teams=E('div','smart-day-teams',
    E('div','smart-day-team',teamIdentity?teamIdentity(m.home):m.home,E('small','meta','Ev sahibi')),
    E('strong','smart-day-vs',m.status==='live'&&Number.isInteger(m.homeScore)&&Number.isInteger(m.awayScore)?m.homeScore+' : '+m.awayScore:'VS'),
    E('div','smart-day-team',teamIdentity?teamIdentity(m.away):m.away,E('small','meta','Deplasman')));
  const section=E('section','card smart-day',head,teams,E('p','meta smart-day-competition',m.competition||'Karşılaşma'),count,
    E('div','smart-day-details',E('div','smart-day-info',E('small','meta','BAŞLAMA'),E('strong','',kickoff===null?'Saat bekleniyor':fmtDateTime(kickoff)+' TSİ')),
      E('div','smart-day-info',E('small','meta','SAHA'),E('strong','',venue.name),venue.district?E('span','meta',venue.district+', Manisa'):null)),
    E('div','smart-day-source',E('strong','',source.label),E('p','meta',source.detail),link('Resmî fikstürü gör',ASKF_FIXTURE_URL)),
    E('div','smart-day-actions',openMatch?button('Maç detayları',()=>openMatch(m.id)):null,venue.mapsUrl?link('Yol tarifi',venue.mapsUrl):null),
    weather,
    E('div','smart-day-roster',E('h3','','Kadro'),lineup?E('details','smart-day-lineup',E('summary','','Açıklanan ilk 11'),E('p','smart-day-lines',lineup),subs?E('h4','','Yedekler'):null,subs?E('p','smart-day-lines',subs):null):E('p','meta','İlk 11 açıklandığında burada yer alacak.')),
    E('div','smart-day-tv',E('h3','','Kayalıoğluspor TV'),E('p','meta','Yayın duyurusu kesinleşmediyse canlı yayın garantisi yoktur. Kanalın yayın sayfasını açabilirsiniz.'),
      E('div','smart-day-actions',link('Canlı yayın sayfası',TV_CHANNEL+'/live'),link('YouTube kanalı',TV_CHANNEL))));
  if(autoTick&&typeof setInterval==='function'){
    // Attach only after current render; clear the timer after removal. Never fetch on the timer.
    const interval=setInterval(()=>{
      if(!section.isConnected){clearInterval(interval);return}
      if(typeof document!=='undefined'&&document.visibilityState==='hidden')return;
      count.replaceChildren(makeCountdown(E,matchdayCountdown(m,now())));
    },30000);
    // Avoid keeping Node test processes alive if component is rendered in them.
    interval?.unref?.();
  }
  return section;
}
