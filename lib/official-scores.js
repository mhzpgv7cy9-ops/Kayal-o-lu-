// Manisa ASKF: 2026–27 · 1. Amatör · Akhisar group.
// Fixture/status and standings are federation records, NOT a live event feed.
export const OFFICIAL_STANDINGS='https://manisaaskf.com.tr/puan-durumlari?group=28&league=4&season=1';
export const OFFICIAL_FIXTURES='https://manisaaskf.com.tr/fikstur?group=28&league=4&season=1';
export const OFFICIAL_SOURCE='Manisa ASKF';
const teams=Object.freeze({
 akhisar1922:'Akhisar 1922 Spor', kayalioglu:'Kayalıoğluspor', karakurtgnc:'Karakurt Gençlikspor',
 karabulut:'Karabulutspor', kirkagacaltay:'Kırkağaç Altay', turgutalpgnc:'Turgutalp Gençlikspor',
 golmarmara:'Gölmarmaraspor'
});
const sizeLimit=300000;
function clean(value){
 return String(value||'').replace(/<[^>]*>/g,'').replace(/&#(?:x([0-9a-f]{1,6})|([0-9]{1,7}));/gi,(_,h,d)=>{
  const n=h?parseInt(h,16):parseInt(d,10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'';
 }).replace(/&(amp|lt|gt|quot|apos|nbsp|ndash|mdash);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—'}[k])).replace(/\s+/g,' ').trim();
}
function teamKey(value){return clean(value).toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'')}
function teamName(value){return teams[teamKey(value)]||''}
function selected(html,key){
 const re=new RegExp('<select\\b[^>]*\\bname=["\']'+key+'["\'][^>]*>([\\s\\S]*?)<\\/select>','i');
 const select=re.exec(html)?.[1];if(!select)throw Error('ASKF filter missing');
 const opt=[...select.matchAll(/<option\b([^>]*)>[\s\S]*?<\/option>/gi)].find(x=>/(?:^|\s)selected(?:\s|=|$)/i.test(x[1]));
 const val=opt?.[1].match(/\bvalue=["']([^"']+)["']/i)?.[1];if(!val)throw Error('ASKF selected filter missing');return val;
}
function validateGroup(html){if(selected(html,'season')!=='1'||selected(html,'league')!=='4'||selected(html,'group')!=='28')throw Error('Wrong ASKF competition');}
function table(html,cls){
 const tables=[...html.matchAll(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi)];
 const m=tables.find(x=>(x[1].match(/\bclass=["']([^"']+)["']/i)?.[1]||'').split(/\s+/).includes(cls));
 if(!m)throw Error('ASKF table missing');return m[2];
}
function rows(html){return [...html.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)]}
function cells(row,tag='td'){const re=new RegExp('<'+tag+'\\b([^>]*)>([\\s\\S]*?)<\\/'+tag+'>','gi');return [...row.matchAll(re)]}
function updatedAt(html){
 const iso=html.match(/Son güncelleme:\s*<time\b[^>]*\bdatetime=["']([^"']+)["']/i)?.[1];
 if(!iso||!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(iso)||!Number.isFinite(Date.parse(iso)))throw Error('Missing ASKF update timestamp');
 return new Date(iso).toISOString();
}
function numeric(s,low=0,high=999){const value=clean(s);if(!/^-?\d{1,3}$/.test(value))throw Error('Invalid ASKF number');const n=Number(value);if(n<low||n>high)throw Error('ASKF number range');return n}
function hasClass(attrs,cls){return (attrs.match(/\bclass=["']([^"']+)["']/i)?.[1]||'').split(/\s+/).includes(cls)}
export function parseOfficialStandings(html){
 validateGroup(html);
 const t=table(html,'standings-table'),header=cells(rows(t)[0][2],'th').map(c=>clean(c[2]));
 if(header.join('|')!=='#|Takım|O|G|B|M|A|Y|AV|P')throw Error('Unexpected ASKF columns');
 const standings=rows(t).slice(1).map(r=>{
  const c=cells(r[2]);if(c.length!==10)throw Error('Incomplete ASKF row');
  const [rank,played,won,drawn,lost,gf,ga,gd,points]=[numeric(c[0][2],1,30),...c.slice(2,9).map((x,i)=>numeric(x[2],i===6?-999:0)),numeric(c[9][2],-999)];
  const team=teamName(c[1][2]);if(!team||played!==won+drawn+lost||gf-ga!==gd)throw Error('Inconsistent ASKF standing');
  return {id:'askf-standings-'+teamKey(c[1][2]),rank,team,played,won,drawn,lost,gf,ga,points};
 });
 if(standings.length!==Object.keys(teams).length||new Set(standings.map(r=>r.team)).size!==standings.length||standings.some((r,i)=>r.rank!==i+1))throw Error('ASKF standings incomplete');
 return {standings,updatedAt:updatedAt(html)};
}
function dateValue(value){
 if(!/^202[67]-\d{2}-\d{2}$/.test(value||''))throw Error('Invalid ASKF match day');
 const ms=Date.parse(value+'T12:00:00Z');if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)throw Error('Invalid ASKF match day');return value;
}
export function parseOfficialFixtures(html,expectedWeek){
 validateGroup(html);
 const week=numeric(selected(html,'week'),1,14);if(expectedWeek!==undefined&&week!==expectedWeek)throw Error('Wrong ASKF fixture week');
 const t=table(html,'fixture-table'),header=cells(rows(t)[0][2],'th').map(c=>clean(c[2]));
 if(header.join('|')!=='Saat|Ev sahibi|Skor|Deplasman|Saha|Durum')throw Error('Unexpected ASKF fixture columns');
 let date='',recognized=0;const fixtures=[],groupFixtures=[];
 for(const r of rows(t).slice(1)){
  if(hasClass(r[1],'fixture-date-row')){date=dateValue(r[2].match(/<time\b[^>]*\bdatetime=["']([^"']+)["']/i)?.[1]);continue;}
  if(!hasClass(r[1],'fixture-match-row'))continue;
  const c=cells(r[2]);if(!date||c.length!==6)throw Error('Incomplete ASKF fixture');
  const home=teamName(c[1][2]),away=teamName(c[3][2]);if(!home||!away||home===away)throw Error('Unexpected ASKF team');
  const isClub=home==='Kayalıoğluspor'||away==='Kayalıoğluspor';
  const score=clean(c[2][2]),status=clean(c[5][2]),time=clean(c[0][2]),venue=clean(c[4][2]).replace(/^Saha:\s*/i,'');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))continue;
  let homeScore=null,awayScore=null,state;
  const m=score.match(/^(\d{1,2})(?:\s*\(H\))?\s*[-–]\s*(\d{1,2})(?:\s*\(H\))?$/i);
  if(status==='Oynandı'&&m){state='finished';homeScore=Number(m[1]);awayScore=Number(m[2]);}
  else if(status==='Planlandı'&&/^[—–-]$/.test(score))state='scheduled';
  else continue; // postponements/administrative decisions cannot be guessed.
  recognized++;
  const row={id:'askf-fixture-2026-'+week,competition:'Manisa 1. Amatör Lig · '+week+'. Hafta',date:date+'T'+time,home,away,venue,status:state,homeScore,awayScore,minute:'',lineup:'',substitutes:'',events:'',officialWeek:week,...(/\(H\)/i.test(score)?{officialScoreLabel:score,administrativeResult:true}:{})};
  groupFixtures.push({...row,id:'askf-group-2026-'+week+'-'+teamKey(home)+'-'+teamKey(away)});if(isClub)fixtures.push(row);
 }
 if(!recognized||fixtures.length>1)throw Error('Incomplete ASKF fixture page');
 // A bye week can validly contain no Kayalıoğluspor row.
 return {week,fixtures,groupFixtures,updatedAt:updatedAt(html)};
}
async function readPage(fetcher,url,signal){
 const r=await fetcher(url,{headers:{Accept:'text/html', 'User-Agent':'Mozilla/5.0 (compatible; KayalioglusporApp/1.0)'},redirect:'error',signal});
 if(!r.ok)throw Error('ASKF unavailable');
 const len=Number(r.headers?.get('content-length')||0);if(len>sizeLimit)throw Error('ASKF response too large');
 const text=await r.text();if(text.length>sizeLimit)throw Error('ASKF response too large');return text;
}
// Coalesce calls and hold a last-known-good result in memory. CDN should additionally cache the API.
export function createOfficialReader({fetcher=globalThis.fetch,now=Date.now,intervalMs=900000,timeoutMs=3800}={}){
 let current=null,active=null,next=0;
 return async function read(){
  if(active)return active;
  if(current&&now()<next)return current;
  active=(async()=>{
   const request=url=>readPage(fetcher,url,AbortSignal.timeout(timeoutMs));
   const checkedAt=new Date(now()).toISOString();
   const [standingResult,fixtureResult]=await Promise.allSettled([
    request(OFFICIAL_STANDINGS).then(parseOfficialStandings),
    request(OFFICIAL_FIXTURES).then(html=>parseOfficialFixtures(html))
   ]);
   const standingsAvailable=standingResult.status==='fulfilled',fixturesAvailable=fixtureResult.status==='fulfilled';
   let standings=standingsAvailable?standingResult.value.standings:current?.standings||[];
   let standingsUpdatedAt=standingsAvailable?standingResult.value.updatedAt:current?.standingsUpdatedAt||null;
   let fixtureRows=current?.fixtureRows||[],groupFixtureRows=current?.groupFixtureRows||[],fixturesUpdatedAt=current?.fixturesUpdatedAt||null,fixturePartial=false,selectedWeek=current?.selectedWeek||null;
   if(fixturesAvailable){
    const first=fixtureResult.value;selectedWeek=first.week;
    const candidates=[first.week+1,first.week+2].filter(n=>n<=14);
    const more=await Promise.allSettled(candidates.map(w=>request(OFFICIAL_FIXTURES+'&week='+w).then(html=>parseOfficialFixtures(html,w))));
    const verified=[first,...more.filter(x=>x.status==='fulfilled').map(x=>x.value)];
    fixturePartial=more.some(x=>x.status==='rejected');
    // Only replace confirmed weeks. Never erase records just because a page is temporarily unavailable.
    const replaced=new Set(verified.map(x=>x.week));
    fixtureRows=[...fixtureRows.filter(x=>!replaced.has(x.officialWeek)),...verified.flatMap(x=>x.fixtures)]
     .sort((a,b)=>a.date.localeCompare(b.date));
    groupFixtureRows=[...groupFixtureRows.filter(x=>!replaced.has(x.officialWeek)),...verified.flatMap(x=>x.groupFixtures)].sort((a,b)=>a.date.localeCompare(b.date));
    fixturesUpdatedAt=verified.map(x=>x.updatedAt).sort().at(-1);
   }
   current={source:OFFICIAL_SOURCE,standingsUrl:OFFICIAL_STANDINGS,fixturesUrl:OFFICIAL_FIXTURES,
    available:standingsAvailable||fixturesAvailable,standingsAvailable,fixturesAvailable,fixturePartial,
    standings,standingsUpdatedAt,fixtureRows,groupFixtureRows,fixturesUpdatedAt,selectedWeek,checkedAt};
   next=now()+(current.available?intervalMs:Math.min(intervalMs,120000));
   return current;
  })().finally(()=>{active=null});
  return active;
 };
}
export const getOfficialScores=createOfficialReader();
