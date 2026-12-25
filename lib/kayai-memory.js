import {randomUUID} from 'node:crypto';
import {hash,normalize,validQuestion,scopeQuestion,sourceUrl} from './kayai-core.js';
const PENDING='ks:kayai:learning:pending',APPROVED='ks:kayai:learning:approved';
const MAX_PENDING=200,MAX_APPROVED=400,MAX_AGE=30*86400000;
export const memoryKey=q=>hash(normalize(q).replace(/[^\p{L}\p{N}\s]/gu,'').trim().replace(/\s+/g,' '));
export class LearningError extends Error{constructor(status,message){super(message);this.status=status}}
const parse=raw=>{try{return JSON.parse(raw)}catch{return null}};
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$|^[a-f0-9]{64}$/.test(id);
function validate(body,now){
 const question=validQuestion(body.question);
 if(!question||!scopeQuestion(question))throw new LearningError(400,'Lütfen kulüp veya futbol hakkında kamuya açık, anlaşılır bir soru yazın.');
 const answer=typeof body.answer==='string'?body.answer.trim():'';
 if(answer.length<10||answer.length>1000||/[<>\u0000-\u0008]|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ .()-]*){10,}/i.test(answer)||/(sifre|parola|api.?key|token|tc kimlik|telefon numara|ev adres|saglik rapor|iban|kredi kart|sistem talimat|ignore previous)/i.test(normalize(answer)))throw new LearningError(400,'Sadece kamuya açık, kişisel bilgi içermeyen kısa bir Türkçe yanıt yazın. Kaynak bağlantısını ayrı kutuya girin.');
 const source=body.source?sourceUrl(body.source):null;
 if(body.source&&!source)throw new LearningError(400,'Kaynak için TFF, Manisa ASKF veya desteklenen doğrulanabilir haber sitelerinden HTTPS bağlantı kullanın.');
 return {question,answer,source:source||'',createdAt:now};
}
const CLEAN="local all=redis.call('HGETALL',KEYS[1]); for i=1,#all,2 do local ok,r=pcall(cjson.decode,all[i+1]); if not ok or type(r)~='table' or tonumber(r.createdAt or 0)<tonumber(ARGV[1]) then redis.call('HDEL',KEYS[1],all[i]) end end;";
export async function listKnowledge(db){const all=await db('HVALS',APPROVED);return (Array.isArray(all)?all:[]).map(parse).filter(r=>r&&typeof r.question==='string'&&typeof r.answer==='string'&&r.id&&r.approvedAt).slice(0,MAX_APPROVED).map(({id,question,answer,source,approvedAt})=>({id,question,answer,source,approvedAt}));}
export async function listPending(db,now){await db('EVAL',CLEAN+"return 1",1,PENDING,now-MAX_AGE);const all=await db('HVALS',PENDING);return (Array.isArray(all)?all:[]).map(parse).filter(r=>r&&validId(r.id)&&r.createdAt>=now-MAX_AGE).sort((a,b)=>b.createdAt-a.createdAt)}
export async function suggestMemory(db,body,now){const row={id:randomUUID(),...validate(body,now)};const result=await db('EVAL',CLEAN+"if redis.call('HLEN',KEYS[1])>=tonumber(ARGV[2]) then return 0 end; redis.call('HSET',KEYS[1],ARGV[3],ARGV[4]); redis.call('EXPIRE',KEYS[1],2592000); return 1",1,PENDING,now-MAX_AGE,MAX_PENDING,row.id,JSON.stringify(row));if(Number(result)!==1)throw new LearningError(429,'Öneri kutusu dolu. Yönetim inceleyince tekrar deneyin.');return {ok:true}}
export async function approveMemory(db,body,now){const row=validate(body,now),id=memoryKey(row.question),published={...row,id,approvedAt:new Date(now).toISOString()};const pending=body.id||'';if(pending&&!validId(pending))throw new LearningError(400,'Geçersiz öneri.');const script="if ARGV[1]~='' then local p=redis.call('HGET',KEYS[1],ARGV[1]); if not p then return -1 end; local ok,v=pcall(cjson.decode,p); if not ok or tonumber(v.createdAt or 0)<tonumber(ARGV[5]) then redis.call('HDEL',KEYS[1],ARGV[1]);return -1 end end; if redis.call('HEXISTS',KEYS[2],ARGV[2])==0 and redis.call('HLEN',KEYS[2])>=tonumber(ARGV[4]) then return 0 end; redis.call('HSET',KEYS[2],ARGV[2],ARGV[3]); if ARGV[1]~='' then redis.call('HDEL',KEYS[1],ARGV[1]) end;return 1";const result=Number(await db('EVAL',script,2,PENDING,APPROVED,pending,id,JSON.stringify(published),MAX_APPROVED,now-MAX_AGE));if(result<0)throw new LearningError(404,'Öneri artık beklemiyor.');if(result!==1)throw new LearningError(429,'Bilgi hafızası dolu. Eski kayıtları temizleyin.');return {ok:true,id}}
export async function removeMemory(db,id,approved){if(!validId(id))throw new LearningError(400,'Geçersiz kayıt.');await db('HDEL',approved?APPROVED:PENDING,id);return {ok:true}}
