import test from 'node:test';
import assert from 'node:assert/strict';
import {parseOfficialStandings,parseOfficialFixtures,createOfficialReader,OFFICIAL_FIXTURES,OFFICIAL_STANDINGS} from '../lib/official-scores.js';
import {officialMatchRows,officialLeagueRows,officialFixtureLabel,officialStandingsLabel} from '../public/official-scores-ui.js';
const filters=(week=9,group=28)=>'<select name="season"><option value="1" selected>2026-2027</option></select><select name="league"><option value="4" selected>1. Amatör</option></select><select name="group"><option value="'+group+'" selected>AKHİSAR</option></select><select name="week"><option value="'+week+'" selected>'+week+'. Hafta</option></select>';
const stamp='<p class="competition-updated-at">Son güncelleme: <time datetime="2026-12-19T15:30:55+00:00">19.12.2026 18:30</time> <span>(TSİ)</span></p>';
const standingRows=[[1,'AKHİSAR 1922',7,6,1,0,17,7,10,19],[2,'KAYALIOĞLU',8,6,0,2,18,10,8,18],[3,'KARAKURT GNÇ.',8,5,1,2,19,10,9,16],[4,'KARABULUT',8,3,0,5,16,15,1,9],[5,'KIRKAĞAÇ ALTAY',8,2,1,5,11,23,-12,7],[6,'TURGUTALP GNÇ.',8,2,0,6,8,16,-8,6],[7,'GÖLMARMARA',7,1,1,5,10,18,-8,4]];
const th=cols=>'<tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr>',td=cols=>cols.map(c=>'<td>'+c+'</td>').join('');
const standings=(g=28)=>filters(9,g)+'<table class="competition-table standings-table"><thead>'+th(['#','Takım','O','G','B','M','A','Y','AV','P'])+'</thead><tbody>'+standingRows.map(row=>'<tr>'+td(row)+'</tr>').join('')+'</tbody></table>'+stamp;
const match=(home,score,away,status,venue='KOVALIK',time='13:00')=>'<tr class="fixture-match-row">'+td(['<time datetime="2027-01-10T13:00:00+00:00">'+time+'</time>',home,score,away,'<span class="fixture-venue-name"><span class="fixture-mobile-label">Saha: </span>'+venue+'</span>','<span>'+status+'</span>'])+'</tr>';
function fixtures(week=9,group=28){
 const rows=week===9?[match('KAYALIOĞLU','4 - 0','GÖLMARMARA','Oynandı','KAYALIOĞLU','14:00')]:week===10?[match('GÖLMARMARA','—','KARABULUT','Planlandı')]:[match('KARABULUT','—','KAYALIOĞLU','Planlandı')];
 return filters(week,group)+'<table role="table" class="competition-table fixture-table">'+th(['Saat','Ev sahibi','Skor','Deplasman','Saha','Durum'])+'<tbody><tr class="fixture-date-row"><th><time datetime="'+(week===9?'2026-12-19':week===10?'2026-12-26':'2027-01-10')+'">Tarih</time></th></tr>'+rows.join('')+'</tbody></table>'+stamp;
}
test('official ASKF standings strict correct group, timestamps, seven identities, numeric invariants',()=>{
 const p=parseOfficialStandings(standings());assert.equal(p.standings[1].team,'Kayalıoğluspor');assert.equal(p.standings[1].points,18);assert.equal(p.updatedAt,'2026-12-19T15:30:55.000Z');assert.throws(()=>parseOfficialStandings(standings(25)));assert.throws(()=>parseOfficialStandings(standings().replace('<td>-12</td>','<td>12</td>')));assert.throws(()=>parseOfficialStandings(standings().replace(stamp,'')));
});
test('fixtures distinguish final and planned; source local visible time is not the misleading UTC attribute; bye week valid',()=>{
 const a=parseOfficialFixtures(fixtures(9),9);assert.equal(a.fixtures[0].homeScore,4);assert.equal(a.fixtures[0].status,'finished');assert.equal(a.fixtures[0].date,'2026-12-19T14:00');assert.equal(parseOfficialFixtures(fixtures(10),10).fixtures.length,0);
 const b=parseOfficialFixtures(fixtures(11),11);assert.equal(b.fixtures[0].date,'2027-01-10T13:00');assert.equal(b.fixtures[0].venue,'KOVALIK');assert.equal(b.fixtures[0].status,'scheduled');assert.throws(()=>parseOfficialFixtures(fixtures(11),10));assert.throws(()=>parseOfficialFixtures(fixtures(9,25),9));
});
test('cached combined source fetches four pages once; failed upstream retains last successful records with stale flags',async()=>{
 let calls=0,fail=false,time=Date.parse('2026-12-25T17:00Z');
 const read=createOfficialReader({now:()=>time,intervalMs:100,fetcher:async(url)=>{calls++;if(fail)throw Error('offline');const text=url===OFFICIAL_STANDINGS?standings():url===OFFICIAL_FIXTURES?fixtures(9):url.endsWith('week=10')?fixtures(10):fixtures(11);return {ok:true,text:async()=>text}}});
 const [a,b]=await Promise.all([read(),read()]);assert.equal(calls,4);assert.equal(a,b);assert.equal(a.fixtureRows.length,2);assert.equal(a.standings.length,7);assert.equal(a.standingsAvailable,true);assert.equal(await read(),a);assert.equal(calls,4);
 fail=true;time+=101;const c=await read();assert.equal(c.available,false);assert.equal(c.standingsAvailable,false);assert.equal(c.fixturesAvailable,false);assert.equal(c.standings.length,7);assert.equal(c.fixtureRows.length,2);assert.equal(c.standingsUpdatedAt,a.standingsUpdatedAt);assert.match(officialStandingsLabel(c),/Son başarılı kayıt/);
});
test('public result overrides only exact unsupervised scheduled fixture; no manual or live overwrite, no duplicate',()=>{
 const f=parseOfficialFixtures(fixtures()).fixtures[0],official={fixtureRows:[f],fixturesUpdatedAt:'2026-12-19T15:30:55.000Z'},m={...f,status:'scheduled',homeScore:null,awayScore:null,id:'saved'};assert.equal(officialMatchRows([m],official)[0].status,'finished');assert.equal(officialMatchRows([{...m,manual:'yes'}],official)[0].status,'scheduled');assert.equal(officialMatchRows([{...m,status:'live'}],official)[0].status,'live');assert.equal(officialMatchRows([{...m,date:'2026-12-20T14:00'}],official)[0].status,'scheduled');
 const planned=parseOfficialFixtures(fixtures(11)).fixtures[0];assert.equal(officialMatchRows([{...planned,id:'saved',venue:''}],{fixtureRows:[planned]})[0].officialPlanned,true);
 assert.match(officialFixtureLabel(official,false),/Anlık skor: kulüp yönetimi/);
});
test('official table order preserved unless admin override; manual values win by canonical name',()=>{
 const parsed=parseOfficialStandings(standings()).standings;
 assert.equal(officialLeagueRows([],[],{standings:parsed})[1].rank,2);
 const rows=officialLeagueRows([{...parsed[1],team:'KAYALIOĞLU',points:20}],[],{standings:parsed});assert.equal(rows[0].points,20);assert.equal(rows.length,7);
});
test('verified unseen fixtures appear; changed-date existing pairing remains untouched',async()=>{
 const {officialMatchRows}=await import('../public/official-scores-ui.js');
 const f={id:'askf-fixture-2026-12',officialWeek:12,date:'2027-01-17T14:00',home:'Kayalıoğluspor',away:'Karakurt Gençlikspor',status:'scheduled',homeScore:null,awayScore:null};
 const official={fixtureRows:[f],fixturesUpdatedAt:'2026-12-25T15:00:00Z'};
 const added=officialMatchRows([],official);assert.equal(added.length,1);assert.equal(added[0].officialPlanned,true);assert.equal(added[0].source,'Manisa ASKF');
 const old={...f,id:'manual-match',date:'2027-01-18T13:00',manual:'yes'};const kept=officialMatchRows([old],official);assert.equal(kept.length,1);assert.deepEqual(kept[0],old);
});

test('all group fixtures remain separate from the club-only fixture list',()=>{
 const a=parseOfficialFixtures(fixtures(10),10);
 assert.equal(a.fixtures.length,0);
 assert.equal(a.groupFixtures.length,1);
 assert.equal(a.groupFixtures[0].home,'Gölmarmaraspor');
 assert.equal(a.groupFixtures[0].away,'Karabulutspor');
 assert.equal(a.groupFixtures[0].date,'2026-12-26T13:00');
});

test('ASKF official H notation is preserved and not silently dropped',()=>{const html=fixtures(10).replace('—','0(H) - 3').replace('Planlandı','Oynandı');const row=parseOfficialFixtures(html,10).groupFixtures[0];assert.equal(row.homeScore,0);assert.equal(row.awayScore,3);assert.equal(row.administrativeResult,true);assert.equal(row.officialScoreLabel,'0(H) - 3')});
