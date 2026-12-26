// First-party, consent-based approximate installation measurements.
// Redis stores only HyperLogLog registers and aggregate counters, never device IDs,
// membership identifiers, IP addresses, user-agent strings, or event histories.
import {createHash} from 'node:crypto';
export const prefix='ks:install-stats:';
export const platforms=['ios','android','other'];
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const dayKey=day=>prefix+'day:'+day;
const platformKey=platform=>prefix+'platform:'+platform;
export const istanbulDay=(now=Date.now())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const hash=value=>createHash('sha256').update(value).digest('hex');
export const RECORD=String.raw`
local attempts=tonumber(redis.call('GET',KEYS[5]) or '0')
if attempts>=5000 then return 0 end
local n=redis.call('INCR',KEYS[5]); if n==1 then redis.call('EXPIRE',KEYS[5],172800) end
redis.call('PFADD',KEYS[1],ARGV[1])
redis.call('PFADD',KEYS[2],ARGV[1])
redis.call('PFADD',KEYS[3],ARGV[1])
redis.call('EXPIRE',KEYS[3],35*86400)
redis.call('SET',KEYS[4],ARGV[2],'NX')
return 1`;
export async function recordInstall(redis,input,now=Date.now()){
 if(!input||typeof input.installationId!=='string'||!idPattern.test(input.installationId)||!platforms.includes(input.platform))return {status:400,error:'Geçersiz ölçüm.'};
 const date=istanbulDay(now),id=hash('ks-install-v1:'+input.installationId.toLowerCase());
 const keys=[prefix+'all',platformKey(input.platform),dayKey(date),prefix+'start',prefix+'limit:'+date];
 const ok=await redis('EVAL',RECORD,keys.length,...keys,id,date);
 return ok===1?{status:200,ok:true}:{status:429,error:'Ölçüm şu an alınamadı.'};
}
export async function getInstallStats(redis,now=Date.now()){
 const today=istanbulDay(now),date=Date.parse(today+'T00:00:00Z');
 const days=Array.from({length:7},(_,i)=>new Date(date-(6-i)*86400000).toISOString().slice(0,10));
 const count=async key=>Number(await redis('PFCOUNT',key))||0;
 const [total,ios,android,other,firstDay,pushSubscriptions,...active]=await Promise.all([
  count(prefix+'all'),...platforms.map(p=>count(platformKey(p))),redis('GET',prefix+'start'),redis('HLEN','ks:push:subs'),...days.map(d=>count(dayKey(d)))
 ]);
 return {total,platforms:{ios,android,other},firstDay:firstDay||null,today,activeToday:active.at(-1),daily:days.map((day,i)=>({day,count:active[i]})),pushSubscriptions:Number(pushSubscriptions)||0,approximate:true};
}
