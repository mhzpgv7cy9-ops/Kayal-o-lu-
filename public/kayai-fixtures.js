// Group schedule questions must use the federation's actual Akhisar fixture,
// never generic web search or a historical Süper Lig response.
const norm=s=>String(s||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
const url='https://manisaaskf.com.tr/fikstur?group=28&league=4&season=1';
const club=s=>norm(s).includes('kayalioglu');
export function fixtureIntent(question){
 const n=norm(question);
 if(/(super\s*lig|premier\s*lig|trendyol|1\.\s*lig|sampiyonlar\s*ligi)/.test(n)&&!/amator/.test(n))return null;
 if(!/(mac|fikstur|karsilas|program)/.test(n)||!/(rakip|gruptaki|grubun|akhisar grubu|diger takim)/.test(n))return null;
 // A bare 'rakiplerimizin maçları', 'ne durumda', 'kaç kaç' or 'sonuçları'
 // refers to our group's current week, even without an explicit date.
 return {statusQuery:/(durum|skor|sonuc|kac kac|bitti|ne oldu|oynandi|canli)/.test(n),period:/gelecek hafta|onumuzdeki hafta|sonraki hafta/.test(n)?'next':/gecen hafta/.test(n)?'previous':/bugun/.test(n)?'today':/yarin/.test(n)?'tomorrow':'week',rivals:/rakip|diger takim/.test(n)};
}
export function groupFixtureAnswer(intent,official,now=Date.now()){
 const date=new Date(now+3*3600000),day=date.toISOString().slice(0,10),midnight=Date.parse(day+'T00:00:00Z'),weekday=(date.getUTCDay()+6)%7;
 const dayMs=86400000,offset=intent.period==='next'?7:intent.period==='previous'?-7:intent.period==='tomorrow'?1:0,isDay=['today','tomorrow'].includes(intent.period);
 const start=midnight+dayMs*(offset-(isDay?0:weekday)),end=start+dayMs*(isDay?1:7),iso=t=>new Date(t).toISOString().slice(0,10),fmt=t=>iso(t).split('-').reverse().join('.');
 const range=isDay?fmt(start):fmt(start)+'–'+fmt(end-dayMs);
 const sources=[{title:'Manisa ASKF · Akhisar grubu fikstürü',url}];
 const known=Array.isArray(official?.groupFixtureRows);
 const rows=(known?official.groupFixtureRows:[]).filter(r=>typeof r.date==='string'&&r.date.slice(0,10)>=iso(start)&&r.date.slice(0,10)<iso(end)&&(!intent.rivals||!club(r.home)&&!club(r.away))).sort((a,b)=>a.date.localeCompare(b.date));
 const prefix='Manisa 1. Amatör Lig, Akhisar grubu · '+range;
 if(!rows.length)return {mode:'official',answer:prefix+'\n'+(known&&official.fixturesAvailable&&!official.fixturePartial?'ASKF’nin erişilebilen programında bu tarihler için '+(intent.rivals?'rakiplerimizin ':'')+'maç kaydı görünmüyor.':'Güncel grup programı şu anda doğrulanamadı. Yeni program yayımlandığında resmî fikstürden kontrol edebilirsin.'),sources};
 const lines=rows.map(r=>{const [d,t]=r.date.split('T'),stamp=d.split('-').reverse().join('.')+(t?' '+t:'');return stamp+' · '+r.home+' – '+r.away+(r.status==='finished'?' ('+r.homeScore+'–'+r.awayScore+', oynandı)':intent.statusQuery?(Date.parse(r.date+'+03:00')<=now?' · Sonuç ASKF’ye henüz girilmedi':' · Planlandı'):'')+(r.venue?' · '+r.venue:'')});
 return {mode:'official',answer:prefix+'\n'+lines.join('\n')+(!official.fixturesAvailable||official.fixturePartial?'\nSon erişilebilen kayıtlar; program eksik olabilir.':'')+(intent.statusQuery?'\nASKF canlı skor değil; sonuçlar federasyon kaydına işlendiğinde güncellenir.':''),sources};
}
