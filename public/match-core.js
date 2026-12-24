export function teamKey(value) {
  return String(value ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '').replace(/genclikspor|genclik|spor/g, '');
}
export function sameFixture(a,b) {
  return Boolean(a?.date && b?.date && a.date.slice(0,10)===b.date.slice(0,10) && teamKey(a.home) && teamKey(a.away) && teamKey(a.home)===teamKey(b.home) && teamKey(a.away)===teamKey(b.away));
}
export function mergeFixtures(saved, defaults, feed) {
  const merged = [...saved, ...defaults.filter(m => !saved.some(s => s.id===m.id || sameFixture(s,m)))];
  return merged.map(m => {
    if (m.manual==='yes' || m.status==='finished') return m;
    const f=feed.find(x=>sameFixture(x,m));
    if (!f || !['live','finished'].includes(f.status) || ![f.homeScore,f.awayScore].every(s=>Number.isInteger(s)&&s>=0&&s<=99)) return m;
    if (m.status==='live' && f.status==='live' && (m.homeScore??0)+(m.awayScore??0)>f.homeScore+f.awayScore) return m;
    return {...m,status:f.status,homeScore:f.homeScore,awayScore:f.awayScore,events:f.events||m.events,minute:f.minute||m.minute};
  });
}
export function featuredMatch(rows,today) {
  const newest=arr=>[...arr].sort((a,b)=>b.date.localeCompare(a.date))[0];
  const live=newest(rows.filter(m=>m.status==='live' && m.date.slice(0,10)===today));
  if(live)return {match:live,title:'Canlı maç'};
  const upcoming=rows.filter(m=>m.status==='scheduled'&&m.date.slice(0,10)>=today).sort((a,b)=>a.date.localeCompare(b.date))[0];
  const latest=newest(rows.filter(m=>m.status==='finished'&&m.date.slice(0,10)<=today));
  if(upcoming?.date.slice(0,10)===today)return {match:upcoming,title:'Bugünkü maç'};
  if(latest?.date.slice(0,10)===today)return {match:latest,title:'Maç sonucu'};
  return upcoming?{match:upcoming,title:'Yaklaşan maç'}:latest?{match:latest,title:'Son maç'}:{title:'Maç merkezi'};
}
export function activeWindow(rows, now=Date.now()) {
  return rows.some(m => {
    const start=Date.parse(m.date+'+03:00');
    return Number.isFinite(start) && m.status!=='finished' && now>=start-3600000 && now<=start+4*3600000;
  });
}
export function matchHash(id) { return '#matches'+(typeof id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(id)?'/'+id:''); }
export function eventRows(events) { return String(events||'').split('\n').map(x=>x.trim()).filter(Boolean).reverse(); }
export function automaticCandidates(rows,saved,now=Date.now()) {
  return rows.flatMap(m => {
    if (!m || !['live','finished'].includes(m.status) || ![m.homeScore,m.awayScore].every(n=>Number.isInteger(n)&&n>=0&&n<=99)) return [];
    const fixture=saved.find(f=>sameFixture(m,f));
    if (!fixture || fixture.manual==='yes' || fixture.status==='finished') return [];
    const start=Date.parse(fixture.date+'+03:00');
    if (!Number.isFinite(start) || now<start-15*60000 || now>start+6*3600000) return [];
    return [{...m,matchId:fixture.id}];
  });
}
