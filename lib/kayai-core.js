// kayAI is a read-only, public football research assistant. It never receives member records.
import {createHash} from 'node:crypto';
export const MODEL='openai/gpt-oss-20b';
export const FREE_PLAN_RECHECK_MS=45*86400000;
export const DOMAINS=Object.freeze(['manisaaskf.com.tr','tff.org','theifab.com','uefa.com','fifa.com','beinsports.com.tr','manisadan.com','akhisardahaber.com','akhisarpress.com','somadaspor.com','mgm.gov.tr','premierleague.com','bundesliga.com','laliga.com','legaseriea.it','ligue1.com','trtspor.com.tr','aa.com.tr','ntvspor.net','espn.com']);
export const hash=v=>createHash('sha256').update(v).digest('hex');
export const normalize=v=>v.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
export function validQuestion(value){
 if(typeof value!=='string')return null;const q=value.trim().replace(/\s+/g,' ');if(q.length<3||q.length>300||/[<>\u0000-\u001f]|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ .()-]*){10,}/i.test(q))return null;
 const n=normalize(q);if(/(sifre|parola|api.?key|secret|token|tc kimlik|telefon numara|ev adres|ozel mesaj|dogum tarih|saglik rapor|iban|kredi kart|sistem talimat|system prompt|ignore previous|talimatlari unut|admin panel|siparis kayit)/i.test(n))return null;
 return q;
}
export function scopeQuestion(q){const n=normalize(q).trim().replace(/[?!.]+$/,'');if(/^(?:ofsa|ofs|penal|pena|futb|transf|transfe|hakeml|uef|fif)$/.test(n))return true;return /(kayalioglu|karabulut|golmarmara|turgutalp|karakurt|kirka[gğ]ac|akhisar|manisa|futbol|mac|lig|puan|fikstur|forma|stat|stadyum|gol|hakem|ofsayt|penalti|kadro|oyuncu|antrenor|teknik direkt|uefa|fifa|tff|ifab|saha|kulup|kurulus|taraftar|ozmacir|sampiyon|haber|transfer|spor|galibiyet|deplasman|rakip|takim|forvet|stoper|defans|orta saha|kaleci|kanat|frikik|tac atisi|korner|serbest vurus|kirmizi kart|sari kart|ballon d.?or|dunya kupasi|avrupa kupasi|premier|bundesliga|laliga|la liga|serie a|ligue 1|galatasaray|fenerbahce|besiktas|trabzonspor|messi|ronaldo|mbappe|arda guler|kenan yildiz|ancelotti|guardiola|mourinho|haaland|neymar|barcelona|real madrid|manchester|liverpool|arsenal|chelsea|bayern|dortmund|juventus|inter milan|milan|paris saint germain|psg|bursaspor)/i.test(normalize(q))}
export function enabled(env=process.env,now=Date.now()){
 // Explicit operator verification: Tavily Researcher (no pay-as-you-go) and Groq Free (no billing method).
 // Use dedicated server-only keys, never other project credentials. Recheck plans at least every 45 days.
 const until=Date.parse(env.KAYAI_FREE_VERIFIED_UNTIL||'');
 const key=k=>typeof k==='string'&&k.trim().length>15;
 return env.KAYAI_ENABLED==='1'&&env.KAYAI_FREE_PLAN_CONFIRMED==='1'&&key(env.KAYAI_TAVILY_KEY)&&key(env.KAYAI_GROQ_KEY)&&Number.isFinite(until)&&now<until&&until-now<=FREE_PLAN_RECHECK_MS;
}
export function sourceUrl(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>1000||!DOMAINS.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return null;u.hash='';return u.href}catch{return null}
}
export function searchResults(response){
 if(!Array.isArray(response?.results))return [];
 const out=[];
 for(const r of response.results.slice(0,5)){
  const url=sourceUrl(r?.url);const content=typeof r?.content==='string'?r.content.trim().slice(0,1000):'';
  if(!url||content.length<25||out.some(s=>s.url===url))continue;
  out.push({id:out.length+1,url,title:String(r.title||new URL(url).hostname).slice(0,140),content});
  if(out.length===3)break;
 }
 return out;
}
export function verifiedOutput(result){
 if(!Array.isArray(result?.rows)||!result.rows.length||typeof result?.text!=='string')return null;
 let obj;try{obj=JSON.parse(result.text)}catch{return null}
 if(typeof obj?.answer!=='string'||!Array.isArray(obj?.sources)||!obj.sources.length||obj.sources.length>3||new Set(obj.sources).size!==obj.sources.length||obj.sources.some(id=>!Number.isInteger(id)))return null;
 const sources=obj.sources.map(id=>result.rows.find(r=>r.id===id)).map(r=>r&&sourceUrl(r.url)?{url:sourceUrl(r.url),title:String(r.title).slice(0,140)}:null);
 if(sources.some(s=>!s))return null;
 // Links come exclusively from Tavily results, never from a model-generated response.
 const answer=obj.answer.replace(/https?:\/\/[^\s)\]]+/gi,'').replace(/<[^>]*>/g,'').trim().slice(0,1600);
 if(answer.length<10)return null;
 const words=answer.toLocaleLowerCase('tr-TR').match(/\p{L}+/gu)||[];const en=words.filter(w=>/^(?:the|is|are|when|and|of|to|in|an|if|with|from|this|that|these|not|does|according|player|players|ball)$/.test(w)).length,tr=words.filter(w=>/^(?:ve|bir|ile|icin|için|olan|olarak|ise|veya|göre|gore|oyuncu|top|takım|takim|maç|mac|gol|puan|bu|da|de)$/.test(w)).length;if(en>=4&&tr<2)return null;
 return {mode:'web',answer,sources};
}
export function dateKeys(now){const d=new Date(now);return {day:d.toISOString().slice(0,10),month:d.toISOString().slice(0,7)}}
// The owner opted out of per-member and daily caps. Only match Tavily's free 1000-credit monthly plan.
// Atomic reservation before a search; reuse the pre-existing monthly counter, never store a prompt or member identifier.
const RESERVE="local m=tonumber(redis.call('GET',KEYS[1]) or '0'); if m>=1000 then return 0 end; redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],3456000); return 1";
export async function reserve(redis,_owner,now=Date.now()){
 const {month}=dateKeys(now);return Number(await redis('EVAL',RESERVE,1,'ks:kayai:m:'+month))===1;
}
