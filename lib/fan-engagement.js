// Supporter engagement: one bounded versioned document with optimistic Redis Lua CAS,
// atomic legacy prediction/vote deduplication and member deletion. Nothing in public
// responses exposes subscriber IDs, real names, usernames, contact data or private posts.
import {randomBytes,createHash} from 'node:crypto';
export const prefix='ks:fan:';
export const stateKey=prefix+'eng:v1';
const noKey=prefix+'eng:unused';
// Upstash free tier currently permits 10 MB/request; use far lower app caps for bandwidth.
// https://upstash.com/docs/redis/overall/billing
const maxMembers=500,maxPosts=400,maxStateBytes=650000,maxCasRequestBytes=3000000;
const HASH=s=>createHash('sha256').update(String(s)).digest('hex');
export const keyHash=HASH;
// Cookie names are static; avoid interpolating user input.
export const fanCookie=req=>(req.headers.cookie||'').match(/(?:^|;\s*)ks_fan=([a-f0-9]{64})(?:;|$)/)?.[1];
export const adminCookie=req=>(req.headers.cookie||'').match(/(?:^|;\s*)ks_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const alpha='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const createStampCode=()=>Array.from(randomBytes(8),n=>alpha[n&31]).join('');
const codePattern=/^[A-HJ-NP-Z2-9]{8}$/;
const idPattern=/^[a-zA-Z0-9-]{1,80}$/;
const seasonStart='2026-07-01',seasonEnd='2027-06-30';
const choices=['win','draw','loss'];
const safeInt=(v,max=20)=>Number.isInteger(v)&&v>=0&&v<=max;
const iso=ms=>new Date(ms).toISOString();
export class FanError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,msg)=>{throw new FanError(status,msg)};
function validDate(value){
 if(typeof value!=='string'||!/^202[67]-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return false;
 const ms=Date.parse(value+'+03:00');
 return Number.isFinite(ms)&&new Date(ms+10800000).toISOString().slice(0,16)===value&&value.slice(0,10)>=seasonStart&&value.slice(0,10)<=seasonEnd;
}
function teamKey(value){
 return String(value??'').normalize('NFD').toLocaleLowerCase('tr').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'').replace(/(?:genclikspor|genclik|gnc|sporkulubu|spor|sk)$/,'');
}
function teamPair(m){return teamKey(m.home)+'|'+teamKey(m.away)}
function validFixture(m){
 if(!m||typeof m.id!=='string'||!idPattern.test(m.id)||!validDate(m.date)||!['scheduled','live','finished'].includes(m.status))return false;
 if(typeof m.home!=='string'||typeof m.away!=='string'||m.home.length>150||m.away.length>150)return false;
 const h=teamKey(m.home),a=teamKey(m.away);
 if(!h||!a||h===a||(h!=='kayalioglu'&&a!=='kayalioglu'))return false;
 if(m.status==='finished'&&(!safeInt(m.homeScore,99)||!safeInt(m.awayScore,99)))return false;
 return true;
}
// A fixture's previously published fallback ID is stable even if management saves the
// same ordered pair with a new ID/date. Ambiguous saved duplicates are rejected. New
// official-feed-only rows are NOT eligible until saved in the club's actual records.
export function fixtureIndex(saved,defaults){
 const rawSaved=Array.isArray(saved)?saved:[];
 const fallback=Array.isArray(defaults)?defaults.filter(validFixture):[];
 const byId=new Map(),byCanonical=new Map(),blocked=new Set();
 const valid=rawSaved.filter(validFixture);
 const duplicateIds=new Set(rawSaved.filter((r,i,a)=>r?.id&&a.findIndex(x=>x?.id===r.id)!==i).map(r=>r.id));
 const savedPairGroups=new Map();
 for(const r of valid){
  const k=teamPair(r),list=savedPairGroups.get(k)||[];list.push(r);savedPairGroups.set(k,list);
 }
 for(const r of valid){
  const pair=teamPair(r),fallbackPair=fallback.find(x=>teamPair(x)===pair);
  const collision=fallback.find(x=>x.id===r.id&&teamPair(x)!==pair);
  if(duplicateIds.has(r.id)||collision||savedPairGroups.get(pair).length!==1){blocked.add(r.id);if(fallbackPair)blocked.add(fallbackPair.id);if(collision)blocked.add(collision.id);continue}
  const canonicalId=fallbackPair?.id||r.id,aliases=[...new Set([canonicalId,r.id])];
  const row={...r,canonicalId,aliases};
  if(aliases.some(id=>byId.has(id))){aliases.forEach(id=>blocked.add(id));continue}
  aliases.forEach(id=>byId.set(id,row));byCanonical.set(canonicalId,row);
 }
 for(const r of fallback){
  // A malformed saved row with the exact fallback ID must not resurrect a stale fixture.
  if(rawSaved.some(x=>x?.id===r.id||(x&&teamPair(x)===teamPair(r)))||savedPairGroups.has(teamPair(r))||blocked.has(r.id))continue;
  const row={...r,canonicalId:r.id,aliases:[r.id]};byId.set(r.id,row);byCanonical.set(r.id,row);
 }
 for(const id of blocked){const row=byId.get(id);if(row){byCanonical.delete(row.canonicalId);row.aliases.forEach(a=>byId.delete(a));}byId.delete(id)}
 return {byId,byCanonical,blocked};
}
function matchFor(index,id){
 if(typeof id!=='string'||!idPattern.test(id)||!index.byId.has(id))fail(400,'Maç kayıtlı değil veya maç bilgileri çakışıyor. Yönetimin fikstürü doğrulaması gerekiyor.');
 return index.byId.get(id);
}
const matchStart=m=>Date.parse(m.date+'+03:00');
export function stampWindow(match,now=Date.now()){
 const start=matchStart(match);
 return Number.isFinite(start)&&now>=start-2*3600000&&now<=start+4*3600000&&new Date(now+10800000).toISOString().slice(0,10)===match.date.slice(0,10);
}
export function pulseOpen(match,now=Date.now()){
 return Boolean(match&&match.status!=='finished'&&now<matchStart(match)+4*3600000);
}
export function predictionPoints(prediction,match){
 if(!prediction||match.status!=='finished'||![prediction.home,prediction.away].every(n=>safeInt(n))||![match.homeScore,match.awayScore].every(n=>safeInt(n,99)))return null;
 if(prediction.home===match.homeScore&&prediction.away===match.awayScore)return 3;
 return Math.sign(prediction.home-prediction.away)===Math.sign(match.homeScore-match.awayScore)?1:0;
}
const emptyState=()=>({version:1,revision:0,members:{},posts:[]});
function decodeState(raw){
 if(raw===null||raw===undefined||raw==='')return emptyState();
 const s=JSON.parse(raw);
 if(s?.version!==1||!Number.isSafeInteger(s.revision)||s.revision<0||!s.members||typeof s.members!=='object'||Array.isArray(s.members)||!Array.isArray(s.posts)||Object.keys(s.members).length>maxMembers||s.posts.length>maxPosts)throw Error('Invalid community state');
 return s;
}
async function readState(redis){const raw=await redis('GET',stateKey);return {raw:raw||'',state:decodeState(raw)}}
function validMemberId(id){return typeof id==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(id)&&!['constructor','prototype'].includes(id)}
function safeMemberId(member){if(!validMemberId(member?.id))fail(401,'Taraftar hesabı geçersiz.');return member.id}
const legacyIndexKey=id=>prefix+'eng:legacy-keys:'+id;
const predictionKey=(match,id)=>prefix+'predict:'+match+':'+id;
const voteKey=(match,id)=>prefix+'vote:'+match+':'+id;
const stampKey=id=>prefix+'eng:stamp-code:'+id;
function aliasFor(state){
 const used=new Set(Object.values(state.members).map(m=>m.alias));
 for(let i=0;i<16;i++){
  const alias='Özmacır-'+randomBytes(4).toString('hex').toUpperCase();
  if(!used.has(alias))return alias;
 }
 throw Error('Alias allocation failed');
}
function ensureMember(state,id){
 if(Object.hasOwn(state.members,id))return state.members[id];
 if(Object.keys(state.members).length>=maxMembers)fail(429,'Taraftar alanı şu anda dolu. Yönetimle iletişim kurun.');
 return state.members[id]={alias:aliasFor(state),leaderboard:false,stamps:{},pulse:{},predictions:{}};
}
const AUTH_LUA=String.raw`
local old=redis.call('GET',KEYS[1]) or ''
if old~=ARGV[1] then return 0 end
local mode=ARGV[3]
if not redis.call('GET',KEYS[2]) then return -1 end
if mode=='fan-session' and redis.call('GET',KEYS[3])~=KEYS[2] then return -1 end
if ARGV[4]~='' and (redis.call('GET',KEYS[4]) or '')~=ARGV[4] then return -3 end
if ARGV[8]=='1' and (redis.call('GET',KEYS[7]) or '')~=ARGV[7] then return -4 end
local op=ARGV[5]
if op=='dedup' then
 for i=8,#KEYS do if redis.call('EXISTS',KEYS[i])==1 then return -2 end end
 redis.call('SET',KEYS[8],ARGV[6])
 redis.call('SADD',KEYS[5],KEYS[8])
elseif op=='delete' then
 -- Prevalidate every bounded travel record before performing any deletion writes.
 local travelIndex=ARGV[9]
 local travelDigest=ARGV[10]
 local changes={}
 if travelIndex and travelIndex~='' then
  if string.len(travelDigest or '')~=64 or not string.match(travelDigest,'^[a-f0-9]+$') or travelIndex~='ks:travel:participation:'..travelDigest then return -5 end
  local travelKeys=redis.call('SMEMBERS',travelIndex)
  if #travelKeys>32 then return -5 end
  for _,k in ipairs(travelKeys) do
   if string.len(k)~=79 or not string.match(k,'^ks:travel:plan:[a-f0-9]+$') then return -5 end
   local record=redis.call('GET',k)
   if record then
    local ok,plan=pcall(cjson.decode,record)
    if not ok or type(plan)~='table' or plan.version~=1 or type(plan.rsvps)~='table' then return -5 end
    if plan.rsvps[travelDigest] then
     plan.rsvps[travelDigest]=nil
     table.insert(changes,{k,cjson.encode(plan)})
    end
   end
  end
 end
 -- Prevalidate bounded private inbox keys before *any* travel or account deletion.
 local inboxIndex=ARGV[11]
 local inboxDigest=ARGV[12]
 local inboxKeys={}
 if inboxIndex and inboxIndex~='' then
  if string.len(inboxDigest or '')~=64 or not string.match(inboxDigest,'^[a-f0-9]+$') or inboxIndex~='ks:inbox:member:'..inboxDigest then return -5 end
  inboxKeys=redis.call('SMEMBERS',inboxIndex)
  if #inboxKeys>20 then return -5 end
  local inboxType=redis.call('TYPE','ks:inbox:threads'); if type(inboxType)=='table' then inboxType=inboxType.ok end
  if inboxType~='none' and inboxType~='zset' then return -5 end
  for _,k in ipairs(inboxKeys) do
   local threadId=string.match(k,'^ks:inbox:thread:'..inboxDigest..':([a-f0-9]+)$')
   if not threadId or string.len(threadId)~=24 then return -5 end
   local lookup=redis.call('GET','ks:inbox:lookup:'..threadId)
   if lookup and lookup~=k then return -5 end
  end
 end
 local tracked=redis.call('SMEMBERS',KEYS[5])
 for _,k in ipairs(inboxKeys) do
  local threadId=string.sub(k,-24)
  redis.call('DEL',k,'ks:inbox:summary:'..inboxDigest..':'..threadId,'ks:inbox:lookup:'..threadId)
  redis.call('ZREM','ks:inbox:threads',k)
 end
 if inboxIndex and inboxIndex~='' then redis.call('DEL',inboxIndex,'ks:inbox:rate:new:'..inboxDigest,'ks:inbox:rate:reply:'..inboxDigest) end
 for _,item in ipairs(changes) do redis.call('SET',item[1],item[2],'KEEPTTL') end
 if travelIndex and travelIndex~='' then redis.call('DEL',travelIndex) end
 for _,k in ipairs(tracked) do redis.call('DEL',k) end
 for i=8,#KEYS do redis.call('DEL',KEYS[i]) end
 redis.call('DEL',KEYS[5])
 if redis.call('GET',KEYS[6])==KEYS[2] then redis.call('DEL',KEYS[6]) end
 redis.call('DEL',KEYS[2])
 if mode=='fan-session' then redis.call('DEL',KEYS[3]) end
end
redis.call('SET',KEYS[1],ARGV[2])
return 1`;
export const scripts=Object.freeze({state:AUTH_LUA,
 rate:"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],tonumber(ARGV[1])) end; return n",
 stamp:"if not redis.call('GET',KEYS[1]) then return 0 end; if (redis.call('GET',KEYS[3]) or '')~=ARGV[3] then return -1 end; redis.call('SET',KEYS[2],ARGV[1],'EX',tonumber(ARGV[2])); return 1",
 authProfile:"local old=redis.call('GET',KEYS[1]); if old and old~=KEYS[2] then return 0 end; if ARGV[2]=='existing' and not redis.call('GET',KEYS[2]) then return -1 end; if ARGV[3]=='fan-session' and redis.call('GET',KEYS[3])~=KEYS[2] then return -1 end; if KEYS[4]~=KEYS[1] and redis.call('GET',KEYS[4])==KEYS[2] then redis.call('DEL',KEYS[4]) end; redis.call('SET',KEYS[1],KEYS[2]); redis.call('SET',KEYS[2],ARGV[1]); return 1"
});
export async function rateLimit(redis,key,max,ttl){
 const n=await redis('EVAL',scripts.rate,1,key,String(ttl));
 if(Number(n)>max)fail(429,'Çok fazla deneme. Bir süre sonra yeniden deneyin.');
}
async function mutateState(redis,auth,fn){
 for(let attempt=0;attempt<5;attempt++){
  const {raw,state}=await readState(redis);
  const change=await fn(state);
  if(change?.unchanged)return change.result;
  state.revision++;
  const next=JSON.stringify(state);
  if(Buffer.byteLength(next)>maxStateBytes)fail(429,'Taraftar alanı kayıt kapasitesine ulaştı.');
  const checkFixture=change.validateFixture===true&&typeof auth.contentRaw==='string';
  const keys=[stateKey,auth.key,auth.sessionKey||noKey,change.guardKey||noKey,change.indexKey||noKey,change.userKey||noKey,checkFixture?'kayaliogluspor:content:v1':noKey,...(change.extraKeys||[])];
  const args=['EVAL',scripts.state,keys.length,...keys,raw,next,auth.mode,change.guardRaw||'',change.op||'normal',change.extraValue||'',checkFixture?auth.contentRaw:'',checkFixture?'1':'0',change.travelIndexKey||'',change.travelDigest||'',change.inboxIndexKey||'',change.inboxDigest||''];
  if(Buffer.byteLength(JSON.stringify(args))>maxCasRequestBytes)fail(429,'İşlem veri kapasitesini aşıyor. Yönetimle iletişim kurun.');
  const result=Number(await redis(...args));
  if(result===1)return change.result;
  if(result===-1)fail(401,'Oturum sona erdi. Yeniden giriş yapın.');
  if(result===-2)fail(409,change.duplicate||'Bu maç için zaten kayıt oluşturdunuz.');
  if(result===-3)fail(400,'Kodun süresi doldu veya kod yenilendi.');
  if(result===-4)fail(409,'Maç bilgileri değişti. Yenileyip tekrar deneyin.');
  if(result===-5)fail(503,'Hesap silme işlemi tamamlanamadı. Lütfen yeniden deneyin.');
 }
 fail(409,'Başka bir işlem kaydedildi. Lütfen yeniden deneyin.');
}
const publicPost=p=>({id:p.id,kind:p.kind,match:p.match||null,title:p.title||'',text:p.text,alias:p.alias,created:p.created});
function publicMatch(m,requested){if(!m)return null;const events=String(m.events||'');let recent=events.slice(-4000);if(events.length>4000&&recent.includes('\n'))recent=recent.slice(recent.indexOf('\n')+1);return {id:requested||m.id,home:m.home,away:m.away,date:m.date,status:m.status,homeScore:safeInt(m.homeScore,99)?m.homeScore:null,awayScore:safeInt(m.awayScore,99)?m.awayScore:null,minute:String(m.minute||'').slice(0,100),events:recent};}
function postText(s,min,max){
 if(typeof s!=='string'||s.length>max+20)fail(400,'Metin uzunluğunu kontrol edin.');
 const t=s.normalize('NFC').trim();
 if(t.length<min||t.length>max||/[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(t))fail(400,'Yalnızca düz metin yazın ve uzunluğu kontrol edin.');
 if(/(?:https?:\/\/|www\.|[^\s@]+@[^\s@]+\.[^\s@]+|(?:\d[\s.+()-]*){10,})/iu.test(t))fail(400,'Kişisel iletişim bilgisi veya bağlantı paylaşmayın.');
 return t;
}
function legacyPrediction(raw){
 try{const p=JSON.parse(raw);return p&&safeInt(p.home)&&safeInt(p.away)?{home:p.home,away:p.away}:null}catch{return null}
}
async function oldPredictions(redis,index,id){
 const rows=[...index.byCanonical.values()].slice(0,60),keys=[],order=[];
 for(const m of rows)for(const alias of m.aliases){keys.push(predictionKey(alias,id));order.push(m.canonicalId)}
 const raw=keys.length?await redis('MGET',...keys):[];
 const result={},conflicts=new Set();
 for(let i=0;i<order.length;i++){
  const p=legacyPrediction(raw[i]),k=order[i];if(!p)continue;
  if(result[k]&&(result[k].home!==p.home||result[k].away!==p.away)){conflicts.add(k);continue}
  result[k]=p;
 }
 for(const k of conflicts)delete result[k];
 return result;
}
async function oldPrediction(redis,m,id){
 const rows=await redis('MGET',...m.aliases.map(x=>predictionKey(x,id)));
 const list=rows.map(legacyPrediction).filter(Boolean);
 return list.length&&list.every(x=>x.home===list[0].home&&x.away===list[0].away)?list[0]:null;
}
function ranking(state,index){
 const scores=[];
 for(const record of Object.values(state.members)){
  if(record.leaderboard!==true||!/^Özmacır-[A-F0-9]{8}$/.test(record.alias))continue;
  let points=0,exact=0,correct=0,predictions=0;
  for(const [id,p] of Object.entries(record.predictions||{})){
   const m=index.byCanonical.get(id);if(!m)continue;
   const n=predictionPoints(p,m);if(n===null)continue;
   predictions++;points+=n;if(n===3)exact++;if(n>0)correct++;
  }
  if(predictions) scores.push({alias:record.alias,points,exact,correct,predictions});
 }
 scores.sort((a,b)=>b.points-a.points||b.exact-a.exact||b.correct-a.correct||a.alias.localeCompare(b.alias));
 let rank=0,previous=null;
 return scores.slice(0,100).map((r,i)=>{if(!previous||r.points!==previous.points||r.exact!==previous.exact||r.correct!==previous.correct)rank=i+1;previous=r;return {rank,...r}});
}
export async function communityView({redis,index,member,match,now=Date.now()}){
 const m=match===undefined||match===''?null:matchFor(index,match);
 const {state}=await readState(redis),id=member?safeMemberId(member):null;
 const own=id&&Object.hasOwn(state.members,id)?state.members[id]:null;
 const counts={win:0,draw:0,loss:0};
 if(m)for(const p of Object.values(state.members)){const v=p.pulse?.[m.canonicalId];if(choices.includes(v))counts[v]++}
 const selected=m?.canonicalId;
 const approved=state.posts.filter(p=>p.status==='approved').sort((a,b)=>b.created.localeCompare(a.created));
 const stamps=own?Object.values(own.stamps||{}).sort((a,b)=>b.created.localeCompare(a.created)):[];
 const myPrediction=id&&m?own?.predictions?.[selected]||await oldPrediction(redis,m,id):null;
 return {leaderboard:ranking(state,index),leaderboardEnabled:own?.leaderboard===true,myAlias:own?.alias||null,stamps,
  match:publicMatch(m,match),hasStamp:Boolean(selected&&own?.stamps?.[selected]),
  pulse:{counts,total:counts.win+counts.draw+counts.loss,myVote:selected?own?.pulse?.[selected]||null:null,open:pulseOpen(m,now)},
  myPrediction:myPrediction||null,comments:selected?approved.filter(p=>p.kind==='comment'&&p.match===selected).slice(0,50).map(publicPost):[],
  stories:approved.filter(p=>p.kind==='story').slice(0,30).map(publicPost)};
}
const newActions=new Map([
 ['issueStamp','stampIssue'],['claimStamp','stampRedeem'],['comment','commentSubmit'],['story','storySubmit'],['moderationList','moderationQueue']
]);
export const normalizeAction=action=>newActions.get(action)||action;
export const adminActions=new Set(['stampIssue','moderationQueue','moderate']);
export const memberActions=new Set(['leaderboardOptIn','pulseVote','stampRedeem','commentSubmit','storySubmit','predict','vote']);
export async function adminEngagement({redis,index,auth,body,now=Date.now()}){
 const action=normalizeAction(body.action);
 if(action==='stampIssue'){
  const m=matchFor(index,body.match);
  if(!stampWindow(m,now))fail(400,'QR damgası yalnızca Türkiye saatiyle maç günü, başlama saatinden 2 saat önce ile 4 saat sonrası arasında açılır.');
  await rateLimit(redis,prefix+'eng:stamp-issue:'+HASH(auth.key),20,3600);
  const code=createStampCode(),closing=matchStart(m)+4*3600000;
  const localEnd=Date.parse(m.date.slice(0,10)+'T23:59:59+03:00');
  const ttl=Math.floor((Math.min(now+20*60000,closing,localEnd)-now)/1000);
  if(ttl<1)fail(400,'Maç günü damga süresi kapandı.');
  const expiresAt=iso(now+ttl*1000);
  const raw=JSON.stringify({version:1,match:m.canonicalId,date:m.date,hash:HASH(m.canonicalId+':'+code),expiresAt});
  const ok=Number(await redis('EVAL',scripts.stamp,3,auth.key,stampKey(m.canonicalId),'kayaliogluspor:content:v1',raw,String(ttl),auth.contentRaw||''));
  if(ok===0)fail(401,'Yönetici oturumu sona erdi.');
  if(ok===-1)fail(409,'Maç bilgileri değişti. Yenileyip tekrar deneyin.');
  return {code,expiresAt,match:body.match};
 }
 if(action==='moderationQueue'){
  const {state}=await readState(redis);
  return {items:[...state.posts].sort((a,b)=>(a.status==='pending'?0:1)-(b.status==='pending'?0:1)||b.created.localeCompare(a.created)).slice(0,maxPosts).map(p=>({...publicPost(p),status:p.status}))};
 }
 if(action==='moderate'){
  if(typeof body.id!=='string'||!/^[a-f0-9]{24}$/.test(body.id)||!['approve','remove'].includes(body.decision))fail(400,'Moderasyon işlemi geçersiz.');
  return mutateState(redis,auth,state=>{
   const i=state.posts.findIndex(p=>p.id===body.id);
   if(i<0)fail(404,'İçerik bulunamadı.');
   if(body.decision==='remove')state.posts.splice(i,1);
   else state.posts[i]={...state.posts[i],status:'approved'};
   return {result:{ok:true}};
  });
 }
 fail(400,'Geçersiz yönetim işlemi.');
}
export async function memberEngagement({redis,index,auth,member,body,roster,ip='',now=Date.now()}){
 const action=normalizeAction(body.action),id=safeMemberId(member);
 if(action==='leaderboardOptIn'){
  if(typeof body.enabled!=='boolean')fail(400,'Sıralama tercihini kontrol edin.');
  await rateLimit(redis,prefix+'eng:leader-rate:'+HASH(id),12,3600);
  return mutateState(redis,auth,async state=>{
   const legacy=body.enabled?await oldPredictions(redis,index,id):{};
   if(!body.enabled&&!Object.hasOwn(state.members,id))return {unchanged:true,result:{ok:true,leaderboardEnabled:false,myAlias:null}};
   const p=ensureMember(state,id);p.leaderboard=body.enabled;
   if(body.enabled)p.predictions={...legacy,...p.predictions};
   return {result:{ok:true,myAlias:p.alias,leaderboardEnabled:p.leaderboard}};
  });
 }
 if(action==='stampRedeem'){
  if(typeof body.code!=='string'||!codePattern.test(body.code.trim().toUpperCase()))fail(400,'Geçerli QR damga kodu gerekli.');
  const m=matchFor(index,body.match);
  if(!stampWindow(m,now))fail(400,'Maç günü damga süresi kapandı.');
  await rateLimit(redis,prefix+'eng:stamp-member:'+HASH(id),12,600);
  await rateLimit(redis,prefix+'eng:stamp-ip:'+HASH(ip||'unknown'),600,600);
  const k=stampKey(m.canonicalId),raw=await redis('GET',k);
  if(!raw)fail(400,'QR damgası etkin değil veya süresi doldu.');
  const record=JSON.parse(raw),code=body.code.trim().toUpperCase();
  if(record.match!==m.canonicalId||record.date!==m.date||Date.parse(record.expiresAt)<=now||record.hash!==HASH(m.canonicalId+':'+code))fail(400,'QR kodu geçersiz veya süresi doldu.');
  return mutateState(redis,auth,state=>{
   if(!stampWindow(m,Date.now())||Date.parse(record.expiresAt)<=Date.now())fail(400,'Kodun süresi doldu.');
   const p=ensureMember(state,id);
   if(Object.hasOwn(p.stamps,m.canonicalId))fail(409,'Bu maçın damgası zaten kartınızda.');
   p.stamps[m.canonicalId]={match:m.canonicalId,date:m.date.slice(0,10),created:iso(now),home:m.home,away:m.away};
   return {result:{ok:true,stamp:p.stamps[m.canonicalId]},guardKey:k,guardRaw:raw,validateFixture:true};
  });
 }
 if(action==='pulseVote'){
  const m=matchFor(index,body.match);
  if(!choices.includes(body.choice)||!pulseOpen(m,now))fail(400,'Oylama kapalı veya seçim geçersiz.');
  await rateLimit(redis,prefix+'eng:pulse-rate:'+HASH(id),20,3600);
  return mutateState(redis,auth,state=>{
   if(!pulseOpen(m,Date.now()))fail(400,'Oylama kapandı.');
   const p=ensureMember(state,id);
   if(Object.hasOwn(p.pulse,m.canonicalId))fail(409,'Bu maç için nabız oyu kullandınız.');
   p.pulse[m.canonicalId]=body.choice;
   return {result:{ok:true},validateFixture:true};
  });
 }
 if(action==='commentSubmit'||action==='storySubmit'){
  if(body.consent!==true)fail(400,'Moderasyon sonrası yayımlama onayınız gerekli.');
  const kind=action==='commentSubmit'?'comment':'story';
  const m=kind==='comment'?matchFor(index,body.match):null;
  const title=kind==='story'?postText(body.title,3,100):'';
  const text=postText(body.text,kind==='story'?10:3,kind==='story'?1500:450);
  await rateLimit(redis,prefix+'eng:post-'+kind+':'+HASH(id),kind==='story'?2:5,86400);
  await rateLimit(redis,prefix+'eng:post-ip:'+HASH(ip||'unknown'),1000,86400);
  const postId=randomBytes(12).toString('hex');
  return mutateState(redis,auth,state=>{
   if(state.posts.length>=maxPosts)fail(429,'Taraftar paylaşım alanı dolu. Yönetimin incelemesi gerekiyor.');
   if(state.posts.filter(p=>p.owner===id&&p.status==='pending').length>=8)fail(429,'Bekleyen içerikleriniz incelendikten sonra yeni içerik gönderebilirsiniz.');
   const p=ensureMember(state,id);
   state.posts.push({id:postId,kind,match:m?.canonicalId||null,title,text,alias:p.alias,owner:id,created:iso(now),status:'pending'});
   return {result:{ok:true,id:postId,message:'Onay bekliyor.'},validateFixture:kind==='comment'};
  });
 }
 if(action==='predict'||action==='vote'){
  const m=matchFor(index,body.match),predict=action==='predict';
  if(predict&&(m.status!=='scheduled'||now>=matchStart(m)||![body.home,body.away].every(n=>safeInt(n))))fail(400,'Tahmin süresi kapalı veya skor geçersiz.');
  const player=predict?null:roster.find(r=>r.name===body.player&&!r.coach);
  if(!predict&&(m.status!=='finished'||!player))fail(400,'Oylama kapalı veya oyuncu geçersiz.');
  const f=predict?predictionKey:voteKey,predictValue=predict?{home:body.home,away:body.away}:player.name;
  const keys=m.aliases.map(alias=>f(alias,id));
  return mutateState(redis,auth,state=>{
   if(predict&&Date.now()>=matchStart(m))fail(400,'Tahmin süresi kapandı.');
   if(predict&&Object.hasOwn(state.members,id)){
    const p=state.members[id];if(Object.hasOwn(p.predictions,m.canonicalId))fail(409,'Bu maç için tahmininiz kayıtlı.');
    p.predictions[m.canonicalId]=predictValue;
   }
   return {result:{ok:true},op:'dedup',indexKey:legacyIndexKey(id),extraKeys:keys,extraValue:predict?JSON.stringify(predictValue):predictValue,duplicate:predict?'Bu maç için tahmininiz kayıtlı.':'Bu maç için oy kullandınız.',validateFixture:true};
  });
 }
 fail(400,'Geçersiz taraftar işlemi.');
}
// Old endpoints wrote standalone per-member keys before v95. On account deletion,
// locate only that account's legacy keys (including removed fixtures), then remove
// them and all v95 state atomically with account/user/session in the CAS transaction.
async function discoverOldKeys(redis,id){
 const found=new Set();
 for(const type of ['predict','vote']){
  let cursor='0',iterations=0;
  do{
   const response=await redis('SCAN',cursor,'MATCH',prefix+type+':*:'+id,'COUNT',150);
   if(!Array.isArray(response)||response.length!==2||!Array.isArray(response[1]))throw Error('Invalid delete scan');
   cursor=String(response[0]);
   for(const k of response[1])if(typeof k==='string'&&k.startsWith(prefix+type+':')&&k.endsWith(':'+id))found.add(k);
   if(++iterations>300||found.size>1000)fail(503,'Hesap silme işlemi tamamlanamadı. Daha sonra yeniden deneyin.');
  }while(cursor!=='0');
 }
 return [...found];
}
export async function deleteEngagement({redis,auth,member,index}){
 const id=safeMemberId(member),old=await discoverOldKeys(redis,id),travelDigest=HASH('away-travel-v1:'+auth.key),inboxDigest=HASH('club-inbox-v1:'+auth.key);
 return mutateState(redis,auth,state=>{
  delete state.members[id];state.posts=state.posts.filter(p=>p.owner!==id);
  const known=[...index.byCanonical.values()].flatMap(m=>m.aliases.flatMap(a=>[predictionKey(a,id),voteKey(a,id)]));
  return {result:{ok:true},op:'delete',travelDigest,travelIndexKey:'ks:travel:participation:'+travelDigest,inboxDigest,inboxIndexKey:'ks:inbox:member:'+inboxDigest,indexKey:legacyIndexKey(id),userKey:prefix+'user:'+HASH(String(member.name||'').trim().toLocaleLowerCase('tr-TR')),extraKeys:[...new Set([...old,...known])]};
 });
}
