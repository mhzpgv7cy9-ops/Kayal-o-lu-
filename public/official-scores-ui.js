// Official records are a weekly federation publication, not minute-by-minute data.
export const ASKF_STANDINGS_URL='https://manisaaskf.com.tr/puan-durumlari?group=28&league=4&season=1';
export const ASKF_FIXTURES_URL='https://manisaaskf.com.tr/fikstur?group=28&league=4&season=1';
export const INITIAL_STANDINGS_UPDATED_AT='2026-12-19T15:30:55.000Z';
const safeArray=value=>Array.isArray(value)?value:[];
function key(value){
 return String(value||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'').replace(/(?:genclikvespor|genclikspor|genclik|gnc|spor|sk)$/,'');
}
function sameFixture(a,b){
 return !!(a?.date&&b?.date&&a.date.slice(0,10)===b.date.slice(0,10)&&key(a.home)&&key(a.away)&&key(a.home)===key(b.home)&&key(a.away)===key(b.away));
}
export function officialMatchRows(merged,official){
 // Exact date and home/away only. If a fixture is rescheduled, require operator confirmation instead of creating a duplicate.
 // Never modify manual, already finished, or in-progress records; official ASKF source cannot override the live operator.
 const records=safeArray(official?.fixtureRows);
 const result=safeArray(merged).map(m=>{
  const f=records.find(x=>sameFixture(x,m));
  if(!f||m.manual==='yes'||m.status==='live'||m.status==='finished')return m;
  if(f.status==='finished'&&[f.homeScore,f.awayScore].every(x=>Number.isInteger(x)&&x>=0&&x<=99))
   return {...m,status:'finished',homeScore:f.homeScore,awayScore:f.awayScore,source:'Manisa ASKF',sourceUpdatedAt:official.fixturesUpdatedAt};
  if(f.status==='scheduled'&&m.status==='scheduled'&&f.date===m.date)
   return {...m,officialPlanned:true,venue:m.venue||f.venue,source:'Manisa ASKF',sourceUpdatedAt:official.fixturesUpdatedAt};
  return m;
 });
 // Previously unseen opponent pair may be appended from the verified federation schedule.
 // A date change for an already-known ordered pairing is not silently duplicated or applied.
 for(const f of records){
  if(!f||!['scheduled','finished'].includes(f.status)||!/^askf-fixture-2026-\d{1,2}$/.test(f.id||'')||!/^202[67]-\d{2}-\d{2}T\d{2}:\d{2}$/.test(f.date||'')||!key(f.home)||!key(f.away)||key(f.home)===key(f.away))continue;
  if(f.status==='finished'&&![f.homeScore,f.awayScore].every(x=>Number.isInteger(x)&&x>=0&&x<=99))continue;
  if(result.some(m=>m.id===f.id||m.officialWeek===f.officialWeek&&Number.isInteger(f.officialWeek)||key(m.home)===key(f.home)&&key(m.away)===key(f.away)))continue;
  result.push({...f,officialPlanned:f.status==='scheduled',source:'Manisa ASKF',sourceUpdatedAt:official.fixturesUpdatedAt});
 }
 return result;
}
export function officialLeagueRows(saved,defaults,official){
 const local=safeArray(saved),federation=safeArray(official?.standings),base=federation.length?federation:safeArray(defaults);
 if(!local.length)return base;
 // Manual administration always wins for matching team names, and preserves unknown added clubs.
 const all=[...base.map(r=>local.find(s=>key(s.team)===key(r.team))||r),...local.filter(r=>!base.some(s=>key(s.team)===key(r.team)))];
 return all.sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf);
}
export function formatOfficialTime(value){
 const d=new Date(value);if(!value||!Number.isFinite(+d))return '';
 return new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d);
}
export function officialStandingsLabel(official,manualCount=0){
 const has=safeArray(official?.standings).length>0;
 const updated=formatOfficialTime(has?official.standingsUpdatedAt:INITIAL_STANDINGS_UPDATED_AT);
 const base='Manisa ASKF • Resmî tablo güncellemesi: '+(updated||'bilinmiyor');
 const checked=formatOfficialTime(official?.checkedAt);
 if(manualCount)return 'Kulüp yönetimi düzeltmeleri öncelikli. '+base+(checked?' • Kaynak kontrolü: '+checked:'');
 if(!official?.standingsAvailable)return base+' • '+(has?'Son başarılı kayıt (kaynak şu an alınamadı)':'Son doğrulanan tablo; bağlantı bekleniyor.');
 return base+(checked?' • Kaynak kontrolü: '+checked:'');
}
export function officialFixtureLabel(official,legacyLive){
 const checked=formatOfficialTime(official?.checkedAt),updated=formatOfficialTime(official?.fixturesUpdatedAt);
 const text=legacyLive?'Anlık skor: otomatik kaynak ve kulüp yönetimi.':'Anlık skor: kulüp yönetimi tarafından güncellenir.';
 const officialText=official?.fixturesAvailable
  ?'ASKF fikstür/sonuç kayıtları: '+(updated||'tarih belirtilmemiş')+(official.fixturePartial?' • Bazı haftalar alınamadı.':'')
  :safeArray(official?.fixtureRows).length?'ASKF son başarılı kayıt: '+(updated||'tarih belirtilmemiş')+' • Kaynak şu an alınamadı.':'ASKF bağlantısı bekleniyor; son bilinen kayıtlar gösteriliyor.';
 return text+' '+officialText+(checked?' • Kontrol: '+checked:'');
}
