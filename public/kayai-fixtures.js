// Group schedule questions must use the federation's actual Akhisar fixture,
// never generic web search or a historical Süper Lig response.
const norm=s=>String(s||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
const url='https://manisaaskf.com.tr/fikstur?group=28&league=4&season=1';
const club=s=>norm(s).includes('kayalioglu');
export const NO_ANSWER='Şu anlık cevap veremiyorum.';
const namedTeams=[['akhisar 1922',/\b1922\b|akhisar\s*1922/],['kirkagac altay',/kirkagac|\baltay\b/],['karabulut',/karabulut/],['golmarmara',/golmarmara/],['turgutalp',/turgutalp/],['karakurt',/karakurt/],['kayalioglu',/kayalioglu/]];
export function matchTeams(q){const n=norm(q);return namedTeams.filter(([,re])=>re.test(n)).map(([id])=>id)}
const teamMatches=(name,id)=>norm(name).includes(id);

export function fixtureIntent(question){
 const n=norm(question);
 if(/(super\s*lig|premier\s*lig|trendyol|1\.\s*lig|sampiyonlar\s*ligi)/.test(n)&&!/amator/.test(n))return null;
 const teams=matchTeams(n),statusQuery=/(durum|skor|sonuc|kac kac|bitti|ne oldu|oynandi|canli|yenmis|yendi|yenildi|kazandi|galip|\d+\s*[-–:]\s*\d+)/.test(n);
 const group=/(rakip|gruptaki|grubun|akhisar grubu|diger takim)/.test(n);
 const match=/(mac|fikstur|karsilas|program)/.test(n);
 // Do not silently reinterpret an explicitly dated historical question as today's match.
 if(/\b20(?:[0-1]\d|2[0-5]|2[89]|[3-9]\d)\b|\b\d{1,2}\s*[./]\s*\d{1,2}\b|\b\d{1,2}\s+(ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)\b|\b\d{1,2}\.?\s*hafta\b/.test(n))return null;
 if(!((group&&match)||(teams.length&&(match||statusQuery)&&!/(forma|kadro|golcu|gol at|hakem|oyuncu|futbolcu|antrenor|teknik|transfer|puan|siralama)/.test(n))))return null;
 // A bare 'rakiplerimizin maçları', 'ne durumda', 'kaç kaç' or 'sonuçları'
 // refers to our group's current week, even without an explicit date.
 return {statusQuery,teams:group&&teams.every(t=>t==='kayalioglu')?[]:teams,period:/gelecek hafta|onumuzdeki hafta|sonraki hafta/.test(n)?'next':/gecen hafta/.test(n)?'previous':/bugun/.test(n)?'today':/yarin/.test(n)?'tomorrow':'week',rivals:/rakip|diger takim/.test(n)};
}
export function groupFixtureAnswer(intent,official,now=Date.now()){
 const date=new Date(now+3*3600000),day=date.toISOString().slice(0,10),midnight=Date.parse(day+'T00:00:00Z'),weekday=(date.getUTCDay()+6)%7;
 const dayMs=86400000,offset=intent.period==='next'?7:intent.period==='previous'?-7:intent.period==='tomorrow'?1:0,isDay=['today','tomorrow'].includes(intent.period);
 const start=midnight+dayMs*(offset-(isDay?0:weekday)),end=start+dayMs*(isDay?1:7),iso=t=>new Date(t).toISOString().slice(0,10),fmt=t=>iso(t).split('-').reverse().join('.');
 const range=isDay?fmt(start):fmt(start)+'–'+fmt(end-dayMs);
 const sources=[{title:'Manisa ASKF · Akhisar grubu fikstürü',url}];
 const known=Array.isArray(official?.groupFixtureRows);
 const rows=(known?official.groupFixtureRows:[]).filter(r=>typeof r.date==='string'&&r.date.slice(0,10)>=iso(start)&&r.date.slice(0,10)<iso(end)&&(!intent.rivals||!club(r.home)&&!club(r.away))&&(!intent.teams?.length||intent.teams.every(id=>teamMatches(r.home,id)||teamMatches(r.away,id)))).sort((a,b)=>a.date.localeCompare(b.date));
 if(intent.teams?.length){
  if(!official?.fixturesAvailable||!rows.length)return null;
  if(intent.statusQuery){
   const finished=rows.filter(r=>r.status==='finished'&&Number.isInteger(r.homeScore)&&Number.isInteger(r.awayScore));
   if(!finished.length)return null;
   return {mode:'official',answer:finished.map(r=>r.home+' '+r.homeScore+'–'+r.awayScore+' '+r.away+' ('+r.date.slice(0,10).split('-').reverse().join('.')+(r.administrativeResult?', ASKF hükmen sonuç kaydı':'')+').').join('\n'),sources:finished.map(r=>({title:'Manisa ASKF · '+(r.officialWeek||'')+'. hafta sonucu',url:url+(r.officialWeek?'&week='+r.officialWeek:'')}))};
  }
 }
 const prefix='Manisa 1. Amatör Lig, Akhisar grubu · '+range;
 if(!rows.length)return {mode:'official',answer:prefix+'\n'+(known&&official.fixturesAvailable&&!official.fixturePartial?'ASKF’nin erişilebilen programında bu tarihler için '+(intent.rivals?'rakiplerimizin ':'')+'maç kaydı görünmüyor.':'Güncel grup programı şu anda doğrulanamadı. Yeni program yayımlandığında resmî fikstürden kontrol edebilirsin.'),sources};
 const lines=rows.map(r=>{const [d,t]=r.date.split('T'),stamp=d.split('-').reverse().join('.')+(t?' '+t:'');return stamp+' · '+r.home+' – '+r.away+(r.status==='finished'?' ('+r.homeScore+'–'+r.awayScore+(r.administrativeResult?', ASKF hükmen sonuç kaydı)':', oynandı)'):intent.statusQuery?(Date.parse(r.date+'+03:00')<=now?' · Sonuç ASKF’ye henüz girilmedi':' · Planlandı'):'')+(r.venue?' · '+r.venue:'')});
 return {mode:'official',answer:prefix+'\n'+lines.join('\n')+(!official.fixturesAvailable||official.fixturePartial?'\nSon erişilebilen kayıtlar; program eksik olabilir.':'')+(intent.statusQuery?'\nASKF canlı skor değil; sonuçlar federasyon kaydına işlendiğinde güncellenir.':''),sources};
}
