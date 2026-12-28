// Broadcast-only match data: never writes official fixtures.
const clip=(x,max=100)=>String(x??'').trim().slice(0,max);
export const CAST_EVENTS = [
 ['goal','⚽ Gol','GOL'],['penaltyGoal','⚽ Penaltı golü','PENALTI GOLÜ'],['ownGoal','⚽ Kendi kalesine','KENDİ KALESİNE GOL'],
 ['disallowed','Gol iptal','GOL İPTAL'],['yellow','🟨 Sarı kart','SARI KART'],['secondYellow','🟨🟥 İkinci sarı','İKİNCİ SARI / KIRMIZI'],['red','🟥 Kırmızı kart','KIRMIZI KART'],
 ['penalty','Penaltı','PENALTI'],['penaltyMissed','Kaçan penaltı','PENALTI KAÇTI'],['penaltySaved','Kurtarılan penaltı','PENALTI KURTARILDI'],
 ['shotOn','İsabetli şut','İSABETLİ ŞUT'],['shotOff','İsabetsiz şut','İSABETSİZ ŞUT'],['blockedShot','Engellenen şut','ENGELLENEN ŞUT'],['post','Direk','DİREK'],['save','Kurtarış','KURTARIŞ'],
 ['corner','Korner','KORNER'],['offside','Ofsayt','OFSAYT'],['foul','Faul','FAUL'],['freeKick','Serbest vuruş','SERBEST VURUŞ'],['throwIn','Taç','TAÇ'],['goalKick','Aut','AUT'],
 ['injury','Sakatlık','SAKATLIK'],['treatment','Tedavi','TEDAVİ'],['review','Pozisyon inceleme','POZİSYON İNCELEME'],['restart','Oyun yeniden başladı','OYUN YENİDEN BAŞLADI']
];
export function safeKitColor(v,fallback='#4c2871'){return /^#[0-9a-f]{6}$/i.test(v||'')?v:fallback}
export function kitTextColor(hex){const h=safeKitColor(hex).slice(1);const v=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]>.179?'#141414':'#ffffff'}
const slug=v=>String(v||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'');
export function clubSide(name){return slug(name).includes('kayalioglu')}
export function teamShort(name){const s=slug(name);for(const [key,abbr] of [['kayalioglu','KAY'],['karabulut','KAR'],['karakurt','KRT'],['akhisar1922','AKH'],['kirkagac','KIR'],['turgutalp','TUR'],['golmarmara','GÖL']])if(s.includes(key))return abbr;return (String(name||'').trim().replace(/\s+/g,'').slice(0,3)||'—').toLocaleUpperCase('tr-TR')}
export function parseRoster(text){return [...new Set(String(text||'').split(/\r?\n|;/).map(x=>clip(x,80)).filter(Boolean))].slice(0,40)}
export function rosterIdentity(line){return slug(playerName(line))}
export function mergeRosterPool(...lists){
 const rows=new Map();
 for(const list of lists)for(const row of list){const k=rosterIdentity(row);if(k&&!rows.has(k))rows.set(k,row)}
 return [...rows.values()].slice(0,80);
}
export function splitFullEsame(rows){const all=mergeRosterPool(rows);return {field:all.slice(0,11),bench:all.slice(11)}}
export function playerName(line){return clip(line,80).replace(/^\d{1,3}\s*[.\-) ]\s*/,'')}
export function rosterForMatch(match,side,players=[]){
 const explicitLineup=match?.[side+'Lineup'],explicitSubs=match?.[side+'Substitutes'];
 const own=clubSide(match?.[side]);
 const field=parseRoster(explicitLineup??(own?match?.lineup:''));
 const bench=parseRoster(explicitSubs??(own?match?.substitutes:''));
 // Published club squad is a selectable pool, not a fabricated starting XI.
 const pool=own?players.filter(p=>!p.coach&&!/(?:teknik|antrenör|hoca)/i.test(String(p.position||''))).map(p=>clip([p.number,p.name].filter(Boolean).join(' '),80)).filter(Boolean):[];
 return {field,bench,pool:mergeRosterPool(field,bench,pool)};
}
export function substituteRoster(roster,outgoing,incoming){if(!outgoing||!incoming||outgoing===incoming||!roster.field.includes(outgoing)||!roster.bench.includes(incoming))return null;return {...roster,field:roster.field.map(p=>p===outgoing?incoming:p),bench:roster.bench.filter(p=>p!==incoming),pool:[...new Set([...roster.pool,outgoing,incoming])]}}
// Server time anchors a remote clock; local monotonic time remains separate.
export function remoteMatch(state,now=Date.now()){if(!state?.match)return null;const s=Math.max(0,Math.min(10800,Math.floor((Number(state.seconds)||0)+(state.running?Math.max(0,now-(Number(state.updatedAt)||now))/1000:0))));const time=state.phase==='half'?'DEVRE ARASI':state.phase==='end'?'MAÇ SONU':state.phase==='ready'?'MAÇ ÖNCESİ':String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');return {...state.match,minute:time,addedMinutes:Math.max(0,Math.min(30,Math.floor(Number(state.addedMinutes)||0))),status:state.phase==='end'?'finished':state.phase==='ready'?'scheduled':'live'}}
export function roomCode(value){const s=String(value||'').trim().replace(/[\u200B-\u200D\uFEFF]/g,'');const compact=s.replace(/[\s-]/g,'');if(/^[a-f0-9]{32}$/i.test(compact))return compact.toLowerCase();try{const u=new URL(s);const id=new URLSearchParams(u.hash.slice(1)).get('room');return /^[a-f0-9]{32}$/i.test(id||'')?id.toLowerCase():''}catch{return ''}}

// Data shared by composed camera and transparent OBS overlay. No fabricated names.
export function lineupGraphicColumns(match){
 const fallback=clubSide(match?.away)&&!clubSide(match?.home)?'away':'home';
 return ['home','away'].map(side=>({side,team:match?.[side]||'',players:parseRoster(match?.[side+'Lineup']??(side===fallback?match?.lineup:'')).slice(0,11),bench:parseRoster(match?.[side+'Substitutes']??(side===fallback?match?.substitutes:'')).slice(0,40)}));
}
export function lineupVisibleColumns(match){
 const cols=lineupGraphicColumns(match),filled=cols.filter(c=>c.players.length||c.bench.length);
 return filled.length?filled:cols;
}
export function lineupHeading(match){return lineupVisibleColumns(match).every(c=>c.players.length===11)?'İLK 11':'KADRO BİLGİSİ'}
export function lineupBenchPage(bench,elapsed=0){
 const size=16,total=Math.max(1,Math.ceil(bench.length/size)),page=Math.floor(Math.max(0,elapsed-1000)/6500)%total;
 return {players:bench.slice(page*size,(page+1)*size),page:page+1,total};
}

// One timeline drives both in-app composition and remote browser graphics.
// Start retracting at 30 seconds; reverse the exact entrance for up to one second.
export const LINEUP_HOLD_MS=30000,LINEUP_ANIMATION_MS=1000;
export function lineupEase(t){return 1-(1-Math.max(0,Math.min(1,t)))**3}
export function lineupMotion(startedAt,closeAt=0,now=Date.now()){
 const start=Number(startedAt)||now,elapsed=Math.max(0,now-start),exit=Math.max(start,Math.min(start+LINEUP_HOLD_MS,Number(closeAt)||start+LINEUP_HOLD_MS));
 const closeFrom=Math.min(LINEUP_ANIMATION_MS,exit-start);
 const closing=now>=exit,animationMs=closing?Math.max(0,closeFrom-(now-exit)):Math.min(LINEUP_ANIMATION_MS,elapsed);
 return {elapsed,animationMs,closing,done:closing&&animationMs<=0};
}
