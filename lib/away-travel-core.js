// Deplasman planı: optional published plan + one anonymous aggregate RSVP per registered account.
// No addresses, phone numbers, names, passenger reservations, payments or outbound messages.
import {prefix,keyHash,fanCookie,adminCookie,FanError,fixtureIndex,rateLimit} from './fan-engagement.js';
import {fallbackFixtures} from './fan-fixtures.js';
export const TRAVEL_PLAN_PREFIX='ks:travel:plan:';
export const TRAVEL_PARTICIPATION_PREFIX='ks:travel:participation:';
const CONTENT='kayaliogluspor:content:v1',UNUSED='ks:travel:unused';
const MAX_PLAN_AGE=90*86400,MAX_PLANS=32,MAX_RESPONSES=500,MAX_BYTES=650000,DAY=24*3600000;
const accountKeyPattern=/^ks:fan:(?:account|member):[a-f0-9]{64}$/;
const idPattern=/^[a-zA-Z0-9-]{1,80}$/;
const choices=['yes','no'];
const fail=(status,message)=>{throw new FanError(status,message)};
const hash=keyHash;
const stateRaw=x=>typeof x==='string'?x:'';
const iso=ms=>new Date(ms).toISOString();
function teamKey(s){return String(s||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'').replace(/(?:genclikspor|genclik|gnc|sporkulubu|spor|sk)$/,'')}
function kickoff(m){const s=m?.date;if(typeof s!=='string'||!/^202[67]-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(s))return null;const n=Date.parse(s+'+03:00');return Number.isFinite(n)&&new Date(n+10800000).toISOString().slice(0,16)===s?n:null}
function futureAway(m,now){const k=kickoff(m);return k!==null&&k>now&&m.status==='scheduled'&&teamKey(m.away)==='kayalioglu'&&teamKey(m.home)!=='kayalioglu'}
function matchId(index,id){if(typeof id!=='string'||!idPattern.test(id)||['constructor','prototype'].includes(id)||!index.byId.has(id))fail(400,'Geçerli kayıtlı deplasman maçı seçin.');return index.byId.get(id)}
function plannedMatch(index,id,now){const m=matchId(index,id);if(!futureAway(m,now))fail(400,'Bu karşılaşma planlamaya açık bir deplasman maçı değil.');return m}
function signature(m){return hash(JSON.stringify([m.canonicalId,teamKey(m.home),teamKey(m.away),m.date,String(m.venue||'').trim()]));}
export const travelParticipant=auth=>hash('away-travel-v1:'+auth.key);
const participant=travelParticipant;
export const travelParticipationKey=auth=>TRAVEL_PARTICIPATION_PREFIX+participant(auth);
export const travelPlanKey=id=>TRAVEL_PLAN_PREFIX+hash(id);
const planKeyPattern=/^ks:travel:plan:[a-f0-9]{64}$/;
function planTTL(k,now){return Math.max(1,Math.min(MAX_PLAN_AGE,Math.ceil((k+2*DAY-now)/1000)))}
async function authFan(redis,req){
 const t=fanCookie(req);if(!t)return null;
 const digest=hash(t),sessionKey=prefix+'session:'+digest,s=await redis('GET',sessionKey);
 if(s&&!accountKeyPattern.test(s))return null;
 const key=s||prefix+'member:'+digest;
 const raw=await redis('GET',key);if(!raw)return null;
 let account;try{account=JSON.parse(raw)}catch{return null}
 if(!account||typeof account.id!=='string'||!account.id||(!s&&account.passwordHash))return null;
 return {mode:s?'fan-session':'fan-legacy',key,sessionKey:s?sessionKey:UNUSED};
}
async function authAdmin(redis,req){
 const t=adminCookie(req),key=t?'kayaliogluspor:session:'+hash(t):null;
 if(!key||!await redis('GET',key))fail(401,'Yönetici oturumu gerekli.');
 return {mode:'admin',key,sessionKey:UNUSED};
}
function decode(raw){
 if(!raw)return null;
 if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_BYTES)throw Error('Invalid travel state');
 const p=JSON.parse(raw);
 if(p?.version!==1||typeof p.meetingPoint!=='string'||p.meetingPoint.length>120||typeof p.transportNote!=='string'||p.transportNote.length>240||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(p.meetingAt||'')||!Number.isFinite(p.kickoff)||!Number.isFinite(Date.parse(p.publishedAt))||typeof p.signature!=='string'||!p.rsvps||typeof p.rsvps!=='object'||Array.isArray(p.rsvps)||Object.keys(p.rsvps).length>MAX_RESPONSES||Object.entries(p.rsvps).some(([key,v])=>!/^[a-f0-9]{64}$/.test(key)||!choices.includes(v)))throw Error('Invalid travel state');
 return p;
}
function plain(value,min,max){
 if(typeof value!=='string'||value.length>max+20)fail(400,'Plan metnini kontrol edin.');
 const s=value.normalize('NFC').trim();
 if(s.length<min||s.length>max||/[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(s))fail(400,'Yalnızca düz metin yazın.');
 if(/https?:\/\/|www\.|[^\s@]+@[^\s@]+\.[^\s@]+|(?:\d[\s.+()-]*){10,}|(?:\d{1,3}\.\d{3,}\s*[,;]\s*\d{1,3}\.\d{3,})/iu.test(s))fail(400,'İletişim bilgisi, özel konum veya bağlantı paylaşmayın.');
 if(/(?:\bTL\b|₺|\blira\b|ücret|fiyat|rezervasyon|bilet|garanti|kesinleşti|onaylandı|kapora|iban|ödeme)/iu.test(s))fail(400,'Bu plan ücret, rezervasyon veya taşıma garantisi içeremez.');
 if(/(?:ev adresi|kişisel adres|\bdaire\b|\bapartman\b|\bkonut\b|\bkapı no\b|whatsapp|telefon|iletişim bilgisi)/iu.test(s))fail(400,'Yalnız ortak kullanım alanı ve kişisel olmayan plan notu kullanın.');
 return s;
}
function validatePlan(body,m,now){
 const meetingPoint=plain(body.meetingPoint,3,120),transportNote=plain(body.transportNote??'',0,240);
 const meetingAt=body.meetingAt,k=kickoff(m),time=kickoff({date:meetingAt});
 if(time===null||time<=now||time>=k||time<k-DAY)fail(400,'Buluşma saati gelecekte ve maçtan önceki 24 saat içinde olmalı.');
 if(k-now>88*DAY)fail(400,'Planlama en fazla 88 gün sonraki karşılaşmalar için açılabilir.');
 return {version:1,meetingPoint,transportNote,meetingAt,kickoff:k,signature:signature(m),publishedAt:iso(now)};
}
function publicFixture(m){return {id:m.canonicalId,home:m.home,away:m.away,date:m.date,venue:String(m.venue||'').slice(0,150),status:m.status}}
function publicPlan(p,m,auth,now){
 const match=publicFixture(m);
 const member=auth?.mode?.startsWith('fan-')===true;
 if(!futureAway(m,now)||!p||p.signature!==signature(m))return {match,published:false,plan:null,counts:{yes:0,no:0},myResponse:null,member};
 let yes=0,no=0;for(const value of Object.values(p.rsvps)){if(value==='yes')yes++;if(value==='no')no++}
 const mine=member?p.rsvps[participant(auth)]||null:null;
 return {match,published:true,plan:{meetingPoint:p.meetingPoint,meetingAt:p.meetingAt,transportNote:p.transportNote,publishedAt:p.publishedAt},
 counts:{yes,no},myResponse:mine,member};
}
export const TRAVEL_WRITE=String.raw`-- away-travel CAS
local raw=redis.call('GET',KEYS[1]) or ''
if raw~=ARGV[1] then return 0 end
local account=redis.call('GET',KEYS[2])
if not account then return -1 end
if ARGV[3]=='fan-session' and redis.call('GET',KEYS[3])~=KEYS[2] then return -1 end
if ARGV[3]=='fan-legacy' then
 local m=cjson.decode(account)
 if m.passwordHash and m.passwordHash~=cjson.null and m.passwordHash~='' then return -1 end
end
if (redis.call('GET',KEYS[4]) or '')~=ARGV[4] then return -2 end
if ARGV[3]=='fan-session' or ARGV[3]=='fan-legacy' then
 if redis.call('SISMEMBER',KEYS[5],KEYS[1])==0 and redis.call('SCARD',KEYS[5])>=tonumber(ARGV[6]) then return -3 end
 redis.call('SADD',KEYS[5],KEYS[1])
 local current=redis.call('TTL',KEYS[5])
 if current<tonumber(ARGV[5]) then redis.call('EXPIRE',KEYS[5],tonumber(ARGV[5])) end
end
if ARGV[2]=='' then redis.call('DEL',KEYS[1])
else redis.call('SET',KEYS[1],ARGV[2],'EX',tonumber(ARGV[5])) end
return 1`;
export const TRAVEL_CLEANUP=String.raw`-- away-travel deletion cleanup
if redis.call('EXISTS',KEYS[2])==1 then return -1 end
if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return 0 end
if ARGV[1]~='' then redis.call('SET',KEYS[1],ARGV[2],'KEEPTTL') end
return 1`;
async function mutate(redis,auth,contentRaw,m,now,fn){
 const key=travelPlanKey(m.canonicalId);
 for(let attempt=0;attempt<5;attempt++){
  const raw=stateRaw(await redis('GET',key)),plan=decode(raw);
  const nextPlan=fn(plan),next=nextPlan===null?'':JSON.stringify(nextPlan);
  if(Buffer.byteLength(next)>MAX_BYTES)fail(429,'Deplasman alanı kayıt kapasitesine ulaştı.');
  const ttl=planTTL(kickoff(m),now),indexKey=auth.mode.startsWith('fan-')?travelParticipationKey(auth):UNUSED;
  const written=Number(await redis('EVAL',TRAVEL_WRITE,5,key,auth.key,auth.sessionKey,CONTENT,indexKey,raw,next,auth.mode,contentRaw,String(ttl),String(MAX_PLANS)));
  if(written===1)return publicPlan(nextPlan,m,auth,now);
  if(written===-1)fail(401,'Oturum sona erdi. Yeniden giriş yapın.');
  if(written===-2)fail(409,'Maç bilgileri değişti. Yenileyip tekrar deneyin.');
  if(written===-3)fail(429,'Katılım yanıtı kapasitesine ulaşıldı.');
 }
 fail(409,'Başka bir işlem kaydedildi. Lütfen tekrar deneyin.');
}
// Server-only fallback cleanup, invoked after successful account deletion with former auth.key.
// All individual records also expire 48h after their match (90 days maximum).
export async function deleteTravelParticipation({redis,auth}){
 if(!accountKeyPattern.test(auth?.key||''))throw Error('Invalid account cleanup key');
 const id=participant(auth),indexKey=travelParticipationKey(auth);
 if(await redis('GET',auth.key))throw Error('Cannot clean an existing account');
 const keys=await redis('SMEMBERS',indexKey);
 if(!Array.isArray(keys)||keys.length>MAX_PLANS||keys.some(k=>!planKeyPattern.test(k)))throw Error('Invalid travel participation index');
 for(const key of keys){
  let done=false;
  for(let attempt=0;attempt<5;attempt++){
   const raw=stateRaw(await redis('GET',key));if(!raw){done=true;break}
   const plan=decode(raw);if(!Object.hasOwn(plan.rsvps,id)){done=true;break}
   delete plan.rsvps[id];const next=JSON.stringify(plan);
   const n=Number(await redis('EVAL',TRAVEL_CLEANUP,2,key,auth.key,raw,next));
   if(n===1){done=true;break}
   if(n===-1)throw Error('Cannot clean an existing account');
  }
  if(!done)throw Error('Travel cleanup retry limit');
 }
 await redis('DEL',indexKey);
 return {ok:true};
}
function sameOrigin(req){try{const u=new URL(req.headers?.origin);return u.protocol==='https:'&&u.host===req.headers.host}catch{return false}}
export function travelHandler({redis,now=Date.now}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
  const send=(status,value)=>res.status(status).json(value);
  try{
   if(req.method!=='GET'&&req.method!=='POST')return send(405,{error:'İşlem desteklenmiyor.'});
   if(req.method==='POST'&&!sameOrigin(req))return send(403,{error:'Geçersiz kaynak.'});
   const body=req.method==='POST'?req.body:null;
   if(req.method==='POST'&&(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>2000))return send(400,{error:'Geçersiz istek.'});
   const t=now(),contentRaw=stateRaw(await redis('GET',CONTENT));
   const content=contentRaw?JSON.parse(contentRaw):{};
   const index=fixtureIndex(content.matches,fallbackFixtures);
   if(req.method==='GET'){
    const admin=req.query?.view==='admin',auth=admin?await authAdmin(redis,req):await authFan(redis,req);
    const m=plannedMatch(index,req.query?.match,t);
    const plan=decode(stateRaw(await redis('GET',travelPlanKey(m.canonicalId))));
    return send(200,publicPlan(plan,m,auth,t));
   }
   const action=body.action;
   if(action==='publish'||action==='unpublish'){
    const auth=await authAdmin(redis,req),m=plannedMatch(index,body.match,t);
    await rateLimit(redis,'ks:travel:rate:admin:'+hash(auth.key),30,900);
    if(action==='unpublish')return send(200,await mutate(redis,auth,contentRaw,m,t,()=>null));
    const plan=validatePlan(body,m,t);
    return send(200,await mutate(redis,auth,contentRaw,m,t,old=>{
      const identical=old&&old.signature===plan.signature&&old.meetingAt===plan.meetingAt&&old.meetingPoint===plan.meetingPoint&&old.transportNote===plan.transportNote;
      return {...plan,rsvps:identical?old.rsvps:{}};
    }));
   }
   if(action==='rsvp'){
    const auth=await authFan(redis,req);if(!auth)fail(401,'Önce taraftar hesabınızla giriş yapın.');
    const m=plannedMatch(index,body.match,t);
    if(!choices.includes(body.choice))fail(400,'Katılım yanıtını kontrol edin.');
    await rateLimit(redis,'ks:travel:rate:member:'+participant(auth),20,900);
    return send(200,await mutate(redis,auth,contentRaw,m,t,p=>{
      if(!p||p.signature!==signature(m))fail(409,'Bu maç için yayımlanmış güncel plan yok.');
      // Close RSVP at the public meeting time, not just kickoff; do not fabricate availability.
      if((kickoff({date:p.meetingAt})||0)<=t)fail(409,'Buluşma saati geçti; katılım yanıtları kapandı.');
      const pid=participant(auth);
      if(!Object.hasOwn(p.rsvps,pid)&&Object.keys(p.rsvps).length>=MAX_RESPONSES)fail(429,'Katılım yanıtı kapasitesi dolu.');
      p.rsvps[pid]=body.choice;
      return p;
    }));
   }
   return send(400,{error:'Geçersiz işlem.'});
  }catch(e){if(e instanceof FanError)return send(e.status,{error:e.message});return send(503,{error:'Deplasman servisi şu anda kullanılamıyor.'});}
 };
}
