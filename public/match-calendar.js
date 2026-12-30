import {canonicalTeamKey} from './team-crests.js?v=98';
import {localMatchTime} from './smart-matchday.js?v=98';
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(v);
const utf8=new TextEncoder();
export function calendarText(value){return String(value??'').slice(0,2000).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').replace(/;/g,'\\;').replace(/,/g,'\\,')}
export function foldCalendarLine(line){let result=[],part='',n=0;for(const char of line){const b=utf8.encode(char).length;if(n+b>75){result.push(part);part=' ';n=1}part+=char;n+=b}result.push(part);return result.join('\r\n')}
function utcDate(value){return new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}
export function calendarFixtures(rows,now=Date.now()){
 const seen=new Set(),fixtures=new Set();return (Array.isArray(rows)?rows:[]).filter(m=>{const home=canonicalTeamKey(m?.home),away=canonicalTeamKey(m?.away),key=[m?.date,home,away].join('|');if(!idOk(m?.id)||seen.has(m.id)||fixtures.has(key)||m.status!=='scheduled'||localMatchTime(m.date)===null||localMatchTime(m.date)<=now||!home||!away||home===away||(home!=='kayalioglu'&&away!=='kayalioglu'))return false;seen.add(m.id);fixtures.add(key);return true}).sort((a,b)=>a.date.localeCompare(b.date))
}
export function buildMatchCalendar(rows,{now=Date.now()}={}){
 const fixtures=calendarFixtures(rows,now);if(!fixtures.length)throw Error('Takvime eklenebilecek yaklaşan maç bulunamadı.');
 const origin=globalThis.location?.protocol==='https:'?globalThis.location.origin:'https://kayaliogluspor.vercel.app';
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kayaliogluspor//Match Calendar//TR','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Kayalıoğluspor maç takvimi'];
 for(const m of fixtures){
  lines.push('BEGIN:VEVENT','UID:'+m.id+'@kayaliogluspor.vercel.app','DTSTAMP:'+utcDate(now),'DTSTART:'+utcDate(localMatchTime(m.date)),'SUMMARY:'+calendarText(m.home+' – '+m.away),'STATUS:TENTATIVE','TRANSP:OPAQUE');
  if(m.venue)lines.push('LOCATION:'+calendarText(m.venue));
  const desc=[m.competition||'Kayalıoğluspor karşılaşması','Planlanan başlangıç saati Türkiye saatidir. Saat ve saha haftalık resmî bültenle değişebilir. Bu dosya otomatik güncellenmez; güncel maç merkezini kontrol edin.',origin+'/#matches/'+m.id];
  lines.push('DESCRIPTION:'+calendarText(desc.join('\n')),'URL:'+origin+'/#matches/'+m.id,'END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(foldCalendarLine).join('\r\n')+'\r\n'
}
export async function shareMatchCalendar(rows,{toast=()=>{},now=Date.now(),nav=globalThis.navigator,doc=globalThis.document,URLImpl=globalThis.URL,FileImpl=globalThis.File,BlobImpl=globalThis.Blob}={}){
 try{const fixtures=calendarFixtures(rows,now);const ics=buildMatchCalendar(fixtures,{now});const name=fixtures.length===1?'Kayaliogluspor-'+fixtures[0].date.slice(0,10)+'.ics':'Kayaliogluspor-Mac-Takvimi.ics';
  if(typeof FileImpl==='function'&&typeof nav?.share==='function'){const file=new FileImpl([ics],name,{type:'text/calendar;charset=utf-8'});if(typeof nav.canShare==='function'&&nav.canShare({files:[file]})){try{await nav.share({files:[file],title:'Kayalıoğluspor maç takvimi'});toast('Takvim dosyası hazır. Takvim uygulamasına aktarabilirsiniz.');return {status:'shared',name}}catch(e){if(e?.name==='AbortError')return {status:'cancelled',name}}}}
  const blob=new BlobImpl([ics],{type:'text/calendar;charset=utf-8'}),url=URLImpl.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download=name;doc.body.append(a);try{a.click()}finally{a.remove();setTimeout(()=>URLImpl.revokeObjectURL(url),30000)?.unref?.()}
  toast('Takvim dosyası hazır. Açıp Takvim’e ekleyin.');return {status:'downloaded',name}
 }catch(e){toast(e.message||'Takvim dosyası hazırlanamadı.');return {status:'error'}}
}
