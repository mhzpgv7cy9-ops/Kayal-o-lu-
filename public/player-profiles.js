// Read-only profile baseline for the 2026/27 senior squad. Source snapshot checked
// 25 December 2026 (club roster + TFF active registration; not the match call-up).
// Do not infer shirt #, minutes, assists or cards from absent data.
const key=value=>String(value??'').normalize('NFC').trim().toLocaleLowerCase('tr').replace(/\s+/g,' ');
const aliasKeys=new Map([
 [key('Koray Uslu'),key('Mehmet Koray Uslu')],
 [key('Nurettin Efe Dengiz'),key('Nurittin Efe Dengiz')]
]);
export function playerKey(name){const k=key(name);return aliasKeys.get(k)||k}
export const playerProfileSource=Object.freeze({
 checked:'2026-12-25',season:'2026/27',
 club:'https://manisadan.com/takimlar/kayaliogluspor',
 registration:'https://www.tff.org/Default.aspx?kulupId=950&pageId=28',
 discipline:'https://manisaaskf.com.tr/cezali-oyuncular',
 label:'Teyitli A takım kayıtları • 25 Aralık 2026',
 note:'Liste maç kadrosu değildir. Kulüp içi kadro dışı kararları ve güncel lisans durumunu kulüp yönetimi kesinleştirir.'
});
const unknown='Mevki teyit bekliyor';
const seed=[
 ['Ahmet Altan Ağgez','',''],['Atilla Yakıt','17','Forvet'],['Batuhan Berke Aksu','',''],
 ['Burak Küçükyaşar','','Defans'],['Ege Naymancı','','Defans'],['Emre Aydoğan','','Orta saha'],
 ['Emrecan Alkan','16','Defans'],['Erol Bican','20','Orta saha'],['Fırat Aydan','25','Forvet'],
 ['Furkan Okka','6','Orta saha'],['Haktan Morgül','22','Defans'],['Halil Akman','','Defans'],
 ['Hamitcan Duman','8','Defans'],['İsmail Çiftçi','','Forvet'],['Mehmet Koray Uslu','',''],
 ['Mehmet Pala','31','Kaleci'],['Mert Ayber','2','Forvet'],['Muhammed Tanışman','',''],
 ['Mustafa Çakıcı','','Kaleci'],['Nurittin Efe Dengiz','',''],['Osman Çakır','9','Defans'],
 ['Rasim Akaslan','',''],['Servet Can Hasırcı','',''],['Süleyman Kazak','4','Defans'],['Yunus Emre Güngör','5','Defans']
];
const coachName='Deniz Kerem Kaçar';
const coachKey=key(coachName);
// Match-day shirt numbers vary; prior seed numbers are not stable squad numbers.
const legacyNumber=new Map(seed.map(([name,number])=>[playerKey(name),number]));
const basePlayers=seed.map(([name,_oldNumber,position],i)=>Object.freeze({id:'verified-2026-'+String(i+1).padStart(2,'0'),name,number:'',position:position||unknown,bio:'',image:'',stats:''}));
const baseCoach=Object.freeze({id:'verified-2026-coach',name:coachName,number:'',position:'Teknik direktör',bio:'',image:'',stats:''});
const seedRows=Object.freeze([...basePlayers,baseCoach]);
const byName=new Map(seedRows.map(r=>[playerKey(r.name),r]));
export const verifiedPlayerCount=basePlayers.length;
export const verifiedPlayerRows=Object.freeze(basePlayers);
const legacyGoals=[
 ['Mustafa Çakıcı',0],['Ada Duran',0],['Mehmet Pala',0],['Osman Çakır',2],['Emrecan Alkan',2],
 ['Haktan Morgül',1],['Burak Küçükyaşar',0],['Halil Akman',0],['Süleyman Kazak',0],
 ['Hamitcan Duman',0],['Yunus Emre Güngör',0],['Ege Naymancı',0],['Emre Aydoğan',3],
 ['Furkan Okka',2],['Erol Bican',1],['Fırat Aydan',2],['İsmail Çiftçi',1],['Atilla Yakıt',0],
 ['İsmet Ata Dalgıç',0],['Mert Ayber',0],['Kaan Berk Kanburoğlu',0]
];
const legacyBio=new Map(legacyGoals.map(([name,n])=>[playerKey(name),'Gol: '+n]));
const legacyNames=new Set([...legacyBio.keys(),coachKey]);
// Exact previously seeded records. A new admin-created record with the same name
// may represent a newly verified signing and must not be hidden automatically.
const staleIds=new Set([
 '03f56516-a854-4636-8c61-d3f3dd92ca4a','a9c277d1-f7a1-4ffa-82cf-6f383df80c41','02b4395c-0d70-4a6c-90fb-5c98aa0adcef',
 'squad-2026-2','squad-2026-19','squad-2026-21'
]);
const staleNames=new Set(['Ada Duran','İsmet Ata Dalgıç','Kaan Berk Kanburoğlu'].map(playerKey));
export const rosterExcluded=Object.freeze([
 {name:'Ada Duran',reason:'Faal lisans kaydı teyit edilemedi.'},
 {name:'İsmet Ata Dalgıç',reason:'20 Kasım tarihli Salihli Seyrantepe transfer kaydı.'},
 {name:'Kaan Berk Kanburoğlu',reason:'20 Kasım tarihli Salihli Seyrantepe transfer kaydı.'}
]);
function legacyRoster(rows){
 const names=new Set(rows.map(r=>playerKey(r?.name)));
 return [...legacyNames].every(k=>names.has(k));
}
function oldStale(r,legacy){
 return staleNames.has(playerKey(r?.name))&&(legacy||staleIds.has(r?.id));
}
function cleanRow(r,legacy=false){
 const k=playerKey(r.name),fallback=byName.get(k);
 const unverifiedLegacyBio=legacyBio.has(k)&&String(r.bio??'').trim()===legacyBio.get(k);
 const oldCoachLicence=(legacy||r.id==='c365bbb3-97e4-41ba-a203-3b5b10d9780d')&&k===coachKey&&String(r.bio??'').trim()==='UEFA C lisansı';
 const number=String(r.number??'').trim();
 const oldSeedNumber=legacy&&legacyNumber.has(k)&&number===legacyNumber.get(k);
 return {
  id:r.id,name:r.name,number:oldSeedNumber?'':number,
  position:String(r.position||fallback?.position||unknown),bio:unverifiedLegacyBio||oldCoachLicence?'':String(r.bio??''),
  image:String(r.image??''),stats:String(r.stats??'')
 };
}
function dedupe(rows){
 const seen=new Set();return rows.filter(r=>{
  if(!r||typeof r.name!=='string'||!r.name.trim()||typeof r.id!=='string'||!r.id) return false;
  const k=playerKey(r.name);if(seen.has(k))return false;seen.add(k);return true;
 });
}
// Explicit admin bulk refresh. Preserves real existing record IDs, biography,
// custom stats/photo and additional admin-added players; inserts missing verified rows.
// It never writes to Redis or changes real data until the app's normal save.
export function verifiedRosterRows(adminRows=[]){
 const rows=dedupe(Array.isArray(adminRows)?adminRows:[]),legacy=legacyRoster(rows);
 const kept=rows.filter(r=>!oldStale(r,legacy)).map(r=>cleanRow(r,legacy));
 const names=new Set(kept.map(r=>playerKey(r.name))),ids=new Set(kept.map(r=>r.id));
 for(const p of seedRows){
  if(names.has(playerKey(p.name)))continue;
  let id=p.id;for(let i=1;ids.has(id);i++)id=p.id+'-'+i;
  kept.push({...p,id});names.add(playerKey(p.name));ids.add(id);
 }
 return kept;
}
const soma='https://somadaspor.com/turgutalp-genclikspor-kayaliogluspora-1-0-maglup-oldu-158204.html';
export const upgradeLegacyRoster=verifiedRosterRows;
const records=[
 {date:'2026-11-15',opponent:'Karabulutspor',source:'Akhisar’da Haber',url:'https://www.akhisardahaber.com/spor/derbide-kayalioglu-karabulutu-farkli-yendi-lige-renk-geldi/520',goals:['İsmail Çiftçi','Mehmet Koray Uslu','Emre Aydoğan']},
 {date:'2026-11-21',opponent:'Karakurt Gençlikspor',source:'Kulübün maç kaydı',url:'',goals:['Emre Aydoğan','Osman Çakır']},
 {date:'2026-12-06',opponent:'Kırkağaç Altay',source:'Kulübün maç kaydı',url:'',goals:['Fırat Aydan','Emrecan Alkan','Haktan Morgül','Mehmet Koray Uslu']},
 {date:'2026-12-13',opponent:'Turgutalp Gençlikspor',source:'Soma’da Spor',url:soma,goals:['Fırat Aydan'],starters:['Mustafa Çakıcı','Emrecan Alkan','Yunus Emre Güngör','Fırat Aydan','Hamitcan Duman','Osman Çakır','Haktan Morgül','Halil Akman','Emre Aydoğan','Erol Bican','Rasim Akaslan']},
 {date:'2026-12-19',opponent:'Gölmarmaraspor',source:'Akhisar’da Haber',url:'https://www.akhisardahaber.com/spor/kayaliogluspor-golmarmaraspora-fark-yapti/760',goals:['Furkan Okka','Emrecan Alkan','Osman Çakır','Erol Bican']}
];
// Goals and appearances are lower bounds from only the known match records.
// Scoring implies participation; an unused substitute does not. A player in the
// starting XI is not counted twice if also a scorer. Any count without a known
// positive observation remains null, not a guessed zero.
const clubTeam=value=>['kayalıoğlu','kayalıoğluspor','kayalıoğlusporkulübü','kayalıoğlusk'].includes(key(value).replace(/[^\p{L}]/gu,''));
function namedPlayer(value){return playerKey(String(value??'').trim().replace(/^\d{1,2}\s*[.\-–:)]?\s+/,'').trim())}
function eventInfo(line){
 const fields=String(line).split(' • ').map(s=>s.trim());
 const idx=fields.findIndex(x=>['Gol','Gol iptal edildi','Sarı kart','Kırmızı kart','Skor düzeltildi'].includes(x));
 return idx>=0?{type:fields[idx],team:fields[idx+1]||'',player:namedPlayer(fields[idx+2])}:null;
}
// Extend the reviewed 25 Dec snapshot only with subsequent completed, manual,
// club-admin records. Ignore old matches to avoid counting an archival event twice.
// An ambiguous cancellation/score correction means goal attribution for that
// fixture cannot safely be inferred from the timeline; don't count those goals.
function newerRecords(matches,name){
 const k=playerKey(name),deduped=new Map();
 for(const m of Array.isArray(matches)?matches:[]){
  const date=String(m?.date??'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<=playerProfileSource.checked||m.status!=='finished'||m.manual!=='yes')continue;
  const home=clubTeam(m.home),away=clubTeam(m.away);
  if(home===away)continue;
  const opponent=String(home?m.away:m.home);
  if(!opponent.trim())continue;
  const sig=date+'|'+key(opponent);
  if(deduped.has(sig)){const existing=deduped.get(sig);if(existing&&existing.id!==m.id)deduped.set(sig,null);continue}
  deduped.set(sig,m);
 }
 const found=[];
 for(const m of deduped.values()){
  if(!m)continue;
  const all=String(m.events??'').split('\n').map(eventInfo).filter(Boolean);
  const ambiguous=all.some(e=>e.type==='Skor düzeltildi'||(e.type==='Gol iptal edildi'&&clubTeam(e.team)));
  const mine=all.filter(e=>clubTeam(e.team)&&e.player===k);
  const scored=ambiguous?0:mine.filter(e=>e.type==='Gol').length;
  const yellows=mine.filter(e=>e.type==='Sarı kart').length,reds=mine.filter(e=>e.type==='Kırmızı kart').length;
  const started=String(m.lineup??'').split('\n').some(line=>namedPlayer(line)===k);
  if(!started&&!scored&&!yellows&&!reds)continue;
  found.push({date:String(m.date).slice(0,10),opponent:String(clubTeam(m.home)?m.away:m.home),source:'Kulüp yönetimi maç kaydı',url:'',goals:scored||null,started,yellowCards:yellows||null,redCards:reds||null,appearance:started||!!scored,goalAttributionPending:ambiguous});
 }
 return found;
}
export function profileStats(name,matchesData=[]){
 const k=playerKey(name);let goals=0,matches=0,yellowCards=0,redCards=0;const sources=[];
 for(const r of records){
  const scored=r.goals.filter(n=>playerKey(n)===k).length;
  const started=r.starters?.some(n=>playerKey(n)===k)||false;
  if(!scored&&!started)continue;
  goals+=scored;matches++;
  sources.push({date:r.date,opponent:r.opponent,source:r.source,url:r.url,goals:scored||null,started});
 }
 for(const r of newerRecords(matchesData,name)){
  goals+=r.goals||0;matches+=r.appearance?1:0;yellowCards+=r.yellowCards||0;redCards+=r.redCards||0;sources.push(r);
 }
 return {goals:goals||null,matches:matches||null,assists:null,yellowCards:yellowCards||null,redCards:redCards||null,minutes:null,sources};
}
const photos=new Map([
 [playerKey('Fırat Aydan'),{src:'/media/player-firat-aydan.webp',caption:'Fırat Aydan • kulübün verdiği ve kimliği teyitli gerçek fotoğraf'}],
 [coachKey,{src:'/media/coach-deniz-kerem-kacar.webp',caption:'Deniz Kerem Kaçar • kulübün verdiği orijinal röportaj karesi'}],
 [playerKey('Mehmet Pala'),{src:'/media/player-mehmet-pala.webp',caption:'Mehmet Pala • Manisa Amatör oyuncu profili',source:'https://manisadan.com/oyuncu/mehmet-pala'}]
]);
// Only original cropped photo pixels from the 13 Dec 2026 TFF team sheet supplied by the club. The document, dates of birth, and licence numbers are not included.
const teamSheetPortraits=[["Mustafa Çakıcı", "mustafa-cakici"], ["Emrecan Alkan", "emrecan-alkan"], ["Yunus Emre Güngör", "yunus-emre-gungor"], ["Hamitcan Duman", "hamitcan-duman"], ["Osman Çakır", "osman-cakir"], ["Haktan Morgül", "haktan-morgul"], ["Halil Akman", "halil-akman"], ["Emre Aydoğan", "emre-aydogan"], ["Erol Bican", "erol-bican"], ["Rasim Akaslan", "rasim-akaslan"], ["Servet Can Hasırcı", "servet-can-hasirci"], ["Süleyman Kazak", "suleyman-kazak"], ["Mert Ayber", "mert-ayber"], ["Mehmet Koray Uslu", "mehmet-koray-uslu"], ["Nurittin Efe Dengiz", "nurittin-efe-dengiz"], ["Batuhan Berke Aksu", "batuhan-berke-aksu"], ["Ege Naymancı", "ege-naymanci"], ["Burak Küçükyaşar", "burak-kucuk-yasar"], ["Muhammed Tanışman", "muhammed-tanisman"]];
for(const [name,slug] of teamSheetPortraits)photos.set(playerKey(name),{src:'/media/player-'+slug+'.webp',caption:'13 Aralık 2026 • Kulübün ilettiği TFF müsabaka listesi fotoğrafı',scan:true});
export function isCoach(profile){return playerKey(profile?.name)===coachKey||/(?:teknik|antrenör|hoca)/i.test(String(profile?.position||''))}
export function profilePhoto(profile){
 const raw=typeof profile?.image==='string'?profile.image.trim():'';
 if(raw){try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password)return {src:raw,caption:'Kulüp yönetimi tarafından eklenen fotoğraf'}}catch{}}
 return photos.get(playerKey(profile?.name))??null;
}
// Public view. The pristine/legacy 22-entry database snapshot is upgraded
// read-only until admin explicitly saves it. Once the manager curates a roster,
// deletions are respected; missing names are not silently re-added.
export function rosterProfiles(adminRows=[],matchesData=[]){
 const rows=dedupe(Array.isArray(adminRows)?adminRows:[]),legacy=legacyRoster(rows);
 const display=!rows.length||legacy?verifiedRosterRows(rows):rows.filter(r=>!oldStale(r,false)).map(r=>cleanRow(r,false));
 return display.map(r=>({...r,coach:isCoach(r),verified:byName.has(playerKey(r.name)),photo:profilePhoto(r),confirmedStats:profileStats(r.name,matchesData)}));
}
