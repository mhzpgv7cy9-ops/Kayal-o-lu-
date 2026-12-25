import test from 'node:test';
import assert from 'node:assert/strict';
import {rosterProfiles,verifiedRosterRows,upgradeLegacyRoster,verifiedPlayerCount,verifiedPlayerRows,playerKey,profileStats,profilePhoto,isCoach,rosterExcluded} from '../public/player-profiles.js';
const legacyNames=[
 'Mustafa Çakıcı','Ada Duran','Mehmet Pala','Osman Çakır','Emrecan Alkan','Haktan Morgül',
 'Burak Küçükyaşar','Halil Akman','Süleyman Kazak','Hamitcan Duman','Yunus Emre Güngör',
 'Ege Naymancı','Emre Aydoğan','Furkan Okka','Erol Bican','Fırat Aydan','İsmail Çiftçi',
 'Atilla Yakıt','İsmet Ata Dalgıç','Mert Ayber','Kaan Berk Kanburoğlu','Deniz Kerem Kaçar'
];
const legacy=legacyNames.map((name,i)=>({name,id:'legacy-'+(i+1),number:'',position:name==='Deniz Kerem Kaçar'?'Teknik direktör':'Kaleci',bio:i===21?'UEFA C lisansı':'Gol: 0',image:'',stats:''}));

test('legacy 22-row roster upgraded to 25 verified senior players plus coach, without invented registrations',()=>{
 const rows=rosterProfiles(legacy),players=rows.filter(r=>!r.coach);
 assert.equal(players.length,25);assert.equal(verifiedPlayerCount,25);
 assert.equal(rows.filter(r=>r.coach).length,1);
 for(const x of rosterExcluded)assert.ok(!rows.some(r=>r.name===x.name));
 assert.ok(players.some(r=>r.name==='Rasim Akaslan'));
 assert.ok(players.some(r=>r.name==='Ahmet Altan Ağgez'));
 assert.equal(rows.find(r=>r.name==='Deniz Kerem Kaçar').bio,'');
 assert.equal(rows.find(r=>r.name==='Mehmet Pala').bio,'');
 assert.equal(rows.find(r=>r.name==='Ahmet Altan Ağgez').position,'Mevki teyit bekliyor');
 assert.equal(rosterProfiles([]).filter(r=>!r.coach).length,25);
});
test('bulk upgrade returns valid raw player row shape, preserves admin edits and identities',()=>{
 const edited=legacy.map(r=>r.name==='Fırat Aydan'?{...r,bio:'Kulüp altyapısından',number:'07',position:'Orta saha',image:'https://example.org/player.jpg',stats:'Kulüp kaydı: 8 maç'}:r);
 edited.push({id:'later-1',name:'Yönetimin Yeni Oyuncusu',number:'',position:'Kaleci',bio:'',image:'',stats:''});
 const rows=upgradeLegacyRoster(edited),r=rows.find(r=>r.name==='Fırat Aydan');
 assert.equal(r.id,edited[15].id);assert.equal(r.number,'07');assert.equal(r.stats,'Kulüp kaydı: 8 maç');
 assert.equal(r.bio,'Kulüp altyapısından');assert.equal(r.image,'https://example.org/player.jpg');
 assert.deepEqual(Object.keys(r).sort(),['id','name','number','position','bio','image','stats'].sort());
 assert.ok(rows.some(r=>r.name==='Yönetimin Yeni Oyuncusu'));
 assert.ok(rows.every(r=>r.position&&/^[a-zA-Z0-9-]{1,80}$/.test(r.id)));
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 assert.deepEqual(rows,verifiedRosterRows(rows));
});
test('future curated admin roster is not automatically expanded or overwritten; new registration with old departed name is respected',()=>{
 const curated=verifiedRosterRows(legacy).filter(r=>r.name!=='Fırat Aydan');
 curated.push({id:'resigned-2027',name:'Kaan Berk Kanburoğlu',number:'17',position:'Forvet',bio:'Yeni lisans kaydı',image:'',stats:'2 maç'});
 const profiles=rosterProfiles(curated);
 assert.ok(!profiles.some(r=>r.name==='Fırat Aydan'));
 assert.equal(profiles.find(r=>r.name==='Kaan Berk Kanburoğlu').id,'resigned-2027');
});
test('three specifically stale existing server IDs hidden even after partial legacy roster edit',()=>{
 const rows=[
 {id:'03f56516-a854-4636-8c61-d3f3dd92ca4a',name:'Ada Duran',position:'Kaleci'},
 {id:'a9c277d1-f7a1-4ffa-82cf-6f383df80c41',name:'İsmet Ata Dalgıç',position:'Forvet'},
 {id:'02b4395c-0d70-4a6c-90fb-5c98aa0adcef',name:'Kaan Berk Kanburoğlu',position:'Forvet'},
 {id:'other-player',name:'Yeni Aday',position:'Kaleci'}
 ];
 assert.deepEqual(rosterProfiles(rows).map(r=>r.name),['Yeni Aday']);
});
test('stats are minimum confirmed appearances and goals, no fabricated unknown zeroes or subs',()=>{
 const a=profileStats('Fırat Aydan');assert.equal(a.goals,2);assert.equal(a.matches,2);
 assert.equal(a.assists,null);assert.equal(a.yellowCards,null);assert.equal(a.redCards,null);assert.equal(a.minutes,null);
 assert.equal(profileStats('Mustafa Çakıcı').goals,null);assert.equal(profileStats('Mustafa Çakıcı').matches,1);
 assert.equal(profileStats('Servet Can Hasırcı').matches,null); // verified bench only
 assert.equal(profileStats('Mehmet Koray Uslu').goals,2);
 assert.equal(playerKey('Koray Uslu'),playerKey('Mehmet Koray Uslu'));
 assert.equal(verifiedPlayerRows.reduce((n,p)=>n+(profileStats(p.name).goals||0),0),14);
 assert.equal(a.sources.length,2);
 assert.ok(a.sources.some(r=>r.url.startsWith('https://somadaspor.com/')));
});
test('only verified real portrait fallback by player identity; admin safe HTTPS photo takes precedence',()=>{
 assert.equal(profilePhoto({name:'Fırat Aydan'}).src,'/media/player-firat-aydan.webp');
 assert.equal(profilePhoto({name:'Deniz Kerem Kaçar'}).src,'/media/coach-deniz-kerem-kacar.webp');
 assert.equal(profilePhoto({name:'Ege Naymancı'}).src,'/media/player-ege-naymanci.webp');assert.equal(profilePhoto({name:'Furkan Okka'}),null);
 assert.equal(profilePhoto({name:'Fırat Aydan',image:'javascript:alert(1)'}).src,'/media/player-firat-aydan.webp');
 assert.equal(profilePhoto({name:'Fırat Aydan',image:'https://example.org/custom.webp'}).src,'https://example.org/custom.webp');
 assert.ok(isCoach({name:'Deniz Kerem Kaçar',position:'Teknik sorumlu'}));assert.ok(!isCoach({name:'Fırat Aydan',position:'Forvet'}));
});
test('past initial shirt numbers are not carried into the verified roster; an explicitly changed admin number remains',()=>{
 assert.ok(verifiedPlayerRows.every(p=>p.number===''));
 const x=legacy.map(r=>r.name==='Fırat Aydan'?{...r,number:'25'}:r.name==='Emrecan Alkan'?{...r,number:'3'}:r);
 const rows=rosterProfiles(x);
 assert.equal(rows.find(r=>r.name==='Fırat Aydan').number,'');
 assert.equal(rows.find(r=>r.name==='Emrecan Alkan').number,'3');
});
test('new completed admin match adds explicit verified goals, starts and cards; ignores opponent, old, live and unused subs',()=>{
 const m={id:'fixture-one',date:'2027-01-10T13:00',manual:'yes',status:'finished',home:'Karabulutspor',away:'Kayalıoğluspor',lineup:'7 Fırat Aydan\n10 Ege Naymancı',substitutes:'2 Mert Ayber',events:'35 • Gol • Kayalıoğluspor • 7 Fırat Aydan\n42 • Sarı kart • Kayalıoğluspor • Fırat Aydan\n43 • Sarı kart • Karabulutspor • Fırat Aydan'};
 const a=profileStats('Fırat Aydan',[m]);assert.equal(a.goals,3);assert.equal(a.matches,3);assert.equal(a.yellowCards,1);assert.equal(a.redCards,null);
 assert.equal(profileStats('Ege Naymancı',[m]).matches,1);assert.equal(profileStats('Mert Ayber',[m]).matches,null);
 assert.equal(profileStats('Fırat Aydan',[{...m,date:'2026-12-13T12:00'}]).goals,2);
 assert.equal(profileStats('Fırat Aydan',[{...m,status:'live'}]).goals,2);
 assert.equal(profileStats('Fırat Aydan',[{...m,manual:'no'}]).goals,2);
 assert.equal(profileStats('Fırat Aydan',[m,{...m,id:'duplicate'}]).goals,2);
 const cancel={...m,events:m.events+'\n44 • Gol iptal edildi • Kayalıoğluspor'};
 assert.equal(profileStats('Fırat Aydan',[cancel]).goals,2);
 assert.equal(profileStats('Fırat Aydan',[cancel]).matches,3);
 assert.equal(profileStats('Fırat Aydan',[cancel]).yellowCards,1);
});

test('team sheet photos are assigned only to the correctly named player, admin photo wins; precisely 21 players have real images',()=>{const profiles=rosterProfiles([]).filter(p=>!p.coach);assert.equal(profiles.filter(p=>p.photo).length,21);assert.deepEqual(profiles.filter(p=>!p.photo).map(p=>p.name).sort(),['Ahmet Altan Ağgez','Atilla Yakıt','Furkan Okka','İsmail Çiftçi'].sort());assert.equal(profilePhoto({name:'Mustafa Çakıcı'}).src,'/media/player-mustafa-cakici.webp');assert.equal(profilePhoto({name:'Muhammed Tanışman'}).src,'/media/player-muhammed-tanisman.webp');assert.equal(profilePhoto({name:'Mustafa Çakıcı',image:'https://example.org/portrait.jpg'}).src,'https://example.org/portrait.jpg')});

test('Mehmet Pala public profile original photo and source; scanned photos identified as archival',()=>{const p=profilePhoto({name:'Mehmet Pala'});assert.equal(p.src,'/media/player-mehmet-pala.webp');assert.equal(p.source,'https://manisadan.com/oyuncu/mehmet-pala');assert.equal(profilePhoto({name:'Mustafa Çakıcı'}).scan,true);assert.equal(profilePhoto({name:'Fırat Aydan'}).scan,undefined);});
