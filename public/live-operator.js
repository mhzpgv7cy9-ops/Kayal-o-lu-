// Match operator rules. No external match data or network requests here.
export const EVENT_LABELS=Object.freeze({goal:'Gol',cancelGoal:'Gol iptal',yellow:'Sarı kart',red:'Kırmızı kart',sub:'Oyuncu değişikliği',penalty:'Penaltı',miss:'Kaçan penaltı'});
export function phaseOf(match){
 if(match.status==='scheduled')return 'scheduled';
 if(match.status==='finished')return 'finished';
 return /^(İY|IY|HT|DEVRE ARASI)$/i.test(String(match.minute||'').trim())?'half':'live';
}
export function permits(match,kind){
 const phase=phaseOf(match);
 if(['lineup','subs','note','correct'].includes(kind))return true;
 if(kind==='start')return phase==='scheduled';
 if(kind==='half')return phase==='live'&&!String(match.events||'').includes('İkinci yarı başladı');
 if(kind==='second')return phase==='half';
 if(kind==='end')return phase==='live'||phase==='half';
 if(kind==='minute'||Object.hasOwn(EVENT_LABELS,kind))return phase==='live'||(kind==='cancelGoal'&&phase==='finished');
 return false;
}
export function minuteValue(s){
 const raw=String(s??'').trim().replace(/[′']/g,'');
 if(!/^\d{1,3}(?:\+\d{1,2})?$/.test(raw))return null;
 const [base,extra]=raw.split('+').map(Number);
 if(base>150||extra>30||(extra!==undefined&&base!==45&&base!==90&&base!==105&&base!==120))return null;
 return extra===undefined?String(base):base+'+'+extra;
}
export function elapsedSeconds(clock,now=Date.now()){
 return Math.max(0,Math.floor((Number(clock?.base)||0)*60+(clock?.running?Math.max(0,now-clock.at)/1000:0)));
}
export function clockText(clock,now=Date.now()){
 const s=elapsedSeconds(clock,now);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
export function clockMinute(clock,now=Date.now()){return Math.floor(elapsedSeconds(clock,now)/60)}
export function recordedCards(match,team){
 const totals={yellow:0,red:0};
 for(const line of String(match.events||'').split('\n')){
  const parts=line.split(' • ').map(x=>x.trim());
  const idx=parts.findIndex(x=>x==='Sarı kart'||x==='Kırmızı kart');
  if(idx>=0&&parts[idx+1]===team)totals[parts[idx]==='Sarı kart'?'yellow':'red']++;
 }
 return totals;
}
