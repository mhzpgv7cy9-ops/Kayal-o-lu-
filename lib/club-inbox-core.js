import {createHash,randomBytes} from 'node:crypto';
export const hash=v=>createHash('sha256').update(v).digest('hex');
export const ownerDigest=accountKey=>hash('club-inbox-v1:'+accountKey);
export const PREFIX='ks:inbox:',GLOBAL=PREFIX+'threads',TTL=90*86400;
const idRegex=/^[a-f0-9]{24}$/,digestRegex=/^[a-f0-9]{64}$/;
export const idOk=id=>typeof id==='string'&&idRegex.test(id);
export const threadKey=(owner,id)=>PREFIX+'thread:'+owner+':'+id;
export const indexKey=owner=>PREFIX+'member:'+owner;
const summaryKey=k=>k.replace(PREFIX+'thread:',PREFIX+'summary:');
const lookupKey=id=>PREFIX+'lookup:'+id;
const keyOk=k=>typeof k==='string'&&/^ks:inbox:thread:[a-f0-9]{64}:[a-f0-9]{24}$/.test(k);
const maxThreads=20,maxGlobal=500,maxMessages=30;
export class InboxError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new InboxError(status,message)};
export function cleanText(value,min,max){
 if(typeof value!=='string')fail(400,'Geçerli düz metin yazın.');
 const text=value.normalize('NFC').trim();
 if(text.length<min||text.length>max||/[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(text))fail(400,'Metin uzunluğunu ve karakterleri kontrol edin.');
 if(/(?:https?:\/\/|www\.|[^\s@]+@[^\s@]+\.[^\s@]+|(?:\d[\s.+()-]*){10,})/iu.test(text))fail(400,'Kişisel iletişim, kimlik, ödeme bilgisi veya bağlantı paylaşmayın.');
 return text
}
export const scripts=Object.freeze({
 rate:"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],tonumber(ARGV[1])) end; return n",
 create:String.raw`
local account=redis.call('GET',KEYS[1])
if not account or (ARGV[1]=='session' and redis.call('GET',KEYS[2])~=KEYS[1]) then return -1 end
if ARGV[1]=='legacy' then local ok,m=pcall(cjson.decode,account); if not ok or type(m)~='table' or (m.passwordHash and m.passwordHash~='') then return -1 end end
local members=redis.call('SMEMBERS',KEYS[3])
for _,k in ipairs(members) do if redis.call('EXISTS',k)==0 then redis.call('SREM',KEYS[3],k) end end
if redis.call('SCARD',KEYS[3])>=tonumber(ARGV[5]) then return -2 end
redis.call('ZREMRANGEBYSCORE',KEYS[4],'-inf',ARGV[6])
if redis.call('ZCARD',KEYS[4])>=tonumber(ARGV[7]) then return -2 end
if redis.call('EXISTS',KEYS[5])==1 or redis.call('EXISTS',KEYS[7])==1 then return -3 end
redis.call('SET',KEYS[5],ARGV[2],'EX',tonumber(ARGV[3]))
redis.call('SET',KEYS[6],ARGV[4],'EX',tonumber(ARGV[3]))
redis.call('SET',KEYS[7],KEYS[5],'EX',tonumber(ARGV[3]))
redis.call('SADD',KEYS[3],KEYS[5]);redis.call('EXPIRE',KEYS[3],tonumber(ARGV[3]))
redis.call('ZADD',KEYS[4],ARGV[8],KEYS[5]);redis.call('EXPIRE',KEYS[4],tonumber(ARGV[3]))
return 1`,
 update:String.raw`
local account=redis.call('GET',KEYS[1])
if not account or (ARGV[1]=='session' and redis.call('GET',KEYS[2])~=KEYS[1]) then return -1 end
if ARGV[1]=='legacy' then local ok,m=pcall(cjson.decode,account); if not ok or type(m)~='table' or (m.passwordHash and m.passwordHash~='') then return -1 end end
if redis.call('GET',KEYS[7])~=KEYS[5] then return -4 end
local old=redis.call('GET',KEYS[5])
if not old then return -4 end
if old~=ARGV[2] then return 0 end
if ARGV[6]=='read' then
 local remaining=redis.call('TTL',KEYS[5]); if remaining<1 then return -4 end
 redis.call('SET',KEYS[5],ARGV[3],'KEEPTTL')
 redis.call('SET',KEYS[6],ARGV[4],'EX',remaining)
else
 redis.call('SET',KEYS[5],ARGV[3],'EX',tonumber(ARGV[5]))
 redis.call('SET',KEYS[6],ARGV[4],'EX',tonumber(ARGV[5]))
 redis.call('SET',KEYS[7],KEYS[5],'EX',tonumber(ARGV[5]))
 redis.call('SADD',KEYS[3],KEYS[5]);redis.call('EXPIRE',KEYS[3],tonumber(ARGV[5]))
 redis.call('ZADD',KEYS[4],ARGV[7],KEYS[5]);redis.call('EXPIRE',KEYS[4],tonumber(ARGV[5]))
end
return 1`
});
const publicMessage=m=>({role:m.role,text:m.text,created:m.created});
function summary(record,owner,scope){
 const unread=scope==='admin'?record.adminUnread:record.fanUnread;
 return {id:record.id,subject:record.subject,status:record.status,updated:record.updated,created:record.created,unread:Number.isInteger(unread)?unread:0,alias:'Taraftar-'+owner.slice(0,8).toUpperCase()}
}
function storedSummary(record){return {id:record.id,subject:record.subject,status:record.status,updated:record.updated,created:record.created,fanUnread:record.fanUnread,adminUnread:record.adminUnread}}
function parseRecord(raw,id){
 if(!raw)fail(404,'Mesaj bulunamadı.');
 const r=JSON.parse(raw);
 if(r.version!==1||r.id!==id||!Array.isArray(r.messages)||r.messages.length<1||r.messages.length>maxMessages||!['open','closed'].includes(r.status))throw Error('Invalid inbox record');
 return r
}
async function rate(redis,key,max,ttl){if(Number(await redis('EVAL',scripts.rate,1,key,String(ttl)))>max)fail(429,'Mesaj sınırına ulaşıldı. Daha sonra tekrar deneyin.')}
async function keyFor(redis,auth,id){
 if(!idOk(id))fail(404,'Mesaj bulunamadı.');
 const key=auth.scope==='admin'?await redis('GET',lookupKey(id)):threadKey(auth.owner,id);
 if(!keyOk(key)||!key.endsWith(':'+id))fail(404,'Mesaj bulunamadı.');
 return key;
}
const ownerOf=k=>k.slice((PREFIX+'thread:').length,(PREFIX+'thread:').length+64);
async function list(redis,auth,now){
 let keys;
 if(auth.scope==='admin'){
  await redis('ZREMRANGEBYSCORE',GLOBAL,'-inf',String(now-TTL*1000));
  keys=await redis('ZREVRANGE',GLOBAL,0,maxGlobal-1);
 }else keys=await redis('SMEMBERS',indexKey(auth.owner));
 keys=(Array.isArray(keys)?keys:[]).filter(k=>keyOk(k)&&(auth.scope==='admin'||ownerOf(k)===auth.owner)).slice(0,auth.scope==='admin'?maxGlobal:maxThreads);
 const raw=keys.length?await redis('MGET',...keys.map(summaryKey)):[];
 const threads=raw.flatMap((v,i)=>{if(!v)return [];const r=JSON.parse(v);if(r.id!==keys[i].slice(-24)||!idOk(r.id)||typeof r.subject!=='string')return [];return [summary(r,ownerOf(keys[i]),auth.scope)]}).sort((a,b)=>b.updated.localeCompare(a.updated));
 return {threads,unreadCount:threads.reduce((n,t)=>n+t.unread,0),retentionDays:90}
}
async function detail(redis,auth,id){
 const k=await keyFor(redis,auth,id),r=parseRecord(await redis('GET',k),id);
 return {thread:{...summary(r,ownerOf(k),auth.scope),messages:r.messages.map(publicMessage)},retentionDays:90}
}
export async function inboxGet({redis,auth,id,now=Date.now()}){
 return id===undefined?list(redis,auth,now):detail(redis,auth,id)
}
export async function inboxPost({redis,auth,body,now=Date.now()}){
 const action=body.action,stamp=new Date(now).toISOString();
 if(action==='new'){
  if(auth.scope!=='fan')fail(403,'Bu işlem taraftarlara aittir.');
  const subject=cleanText(body.subject,3,80),text=cleanText(body.text,3,1500);
  await rate(redis,PREFIX+'rate:new:'+auth.owner,5,86400);
  const id=randomBytes(12).toString('hex'),k=threadKey(auth.owner,id);
  const r={version:1,id,subject,status:'open',created:stamp,updated:stamp,messages:[{role:'fan',text,created:stamp}],fanUnread:0,adminUnread:1};
  const keys=[auth.key,auth.sessionKey||auth.key,indexKey(auth.owner),GLOBAL,k,summaryKey(k),lookupKey(id)];
  const result=Number(await redis('EVAL',scripts.create,keys.length,...keys,auth.mode,JSON.stringify(r),String(TTL),JSON.stringify(storedSummary(r)),String(maxThreads),String(now-TTL*1000),String(maxGlobal),String(now)));
  if(result===-1)fail(401,'Oturum sona erdi.');if(result===-2)fail(429,'Mesaj kutusu kapasitesine ulaşıldı.');if(result!==1)fail(503,'Mesaj kaydedilemedi.');
  return {ok:true,thread:{...summary(r,auth.owner,auth.scope),messages:r.messages.map(publicMessage)}}
 }
 if(!['reply','read','close'].includes(action))fail(400,'Geçersiz işlem.');
 if(action==='close'&&auth.scope!=='admin')fail(403,'Bu işlem yöneticiye aittir.');
 const k=await keyFor(redis,auth,body.id),owner=ownerOf(k);
 const text=action==='reply'?cleanText(body.text,3,1500):'';
 if(action==='reply')await rate(redis,PREFIX+'rate:reply:'+(auth.scope==='fan'?auth.owner:hash(auth.key)),auth.scope==='fan'?30:120,auth.scope==='fan'?86400:3600);
 for(let attempt=0;attempt<5;attempt++){
  const raw=await redis('GET',k),r=parseRecord(raw,body.id);
  if(action==='reply'){
   if(r.status!=='open')fail(409,'Bu görüşme kapalı.');
   if(r.messages.length>=maxMessages)fail(429,'Görüşme mesaj sınırına ulaştı.');
   r.messages.push({role:auth.scope==='admin'?'club':'fan',text,created:stamp});
   if(auth.scope==='admin'){r.fanUnread++;r.adminUnread=0}else{r.adminUnread++;r.fanUnread=0}
   r.updated=stamp;
  }else if(action==='read'){
   if(auth.scope==='admin')r.adminUnread=0;else r.fanUnread=0;
  }else{if(r.status==='closed')fail(409,'Bu görüşme zaten kapalı.');r.status='closed';r.adminUnread=0;r.updated=stamp;}
  const keys=[auth.key,auth.sessionKey||auth.key,indexKey(owner),GLOBAL,k,summaryKey(k),lookupKey(body.id)];
  const result=Number(await redis('EVAL',scripts.update,keys.length,...keys,auth.mode,raw,JSON.stringify(r),JSON.stringify(storedSummary(r)),String(TTL),action,String(now)));
  if(result===1)return {ok:true,thread:{...summary(r,owner,auth.scope),messages:r.messages.map(publicMessage)}};
  if(result===-1)fail(401,'Oturum sona erdi.');if(result===-4)fail(404,'Mesaj bulunamadı.');
 }
 fail(409,'Görüşme güncellendi. Yeniden deneyin.');
}
