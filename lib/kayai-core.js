// kayAI is a read-only, public football research assistant. It never receives member records.
import {createHash} from 'node:crypto';
export const MODEL='openai/gpt-oss-20b';
export const FREE_PLAN_RECHECK_MS=45*86400000;
export const DOMAINS=Object.freeze(['manisaaskf.com.tr','tff.org','theifab.com','uefa.com','fifa.com','beinsports.com.tr','manisadan.com','akhisardahaber.com','akhisarpress.com','somadaspor.com','mgm.gov.tr']);
export const hash=v=>createHash('sha256').update(v).digest('hex');
export const normalize=v=>v.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
export function validQuestion(value){
 if(typeof value!=='string')return null;const q=value.trim().replace(/\s+/g,' ');if(q.length<3||q.length>300||/[<>\u0000-\u001f]|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ .()-]*){10,}/i.test(q))return null;
 const n=normalize(q);if(/(sifre|parola|api.?key|secret|token|tc kimlik|telefon numara|ev adres|ozel mesaj|dogum tarih|saglik rapor|iban|kredi kart|sistem talimat|system prompt|ignore previous|talimatlari unut|admin panel|siparis kayit)/i.test(n))return null;
 return q;
}
export function scopeQuestion(q){return /(kayalioglu|karabulut|golmarmara|turgutalp|karakurt|kirka[gğ]ac|akhisar|manisa|futbol|mac|lig|puan|fikstur|forma|stat|stadyum|gol|hakem|ofsayt|penalti|kadro|oyuncu|antrenor|teknik direkt|uefa|fifa|tff|ifab|saha|kulup|kurulus|taraftar|ozmacir|sampiyon|haber|transfer|spor|galibiyet|deplasman|rakip)/i.test(normalize(q))}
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
 return {mode:'web',answer,sources};
}
export function dateKeys(now){const d=new Date(now);return {day:d.toISOString().slice(0,10),month:d.toISOString().slice(0,7)}}
// Reserve before a generation; atomic global / member / monthly cap. Fail closed if storage unavailable.
// Each failed call still consumes one reservation, and global monthly cap covers worst-case tool/model calls.
const RESERVE="local d=tonumber(redis.call('GET',KEYS[1]) or '0'); local m=tonumber(redis.call('GET',KEYS[2]) or '0'); local u=tonumber(redis.call('GET',KEYS[3]) or '0'); if d>=20 or m>=200 or u>=3 then return 0 end; redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],172800); redis.call('INCR',KEYS[2]); redis.call('EXPIRE',KEYS[2],3456000); redis.call('INCR',KEYS[3]); redis.call('EXPIRE',KEYS[3],172800); return 1";
export async function reserve(redis,owner,now=Date.now()){
 const {day,month}=dateKeys(now);return Number(await redis('EVAL',RESERVE,3,'ks:kayai:d:'+day,'ks:kayai:m:'+month,'ks:kayai:u:'+hash(owner)+':'+day))===1;
}
