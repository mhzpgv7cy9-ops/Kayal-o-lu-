import {createTvRemoteService,TV_REMOTE_ACTIONS,TvRemoteError} from '../lib/cast-tv-remote.js';
import {createCastRoomService,CastRoomError} from '../lib/cast-room.js';
import {CAST_PEER_ACTIONS,createCastPeerService} from '../lib/cast-peer.js';
import {createCastTurnService} from '../lib/cast-turn.js';
import {validateCastSponsor,CAST_SPONSOR_TTL,CAST_ARCHIVE_LIMIT,CAST_ARCHIVE_KEY,CAST_ARCHIVE_HIDDEN,sponsorArchiveName,sponsorArchiveRows} from '../lib/cast-sponsor.js';
import {validateReceipt,validOrderRef,RECEIPT_TTL} from '../lib/store-receipt.js';
import {initializeStore,orderLines,CATALOG_VERSION} from '../public/store-core.js';
import {sanitizeAppearance} from '../public/appearance.js';
import {orderNotice} from './push.js';
import {randomBytes,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
import {blank,sanitize} from '../lib/model.js';
const KEY='kayaliogluspor:content:v1';
const hash=v=>createHash('sha256').update(v).digest('hex');
const tokenKey=t=>'kayaliogluspor:session:'+hash(t);
const redisUrl=()=>process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL;
const redisToken=()=>process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
const configured=()=>Boolean(redisUrl()&&redisToken());
const validHash=()=>/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(process.env.ADMIN_PASSWORD_HASH||'');
const validPassword=()=>typeof process.env.ADMIN_PASSWORD==='string'&&process.env.ADMIN_PASSWORD.length>=16&&process.env.ADMIN_PASSWORD.length<=200;
const authConfigured=()=>configured()&&(validHash()||validPassword());
async function redis(...cmd){
 const res=await fetch(redisUrl(),{method:'POST',headers:{Authorization:'Bearer '+redisToken(),'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});
 if(!res.ok)throw Error('Storage unavailable');
 const j=await res.json();if(j.error)throw Error('Storage unavailable');return j.result
}
const castRooms=createCastRoomService({redis});
const tvRemote=createTvRemoteService({redis});
const castPeers=createCastPeerService({redis});
const castTurn=createCastTurnService({authorize:(owner,body)=>castRooms.authorizeRelay(owner,body),redis});
const cookie=req=>(req.headers.cookie||'').match(/(?:^|;\s*)ks_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const setCookie=(res,t,max)=>res.setHeader('Set-Cookie','ks_session='+t+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+max);
function sameOrigin(req){try{return new URL(req.headers.origin).host===req.headers.host&&new URL(req.headers.origin).protocol==='https:'}catch{return false}}
function passwordOk(v){if(typeof v!=='string'||v.length>200)return false;if(validHash()){const [salt,key]=process.env.ADMIN_PASSWORD_HASH.split(':');return timingSafeEqual(scryptSync(v,salt,64),Buffer.from(key,'hex'))}if(!validPassword())return false;return timingSafeEqual(Buffer.from(hash(v),'hex'),Buffer.from(hash(process.env.ADMIN_PASSWORD),'hex'))}
async function current(){const raw=await redis('GET',KEY);return initializeStore(raw?JSON.parse(raw):blank())}
function audioType(b){if(b.length<12)return null;if(b.toString('ascii',0,3)==='ID3')return 'audio/mpeg';if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WAVE')return 'audio/wav';if(b.toString('ascii',4,8)==='ftyp')return 'audio/mp4';if(b.toString('ascii',0,4)==='OggS')return 'audio/ogg';if(b.toString('ascii',0,4)==='fLaC')return 'audio/flac';if(b[0]===255&&(b[1]&246)===240)return 'audio/aac';if(b[0]===255&&(b[1]&224)===224)return 'audio/mpeg';return null}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(s,v)=>res.status(s).json(v);
 const action=typeof req.query?.action==='string'?req.query.action:'';
 try{
  if(action==='castRead'){
   res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');
   if(req.method!=='GET')return send(405,{error:'Yayın odası okuma bağlantısı salt okunurdur.'});
   if(!configured())return send(503,{error:'Yayın odası altyapısı kullanılamıyor.'});
   return send(200,await castRooms.read(req.query?.room));
  }
  if(req.method==='GET'&&action==='audio'){
   const id=req.query?.id;if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)||!configured())return send(404,{error:'Ses bulunamadı.'});
   let raw=await redis('GET','kayaliogluspor:audio:'+id);if(!raw){const n=Number(await redis('GET','kayaliogluspor:audio-count:'+id));if(!Number.isInteger(n)||n<1||n>32)return send(404,{error:'Ses bulunamadı.'});const parts=await Promise.all(Array.from({length:n},(_,i)=>redis('GET','kayaliogluspor:audio-part:'+id+':'+i)));if(parts.some(p=>!p))return send(404,{error:'Ses bulunamadı.'});raw=parts.join('')}
   const b=Buffer.from(raw,'base64');res.setHeader('Content-Type',audioType(b)||'audio/mpeg');res.setHeader('Cache-Control','public, max-age=31536000, immutable');res.setHeader('Accept-Ranges','bytes');const range=req.headers.range;
   if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);let start=m&&m[1]?Number(m[1]):0,end=m&&m[2]?Math.min(Number(m[2]),b.length-1):b.length-1;if(m&&!m[1]&&m[2]){start=Math.max(0,b.length-Number(m[2]));end=b.length-1}if(!m||start>end||start>=b.length){res.setHeader('Content-Range','bytes */'+b.length);return res.status(416).end()}res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+b.length);res.setHeader('Content-Length',end-start+1);return res.status(206).send(b.subarray(start,end+1))}
   res.setHeader('Content-Length',b.length);return res.status(200).send(b)
  }
  if(req.method==='GET'&&action==='image'){
   const id=req.query?.id;if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)||!configured())return send(404,{error:'Görsel bulunamadı.'});
   const raw=await redis('GET','kayaliogluspor:image:'+id);if(!raw)return send(404,{error:'Görsel bulunamadı.'});
   const {type,base64,temporary}=JSON.parse(raw);res.setHeader('Content-Type',type);res.setHeader('Cache-Control',temporary?'public, max-age=300':'public, max-age=31536000, immutable');return res.status(200).send(Buffer.from(base64,'base64'))
  }
  if(req.method==='GET'&&action===''){if(req.query?.public==='1')res.setHeader('Cache-Control','public, max-age=0, s-maxage=5, stale-while-revalidate=5');return configured()?send(200,{data:await current(),configured:authConfigured()}):send(200,{data:blank(),configured:false})}
  if(req.method==='POST'&&(action==='order'||action==='orderCheckout')){
   if(!configured()||!sameOrigin(req))return send(403,{error:'Geçersiz istek.'});
   const {name,phone,address,reference}=req.body||{};const checkout=action==='orderCheckout';
   let receipt=null;if(checkout){if(!validOrderRef(reference))return send(400,{error:'Sipariş numarası geçersiz.'});try{receipt=validateReceipt(req.body?.receipt)}catch(e){return send(400,{error:e.message})}}
   if(typeof name!=='string'||name.trim().length<2||name.length>100||typeof phone!=='string'||!/^[+0-9 ()-]{10,25}$/.test(phone)||typeof address!=='string'||address.trim().length<12||address.length>500)return send(400,{error:'Sipariş bilgilerini kontrol edin.'});
   let order;try{order=orderLines(req.body,(await current()).store)}catch(e){return send(400,{error:e.message})}
   const rate='ks:order:rate:'+hash(String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0]);const n=await redis('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],3600) end; return n",1,rate);if(n>10)return send(429,{error:'Daha sonra tekrar deneyin.'});
   const id=checkout?reference:'KS-'+randomBytes(8).toString('hex').toUpperCase();const row={id,product:order.items.map(i=>i.product+' ('+i.size+' × '+i.quantity+')').join(' + '),size:order.items.length===1?order.items[0].size:'Karışık',quantity:order.quantity,items:order.items,total:order.total,name:name.trim(),phone,address:address.trim(),created:new Date().toISOString(),status:checkout?'Dekont alındı · Ödeme onayı bekliyor':'Onay bekliyor'};
   if(checkout){row.hasReceipt=true;row.receiptExpiresAt=new Date(Date.now()+RECEIPT_TTL*1000).toISOString();
    const digest=hash(JSON.stringify([row.name,row.phone,row.address,order.items,receipt]));const result=await redis('EVAL',"local prior=redis.call('GET',KEYS[1]); if prior then if prior==ARGV[1] then return 2 else return 0 end end; redis.call('SET',KEYS[1],ARGV[1],'EX',ARGV[4]); redis.call('SET',KEYS[2],ARGV[2],'EX',ARGV[4]); redis.call('LPUSH',KEYS[3],ARGV[3]); return 1",3,'ks:store:checkout:'+id,'ks:store:receipt:'+id,'ks:store:orders',digest,JSON.stringify(receipt),JSON.stringify(row),String(RECEIPT_TTL));
    if(result===0)return send(409,{error:'Bu sipariş numarası farklı bir işlem için kullanılmış. Sepeti yeniden açın.'});
    if(result!==1&&result!==2)throw Error('Storage unavailable');
    if(result===1)try{await orderNotice(id,row.total,true)}catch{}
    return send(200,{id,total:row.total,items:order.items,receiptReceived:true});
   }
   await redis('LPUSH','ks:store:orders',JSON.stringify(row));try{await orderNotice(id,row.total)}catch{}return send(200,{id,total:row.total,items:order.items})
  }
  if(!authConfigured())return send(503,{error:'Yönetim altyapısı henüz kurulmadı.'});
  if(req.method==='GET'&&action==='session'){const t=cookie(req);return send(200,{authenticated:!!(t&&await redis('GET',tokenKey(t)))})}
  if(req.method!=='POST')return send(405,{error:'İşlem desteklenmiyor.'});
  if(!sameOrigin(req))return send(403,{error:'Geçersiz kaynak.'});
  if(action==='login'){
   const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim();
   const rate='kayaliogluspor:rate:'+hash(ip);
   const count=await redis('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],900) end; return n",1,rate);
   if(count>8)return send(429,{error:'Çok fazla deneme. 15 dakika sonra tekrar dene.'});
   if(!passwordOk(req.body?.password))return send(401,{error:'Parola hatalı.'});
   const old=cookie(req);if(old)await redis('DEL',tokenKey(old));
   const t=randomBytes(32).toString('hex');await redis('SET',tokenKey(t),'1','EX',28800);await redis('DEL',rate);setCookie(res,t,28800);return send(200,{authenticated:true})
  }
  const t=cookie(req);if(!t||!await redis('GET',tokenKey(t)))return send(401,{error:'Oturum açmalısın.'});
  if(TV_REMOTE_ACTIONS.includes(action)){res.setHeader('Cache-Control','private, no-store');return send(200,await tvRemote(hash(t),action,req.body));}
  if(action==='castSponsorArchiveList'){
   return send(200,{rows:sponsorArchiveRows(await redis('HVALS',CAST_ARCHIVE_KEY)),hidden:(await redis('SMEMBERS',CAST_ARCHIVE_HIDDEN))||[]});
  }
  if(action==='castSponsorArchiveUpload'){
   let image;try{image=validateCastSponsor(req.body)}catch(e){return send(400,{error:e.message})}
   const sourceId=typeof req.body?.sourceId==='string'?req.body.sourceId:'';
   if(sourceId&&!(await current()).sponsors.some(v=>v.id===sourceId))return send(400,{error:'Kulüp sponsor kaydı bulunamadı.'});
   const rate='ks:cast:sponsor-rate:'+hash(t),n=await redis('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],3600) end; return n",1,rate);
   if(n>20)return send(429,{error:'Saatlik yayın görseli yükleme sınırı doldu.'});
   const id=hash('cast-sponsor-archive-v1:'+image.type+':'+image.base64+':'+sourceId),row={id,name:sponsorArchiveName(req.body?.name),sourceId,created:Date.now()};
   const result=await redis('EVAL',"local prior=redis.call('HGET',KEYS[1],ARGV[1]); if prior then return prior end; if redis.call('HLEN',KEYS[1])>=tonumber(ARGV[4]) then return false end; redis.call('SET',KEYS[2],ARGV[2]); redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]); if ARGV[5]~='' then redis.call('SREM',KEYS[3],ARGV[5]) end; return ARGV[3]",3,CAST_ARCHIVE_KEY,'kayaliogluspor:image:'+id,CAST_ARCHIVE_HIDDEN,id,JSON.stringify({...image,temporary:true,castArchive:true}),JSON.stringify(row),String(CAST_ARCHIVE_LIMIT),sourceId);
   if(!result)return send(409,{error:'Sponsor arşivi dolu. Kullanmadığın bir logoyu sil.'});return send(200,{row:JSON.parse(result)});
  }
  if(action==='castSponsorArchiveDelete'){
   const id=String(req.body?.id||''),sourceId=String(req.body?.sourceId||'');
   if(id&&/^[a-f0-9]{64}$/.test(id)){
    await redis('EVAL',"local raw=redis.call('HGET',KEYS[1],ARGV[1]); if not raw then return 0 end; local row=cjson.decode(raw); if row.sourceId and row.sourceId~='' then redis.call('SADD',KEYS[3],row.sourceId) end; redis.call('HDEL',KEYS[1],ARGV[1]); redis.call('DEL',KEYS[2]); return 1",3,CAST_ARCHIVE_KEY,'kayaliogluspor:image:'+id,CAST_ARCHIVE_HIDDEN,id);
   }else if(sourceId&&(await current()).sponsors.some(v=>v.id===sourceId)){await redis('SADD',CAST_ARCHIVE_HIDDEN,sourceId)}else return send(400,{error:'Sponsor kaydı geçersiz.'});
   return send(200,{ok:true});
  }
  if(action==='castSponsorUpload'){
   let image;try{image=validateCastSponsor(req.body)}catch(e){return send(400,{error:e.message})}
   const rate='ks:cast:sponsor-rate:'+hash(t),n=await redis('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],3600) end; return n",1,rate);
   if(n>20)return send(429,{error:'Saatlik yayın görseli yükleme sınırı doldu.'});
   const id=randomBytes(32).toString('hex');
   await redis('SET','kayaliogluspor:image:'+id,JSON.stringify({...image,temporary:true}),'EX',CAST_SPONSOR_TTL);
   return send(200,{id,expiresAt:Date.now()+CAST_SPONSOR_TTL*1000});
  }
  if(action==='castSlots'){res.setHeader('Cache-Control','private, no-store');return send(200,await castRooms.slots(hash(t),req.body));}
  if(action==='castTurn'){res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');return send(200,await castTurn(hash(t),req.body));}
  if(CAST_PEER_ACTIONS.includes(action)){
   res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');
   return send(200,await castPeers.signal(hash(t),action,req.body));
  }
  if(['castCreate','castUpdate','castClose','castJoin','castLeave'].includes(action)){
   res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');
   const owner=hash(t);
   const result=action==='castCreate'?await castRooms.create(owner,req.body):action==='castUpdate'?await castRooms.update(owner,req.body):action==='castJoin'?await castRooms.join(owner,req.body):action==='castLeave'?await castRooms.leave(owner,req.body):await castRooms.close(owner,req.body);
   return send(200,result);
  }
  if(action==='fanMembers'){const cursor=String(req.body?.cursor||'0');if(!/^\d{1,24}$/.test(cursor))return send(400,{error:'Geçersiz sayfa.'});const phase=req.body?.phase==='legacy'?'legacy':'account';const result=await redis('SCAN',cursor,'MATCH',phase==='legacy'?'ks:fan:member:*':'ks:fan:account:*','COUNT',100);const keys=result[1];const rows=keys.length?await redis('MGET',...keys):[];const members=rows.filter(Boolean).map(x=>JSON.parse(x)).filter(m=>m.id).map(m=>({id:m.id,fullName:m.fullName||'',name:m.name||'',joined:m.joined||'',secured:!!m.passwordHash}));return send(200,{members,cursor:String(result[0]),phase})}
  if(action==='orders'){const rows=await redis('LRANGE','ks:store:orders',0,199);return send(200,{orders:rows.map(x=>JSON.parse(x))})}
  if(action==='orderReceipt'){const id=req.body?.id;if(!validOrderRef(id))return send(400,{error:'Geçersiz sipariş.'});const raw=await redis('GET','ks:store:receipt:'+id);if(!raw)return send(404,{error:'Dekont bulunamadı veya saklama süresi doldu.'});return send(200,{receipt:JSON.parse(raw)})}
  if(action==='logout'){
   const owner=hash(t),remember=(req.headers.cookie||'').match(/(?:^|;\s*)ks_yt_remember=([a-f0-9]{64})(?:;|$)/)?.[1];
   // End this admin session first, and remove its associated YouTube credential.
   await redis('DEL',tokenKey(t),'ks:yt:token:'+owner,'ks:yt:active:'+owner,'ks:yt:result:'+owner);
   if(remember){const key='ks:yt:remember:'+hash(remember),bound=await redis('GET',key);if(typeof bound==='string'&&/^[a-f0-9]{64}$/.test(bound))await redis('EVAL',"-- ks-yt-forget\nif redis.call('GET',KEYS[1])~=ARGV[1] or (ARGV[1]~=ARGV[2] and redis.call('GET',KEYS[2])) then return 0 end;redis.call('DEL',KEYS[1],KEYS[3],KEYS[4]);return 1",4,key,'kayaliogluspor:session:'+bound,'ks:yt:token:'+bound,'ks:yt:active:'+bound,bound,owner)}
   res.setHeader('Set-Cookie',['ks_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0','ks_yt_remember=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0']);return send(200,{ok:true})
  }
  if(action==='uploadAudioPart'){
   const {id,index,total,base64}=req.body||{};if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!Number.isInteger(index)||!Number.isInteger(total)||total<1||total>32||index<0||index>=total||typeof base64!=='string'||base64.length>480000||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return send(400,{error:'Geçersiz ses parçası.'});
   const key='kayaliogluspor:audio-part:'+hash(id)+':'+index;await redis('SET',key,base64,'EX',86400);return send(200,{ok:true})
  }
  if(action==='finishAudio'){
   const {id,total}=req.body||{};if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!Number.isInteger(total)||total<1||total>32)return send(400,{error:'Geçersiz ses.'});const digest=hash(id);const keys=Array.from({length:total},(_,i)=>'kayaliogluspor:audio-part:'+digest+':'+i);const parts=await Promise.all(keys.map(k=>redis('GET',k)));if(parts.some(p=>!p))return send(400,{error:'Eksik ses parçası.'});const b=Buffer.from(parts.join(''),'base64');if(b.length>10000000||!audioType(b))return send(400,{error:'Desteklenen bir ses dosyası gerekli (MP3, M4A, WAV, AAC, OGG, FLAC).'});await Promise.all(keys.map(k=>redis('PERSIST',k)));await redis('SET','kayaliogluspor:audio-count:'+digest,String(total));return send(200,{id:digest})
  }
  if(action==='uploadAudio'){
   const {base64}=req.body||{};if(typeof base64!=='string'||base64.length>4000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return send(400,{error:'MP3 en fazla 3 MB olabilir.'});
   const b=Buffer.from(base64,'base64');if(b.length<4||b.length>3000000||!(b.toString('ascii',0,3)==='ID3'||(b[0]===255&&(b[1]&224)===224)))return send(400,{error:'Geçerli MP3 gerekli.'});
   const id=hash(base64);await redis('SET','kayaliogluspor:audio:'+id,base64);return send(200,{id})
  }
  if(action==='upload'){
   const {type,base64}=req.body||{};if(!['image/jpeg','image/png','image/webp'].includes(type)||typeof base64!=='string'||base64.length>1400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return send(400,{error:'Geçersiz görsel veya dosya çok büyük.'});
   const b=Buffer.from(base64,'base64');const valid=type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:type==='image/png'?b.subarray(0,8).toString('hex')==='89504e470d0a1a0a':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';if(!valid||b.length>1000000)return send(400,{error:'Geçersiz görsel.'});
   const id=hash(type+base64);await redis('SET','kayaliogluspor:image:'+id,JSON.stringify({type,base64}));return send(200,{id})
  }
  if(action==='save'){
   if(JSON.stringify(req.body||{}).length>750000)return send(413,{error:'Veri çok büyük.'});
   const incoming=req.body?.data;let candidate=incoming;
   if(Array.isArray(incoming?.magazine)&&incoming.magazine.some(row=>row&&typeof row==='object'&&(!Object.hasOwn(row,'pageImages')||!Object.hasOwn(row,'pdf')))){
    const previous=await current(),prior=new Map((previous.magazine||[]).map(r=>[r.id,r]));
    candidate={...incoming,magazine:incoming.magazine.map(row=>{if(!row||typeof row!=='object')return row;const old=prior.get(row.id);if(!old)return row;return {...row,...(!Object.hasOwn(row,'pageImages')?{pageImages:old.pageImages??''}:{}),...(!Object.hasOwn(row,'pdf')?{pdf:old.pdf??''}:{})}})}
   }
   if(Array.isArray(candidate?.matches)&&candidate.matches.some(row=>row&&typeof row==='object'&&!Object.hasOwn(row,'weatherForecast'))){
    const old=await current(),prior=new Map((old.matches||[]).map(m=>[m.id,m.weatherForecast]));
    candidate={...candidate,matches:candidate.matches.map(row=>row&&typeof row==='object'&&!Object.hasOwn(row,'weatherForecast')&&prior.has(row.id)?{...row,weatherForecast:prior.get(row.id)??''}:row)};
   }
   if(candidate?.storeCatalogVersion!==CATALOG_VERSION){
    const old=await current(),byId=new Map((old.store||[]).map(r=>[r.id,r]));
    const rows=Array.isArray(candidate?.store)?candidate.store:[];
    const preserved=rows.map(r=>({...r,category:r.category??byId.get(r.id)?.category??'',sizes:r.sizes??byId.get(r.id)?.sizes??''}));
    // Old app versions could not deliberately remove the newly introduced kit records.
    const ids=new Set(preserved.map(r=>r.id));candidate={...candidate,storeCatalogVersion:CATALOG_VERSION,store:[...preserved,...old.store.filter(r=>r.id.startsWith('store-forma-')&&!ids.has(r.id))]};
   }
   if(Array.isArray(candidate?.store)&&candidate.store.some(r=>!Object.hasOwn(r,'category')||!Object.hasOwn(r,'sizes'))){
    const byId=new Map((await current()).store.map(r=>[r.id,r]));
    candidate={...candidate,store:candidate.store.map(r=>({...r,category:r.category??byId.get(r.id)?.category??'',sizes:r.sizes??byId.get(r.id)?.sizes??''}))};
   }
   if(!Object.hasOwn(candidate||{},'academy'))candidate={...candidate,academy:(await current()).academy||[]};
   let next;try{next=sanitize(candidate)}catch(e){return send(400,{error:e.message})}
   // Preserve appearance when an older installed app saves content without the new setting.
   if(!Object.hasOwn(req.body?.data||{},'appearance'))next.appearance=sanitizeAppearance((await current()).appearance);
   const previous=next.version;next.version++;
   const script="local raw=redis.call('GET',KEYS[1]); local version=0; if raw then version=cjson.decode(raw).version end; if version~=tonumber(ARGV[1]) then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return 1";
   if(!await redis('EVAL',script,1,KEY,String(previous),JSON.stringify(next)))return send(409,{error:'Başka bir yönetici veriyi değiştirdi. Yenile ve tekrar dene.'});
   return send(200,{data:next})
  }
  return send(404,{error:'İşlem bulunamadı.'})
 }catch(e){if(e instanceof CastRoomError||e instanceof TvRemoteError)return send(e.status,{error:e.message});res.setHeader('Cache-Control','no-store');return send(503,{error:'Sunucuya ulaşılamadı. Daha sonra tekrar dene.'})}
}
