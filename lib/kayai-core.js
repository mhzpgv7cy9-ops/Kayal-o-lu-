// kayAI is a read-only, public football research assistant. It never receives member records.
import {createHash} from 'node:crypto';
export const MODEL='google/gemini-2.5-flash-lite';
export const PROMO_END=Date.parse('2027-02-01T00:00:00Z');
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
 // Only a dedicated, separately capped key after confirmation of free-tier eligibility,
 // available credits and disabled auto-topup. Never fall back to the project's general credentials.
 const until=Date.parse(env.KAYAI_FREE_VERIFIED_UNTIL||'');
 return env.KAYAI_ENABLED==='1'&&env.KAYAI_FREE_BUDGET_VERIFIED==='1'&&typeof env.KAYAI_GATEWAY_KEY==='string'&&env.KAYAI_GATEWAY_KEY.length>15&&Number.isFinite(until)&&now<until&&until<=PROMO_END&&now<PROMO_END;
}
export function sourceUrl(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>1000||!DOMAINS.some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return null;u.hash='';return u.href}catch{return null}
}
export function verifiedOutput(result){
 const tools=(result?.steps||[]).flatMap(s=>s.toolResults||[]).filter(t=>t.toolName==='parallel_search');
 if(tools.length!==1)return null;const rows=tools[0].output?.results;if(!Array.isArray(rows))return null;
 const sources=[];for(const r of rows.slice(0,3)){const url=sourceUrl(r.url);if(url&&Array.isArray(r.excerpts)&&r.excerpts.some(s=>typeof s==='string'&&s.trim())&&!sources.some(s=>s.url===url))sources.push({url,title:String(r.title||new URL(url).hostname).slice(0,140),published:/^\d{4}-\d{2}-\d{2}$/.test(r.publish_date||'')?r.publish_date:null})}
 // Do not let the model invent clickable citations. Only actual tool-returned URLs are displayed.
 const answer=typeof result.text==='string'?result.text.replace(/https?:\/\/[^\s)\]]+/gi,'').replace(/<[^>]*>/g,'').trim().slice(0,1600):'';
 if(!sources.length||!answer||answer.length<10)return null;
 return {mode:'web',answer,sources};
}
export function dateKeys(now){const d=new Date(now);return {day:d.toISOString().slice(0,10),month:d.toISOString().slice(0,7)}}
// Reserve before a generation; atomic global / member / monthly cap. Fail closed if storage unavailable.
// Each failed call still consumes one reservation, and global monthly cap covers worst-case tool/model calls.
const RESERVE="local d=tonumber(redis.call('GET',KEYS[1]) or '0'); local m=tonumber(redis.call('GET',KEYS[2]) or '0'); local u=tonumber(redis.call('GET',KEYS[3]) or '0'); if d>=20 or m>=200 or u>=3 then return 0 end; redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],172800); redis.call('INCR',KEYS[2]); redis.call('EXPIRE',KEYS[2],3456000); redis.call('INCR',KEYS[3]); redis.call('EXPIRE',KEYS[3],172800); return 1";
export async function reserve(redis,owner,now=Date.now()){
 const {day,month}=dateKeys(now);return Number(await redis('EVAL',RESERVE,3,'ks:kayai:d:'+day,'ks:kayai:m:'+month,'ks:kayai:u:'+hash(owner)+':'+day))===1;
}
