// Sponsor measurements: only daily aggregate counters, short-lived *event* replay
// keys and coarse sponsor/event rate limits. No account, IP, user/device/tab ID,
// cookies, fingerprints, user agent or referrer are retained for POST measurements.
// A sponsor is validated against the current club content inside Redis atomically.
import {createHash} from 'node:crypto';
const KEY='kayaliogluspor:content:v1',prefix='ks:sponsor:';
const RETENTION=90,dayTTL=RETENTION*86400,dedupTTL=2*86400,minuteTTL=120;
const maxPerMinute=1000,maxPerDay=50000,maxGlobalMinute=3000,maxGlobalDay=30000;
const idPattern=/^[a-zA-Z0-9-]{1,80}$/;
const eventPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const events=['impression','click'];
const hash=s=>createHash('sha256').update(s).digest('hex');
const redisUrl=()=>process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL;
const redisToken=()=>process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
async function redis(...cmd){
 const r=await fetch(redisUrl(),{method:'POST',headers:{Authorization:'Bearer '+redisToken(),'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Storage unavailable');const j=await r.json();if(j.error)throw Error('Storage unavailable');return j.result
}
function sameOrigin(req){try{const u=new URL(req.headers.origin);return u.protocol==='https:'&&u.host===req.headers.host&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin')}catch{return false}}
const token=req=>(req.headers.cookie||'').match(/(?:^|;\s*)ks_session=([a-f0-9]{64})(?:;|$)/)?.[1];
export function istanbulDay(now=Date.now()){return new Date(now+3*3600000).toISOString().slice(0,10)}
export function periodDays(days,now=Date.now()){const today=Date.parse(istanbulDay(now)+'T00:00:00Z');return Array.from({length:days},(_,i)=>new Date(today-(days-1-i)*86400000).toISOString().slice(0,10))}
const trackStart=prefix+'measurement-start';
const dayKey=day=>prefix+'day:'+day;
const method='Uygulama içi ölçüm: kartın en az %50’si ön planda 1 saniye görünürse gösterim; oturum sekmesi/gün başına en fazla bir gösterim. Sponsor bağlantısına dokunma veya tıklama, dış siteye geçiş olarak sayılır. Kesin ziyaretçi veya satış ölçümü değildir.';
export const scripts=Object.freeze({
 record:String.raw`
local raw=redis.call('GET',KEYS[1])
if not raw then return -1 end
local ok,data=pcall(cjson.decode,raw)
if not ok or type(data)~='table' or type(data.sponsors)~='table' then return -1 end
local found=nil
for _,sponsor in ipairs(data.sponsors) do
 if type(sponsor)=='table' and sponsor.id==ARGV[1] then
  if found then return -1 end
  found=sponsor
 end
end
if not found then return -1 end
if ARGV[2]=='click' and (type(found.website)~='string' or not string.match(found.website,'^https://[^%s]+$')) then return -1 end
-- The nonce identifies an individual event, never a browser, person or account.
if redis.call('EXISTS',KEYS[2])==1 then return 2 end
local field=ARGV[1]..':'..ARGV[2]
local dayCount=tonumber(redis.call('HGET',KEYS[4],field) or '0')
if dayCount>=tonumber(ARGV[5]) then return 0 end
local minuteCount=tonumber(redis.call('GET',KEYS[3]) or '0')
if minuteCount>=tonumber(ARGV[4]) then return 0 end
if tonumber(redis.call('GET',KEYS[6]) or '0')>=tonumber(ARGV[9]) or tonumber(redis.call('GET',KEYS[7]) or '0')>=tonumber(ARGV[10]) then return 0 end
redis.call('SET',KEYS[2],'1','EX',tonumber(ARGV[6]))
local n=redis.call('INCR',KEYS[3])
if n==1 then redis.call('EXPIRE',KEYS[3],tonumber(ARGV[7])) end
local globalMinute=redis.call('INCR',KEYS[6]); if globalMinute==1 then redis.call('EXPIRE',KEYS[6],tonumber(ARGV[7])) end
local globalDay=redis.call('INCR',KEYS[7]); if globalDay==1 then redis.call('EXPIRE',KEYS[7],tonumber(ARGV[6])) end
redis.call('HINCRBY',KEYS[4],field,1)
redis.call('EXPIRE',KEYS[4],tonumber(ARGV[8]))
redis.call('SET',KEYS[5],ARGV[3],'NX')
redis.call('EXPIRE',KEYS[5],tonumber(ARGV[8]))
return 1`,
 stats:String.raw`
if not redis.call('GET',KEYS[1]) then return '' end
local raw=redis.call('GET',KEYS[2])
local rows={}
local byId={}
if raw then
 local ok,data=pcall(cjson.decode,raw)
 if ok and type(data)=='table' and type(data.sponsors)=='table' then
  for _,s in ipairs(data.sponsors) do
   if type(s)=='table' and type(s.id)=='string' and #s.id<=80 and string.match(s.id,'^[A-Za-z0-9%-]+$') and type(s.name)=='string' and not byId[s.id] and #rows<500 then
    local row={id=s.id,name=s.name,impressions=0,clicks=0}
    rows[#rows+1]=row
    byId[s.id]=row
   end
  end
 end
end
for i=4,#KEYS do
 local fields=redis.call('HGETALL',KEYS[i])
 for j=1,#fields,2 do
  local id,event=string.match(fields[j],'^([A-Za-z0-9%-]+):([a-z]+)$')
  local row=byId[id]
  local count=tonumber(fields[j+1])
  if row and (event=='impression' or event=='click') then
   if not count or count<0 or count~=math.floor(count) then return redis.error_reply('Invalid sponsor aggregate') end
   if event=='impression' then row.impressions=row.impressions+count
   elseif event=='click' then row.clicks=row.clicks+count end
  end
 end
end
return cjson.encode({rows=rows,trackingStartedAt=redis.call('GET',KEYS[3]) or cjson.null})`
});
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(s,v)=>res.status(s).json(v);
 try{
  if(req.method==='POST'){
   if(!sameOrigin(req))return send(403,{error:'Geçersiz kaynak.'});
   if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']||'')))return send(400,{error:'Geçersiz içerik.'});
   const b=req.body;
   if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==3||!['sponsorId','event','eventId'].every(k=>Object.hasOwn(b,k))||JSON.stringify(b).length>400||typeof b.sponsorId!=='string'||!idPattern.test(b.sponsorId)||!events.includes(b.event)||typeof b.eventId!=='string'||!eventPattern.test(b.eventId))return send(400,{error:'Geçersiz ölçüm.'});
   if(!redisUrl()||!redisToken())return send(503,{error:'Ölçüm henüz kullanılamıyor.'});
   const now=Date.now(),date=istanbulDay(now),dedup=prefix+'event:'+hash(b.sponsorId+':'+b.event+':'+b.eventId.toLowerCase());
   const minute=prefix+'rate:'+b.sponsorId+':'+b.event+':'+Math.floor(now/60000);
   const result=Number(await redis('EVAL',scripts.record,7,KEY,dedup,minute,dayKey(date),trackStart,prefix+'global-minute:'+Math.floor(now/60000),prefix+'global-day:'+date,b.sponsorId,b.event,new Date(now).toISOString(),String(maxPerMinute),String(maxPerDay),String(dedupTTL),String(minuteTTL),String(dayTTL),String(maxGlobalMinute),String(maxGlobalDay)));
   if(result===-1)return send(404,{error:'Sponsor bulunamadı.'});
   if(result===0)return send(429,{error:'Ölçüm hız sınırına ulaşıldı.'});
   if(result===1||result===2)return send(200,{ok:true,duplicate:result===2});
   throw Error('Unexpected counter result');
  }
  if(req.method!=='GET')return send(405,{error:'Geçersiz işlem.'});
  const t=token(req);if(!t)return send(401,{error:'Yönetici oturumu gerekli.'});
  if(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'&&req.headers['sec-fetch-site']!=='none')return send(403,{error:'Geçersiz kaynak.'});
  const input=req.query?.days??'30';
  if(typeof input!=='string'||!['7','30','90'].includes(input))return send(400,{error:'Dönem 7, 30 veya 90 gün olmalı.'});
  if(!redisUrl()||!redisToken())return send(503,{error:'Ölçüm henüz kullanılamıyor.'});
  const days=Number(input),dates=periodDays(days),keys=['kayaliogluspor:session:'+hash(t),KEY,trackStart,...dates.map(dayKey)];
  const raw=await redis('EVAL',scripts.stats,keys.length,...keys);
  if(raw==='')return send(401,{error:'Yönetici oturumu sona erdi.'});
  const data=JSON.parse(raw),source=Array.isArray(data.rows)?data.rows:data.rows&&typeof data.rows==='object'&&!Object.keys(data.rows).length?[]:null;
  if(!source||source.some(r=>typeof r.id!=='string'||!idPattern.test(r.id)||typeof r.name!=='string'||!Number.isSafeInteger(r.impressions)||r.impressions<0||!Number.isSafeInteger(r.clicks)||r.clicks<0))throw Error('Invalid sponsor stats');
  const rows=source.map(r=>({id:r.id,name:r.name.slice(0,500),impressions:r.impressions,clicks:r.clicks}));
  const started=typeof data.trackingStartedAt==='string'&&Number.isFinite(Date.parse(data.trackingStartedAt))?data.trackingStartedAt:null;
  return send(200,{days,from:dates[0],to:dates.at(-1),rows,retentionDays:RETENTION,trackingStartedAt:started,method});
 }catch{return send(503,{error:'Sponsor ölçümü şu anda kullanılamıyor.'});}
}
