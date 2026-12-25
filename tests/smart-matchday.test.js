import test from 'node:test';
import assert from 'node:assert/strict';
import {localMatchTime,selectMatchdayMatch,matchdayCountdown,matchdayVenue,matchdayWeather,matchdayFixtureSource,announcedLineup,renderSmartMatchday,TV_CHANNEL} from '../public/smart-matchday.js';
const match={id:'fixture-2026-11',home:'Karabulutspor',away:'Kayalıoğluspor',date:'2027-01-10T13:00',venue:'KOVALIK',status:'scheduled',competition:'Manisa 1. Amatör Lig · 11. Hafta',officialPlanned:true,source:'Manisa ASKF',sourceUpdatedAt:'2026-12-19T15:30:55.000Z',lineup:'',substitutes:''};
const TODAY=Date.parse('2026-12-25T18:00:00Z');
const NEAR=Date.parse('2027-01-09T18:00:00Z');
const kickoff=Date.parse('2027-01-10T10:00:00Z');
const venue=matchdayVenue(match.venue);
const forecast={district:'Akhisar',start:'2027-01-10T12:00',end:'2027-01-10T15:00',checkedAt:'2027-01-09T15:00:00Z',sourceUrl:venue.weatherUrl,temperatureC:12,condition:'Çok bulutlu',windKmh:11};
test('kickoff is TSİ (local UTC+03), rejects invalid date/hour, and countdown does not invent live status',()=>{
 assert.equal(localMatchTime(match.date),kickoff);
 assert.equal(localMatchTime('2027-02-30T13:00'),null);assert.equal(localMatchTime('2027-01-10T24:00'),null);
 assert.equal(localMatchTime('2027-01-10T13:00Z'),null);
 assert.deepEqual(matchdayCountdown(match,kickoff-1440*60000-60*60000-2000),{label:'Başlama vuruşuna',days:1,hours:1,minutes:1});
 assert.match(matchdayCountdown(match,kickoff+10).label,/resmî maç durumu bekleniyor/);
 assert.match(matchdayCountdown({...match,status:'live'},kickoff+1000).label,/Maç canlı/);
});
test('select upcoming Kayalıoğluspor match, ignores another club/stale fixture, prioritizes real active fixture',()=>{
 const past={...match,id:'old',date:'2026-12-19T14:00',status:'finished'};
 const other={...match,id:'other',home:'Karabulutspor',away:'Karakurt Gençlikspor',date:'2027-01-01T13:00'};
 assert.equal(selectMatchdayMatch([other,past,match],TODAY).id,match.id);
 assert.equal(selectMatchdayMatch([past,other],TODAY),null);
 assert.equal(selectMatchdayMatch([match,{...match,id:'active',status:'live'}],kickoff+3600000).id,'active');
 assert.equal(selectMatchdayMatch([match],kickoff+1000).id,match.id);
 assert.equal(selectMatchdayMatch([match],kickoff+6*3600000),null);
});
test('verified Kovalık district and explicit map destination; unknown venue has no inferred district',()=>{
 assert.equal(venue.district,'Akhisar');assert.match(venue.name,/Kovalık/);
 assert.equal(new URL(venue.mapsUrl).hostname,'www.google.com');
 assert.match(new URL(venue.mapsUrl).searchParams.get('destination'),/Akhisar/);
 assert.equal(new URL(venue.mapsUrl).searchParams.has('origin'),false);
 assert.equal(new URL(venue.weatherUrl).searchParams.get('ilce'),'Akhisar');
 assert.equal(matchdayVenue('Bilinmeyen Saha').weatherUrl,null);
 assert.equal(matchdayVenue('Soma Atatürk').district,'Soma');
 assert.equal(matchdayVenue('Kayalıoğlu Sahası').name,'Kayalıoğlu Stadı');
});
test('MGM link-only fallback outside 5 local calendar days; numeric manual forecast verified and bounded',()=>{
 const far=matchdayWeather(match,venue,TODAY,forecast);
 assert.equal(far.state,'too-far');assert.equal(far.temperatureC,undefined);
 const near=matchdayWeather(match,venue,NEAR);assert.equal(near.state,'awaiting');assert.equal(near.url,venue.weatherUrl);
 const ok=matchdayWeather(match,venue,NEAR,forecast);assert.equal(ok.state,'verified');assert.equal(ok.temperatureC,12);assert.match(ok.timeRange,/12:00.*15:00/);assert.match(ok.temperatureTime,/15:00/);assert.match(ok.checkText,/18:00/);
 for(const bad of [
  {...forecast,district:'Soma'}, {...forecast,checkedAt:'2027-01-08T15:00:00Z'},
  {...forecast,checkedAt:'2027-01-10T10:00:00Z'}, {...forecast,checkedAt:'2027-01-09T18:00'},
  {...forecast,start:'2027-01-10T14:00'}, {...forecast,end:'2027-01-10T23:00'},
  {...forecast,temperatureC:'12'}, {...forecast,temperatureC:999},
  {...forecast,sourceUrl:'https://mgm.gov.tr.evil.test/tahmin/il-ve-ilceler.aspx?il=Manisa&ilce=Akhisar'},
  {...forecast,sourceUrl:'https://www.mgm.gov.tr/tahmin/il-ve-ilceler.aspx?il=Manisa&ilce=Soma'}
 ])assert.equal(matchdayWeather(match,venue,NEAR,bad).state,'awaiting');
});
test('source distinguishes planned official fixture from fresh manual status and stale source',()=>{
 assert.match(matchdayFixtureSource(match,{fixturesAvailable:true}).label,/Planlanan resmî fikstür/);
 assert.match(matchdayFixtureSource(match,{fixturesAvailable:false}).detail,/Son doğrulanan kayıt/);
 assert.match(matchdayFixtureSource({...match,manual:'yes'},{}).label,/Kulüp yönetimi/);
 assert.match(matchdayFixtureSource({...match,officialPlanned:false},{}).detail,/Resmî bülten teyidi/);
});
test('render standalone card on actual app factory contract: no fictional roster, date, weather, maps and channel',()=>{
 const E=(tag,cls,...children)=>({tag,cls,children:children.flat().filter(x=>x!==null&&x!==undefined),replaceChildren(...c){this.children=c}});
 const button=(text,click,cls='')=>({tag:'button',text,click,cls});
 const link=(label,url)=>({tag:'a',label,url});
 let opened=''; const opts={E,button,link,matches:[match],official:{fixturesAvailable:true},teamIdentity:n=>E('span','',n),openMatch:id=>{opened=id},autoTick:false,now:()=>TODAY};
 const a=renderSmartMatchday(opts);
 const serialize=JSON.stringify(a);
 assert.match(serialize,/Akıllı Maç Günü/);assert.match(serialize,/Karabulutspor/);assert.match(serialize,/Kayalıoğluspor/);assert.match(serialize,/13:00 TSİ/);
 assert.match(serialize,/İlk 11 açıklandığında/);assert.doesNotMatch(serialize,/Açıklanan ilk 11/);
 assert.match(serialize,/5 günlük tahmin aralığında değil/);assert.doesNotMatch(serialize,/°C/);
 assert.match(serialize,/Kovalık/);assert.match(serialize,/Yol tarifi/);assert.match(serialize,/MG[Mm] ilçe hava tahmini/);
 assert.match(serialize,/yayın garantisi yoktur/);assert.ok(serialize.includes(TV_CHANNEL+'/live'));
 const walk=n=>[n,...(Array.isArray(n?.children)?n.children.flatMap(walk):[])];
 walk(a).find(x=>x?.tag==='button'&&x.text==='Maç detayları').click();
 assert.equal(opened,match.id);
 const b=renderSmartMatchday({...opts,matches:[{...match,lineup:'1 Mustafa Çakıcı\n2 Servet Can Hasırcı',substitutes:'3 Oyuncu'}],weatherForecast:forecast,now:()=>NEAR});
 const details=JSON.stringify(b);assert.match(details,/Açıklanan ilk 11/);assert.match(details,/Mustafa Çakıcı/);assert.match(details,/12 °C/);
 assert.match(JSON.stringify(renderSmartMatchday({...opts,matches:[]})),/tarih henüz açıklanmadı/);
 for(const placeholder of ['', '—', 'Henüz açıklanmadı.', 'Bekleniyor.', 'belli değil'])assert.equal(announcedLineup(placeholder),'');
});
