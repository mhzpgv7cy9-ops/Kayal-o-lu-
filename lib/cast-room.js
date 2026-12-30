// Read-only, ephemeral graphics capabilities for the separate KayalıCast camera.
// Room tokens authorize graphics reads ONLY; no camera, audio, stream key, club data mutation or PII.
import {randomBytes,createHash} from 'node:crypto';
import {configuredClubOrigin,LEGACY_CLUB_ORIGIN} from './club-origin.js';
export const CAST_TTL_SECONDS=4*60*60;
const ROOM=/^[a-f0-9]{32}$/;
const SESSION=/^[a-f0-9]{64}$/;
const ID=/^[A-Za-z0-9-]{1,80}$/;
const COLOR=/^#[a-f0-9]{6}$/i;
const cameraSlot=value=>{if(value===undefined)return 1;if(!Number.isInteger(value)||value<1||value>4)throw new CastRoomError(400,'Kamera numarası 1–4 olmalıdır.');return value};
const maxBytes=24000, maxSeconds=180*60, maxEventMs=10000;
const hash=value=>createHash('sha256').update(value).digest('hex');
const roomKey=room=>'ks:cast:room:'+hash(room);
const sessionKey=owner=>'kayaliogluspor:session:'+owner;
const rateKey=(owner,op)=>'ks:cast:rate:'+op+':'+owner;
export class CastRoomError extends Error{
 constructor(status,message){super(message);this.status=status;}
}
const bad=message=>{throw new CastRoomError(400,message||'Yayın grafiği bilgilerini kontrol edin.')};
const gone=()=>{throw new CastRoomError(404,'Yayın odası bulunamadı veya süresi doldu.')};
function bodyObject(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Buffer.byteLength(JSON.stringify(value),'utf8')>maxBytes)bad('Yayın grafiği verisi geçersiz veya çok büyük.');
}
function text(value,length,{required=false,lines=false,defaultValue=''}={}){
 if(value===undefined||value===null)value=defaultValue;
 if(typeof value!=='string'||value.length>length)bad('Yayın metni geçersiz veya çok uzun.');
 const s=value.normalize('NFC').trim();
 if(required&&!s)bad('Takım ve maç bilgileri gerekli.');
 if(/[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(s)||!lines&&/[\r\n\t]/.test(s))bad('Yalnızca düz yayın metni kullanın.');
 return s;
}
function boolean(value,defaultValue){if(value===undefined)return defaultValue;if(typeof value!=='boolean')bad();return value}
function enumOf(value,list,defaultValue){if(value===undefined||value===null)return defaultValue;if(!list.includes(value))bad();return value}
function integer(value,min,max,defaultValue){if(value===undefined)return defaultValue;if(!Number.isSafeInteger(value)||value<min||value>max)bad();return value}
function color(value,defaultValue){if(value===undefined)return defaultValue;if(typeof value!=='string'||!COLOR.test(value))bad('Forma rengi geçersiz.');return value.toLowerCase()}
function score(value){return value===null||value===undefined?null:integer(value,0,99)}
function imageURL(value){
 const s=text(value,1200);if(!s)return '';
 // Allow club-hosted immutable uploads/static graphics, and explicitly public HTTPS sponsor images.
 if(/^\/(?:media|crests)\/[A-Za-z0-9_./-]{1,180}$/.test(s)&&!s.includes('..')&&!s.includes('//'))return s;
 if(/^\/api\/club\?action=image&id=[a-f0-9]{64}$/.test(s))return s;
 let u;try{u=new URL(s)}catch{bad('Sponsor görseli geçersiz.')}
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||!u.hostname.includes('.')||!/[a-z]/i.test(u.hostname)||/(?:^|\.)(localhost|local|internal|test)$/i.test(u.hostname)||u.hostname.startsWith('[')||[...u.searchParams.keys()].some(k=>/(?:token|secret|password|credential|auth|signature|session|(?:^|[-_])key(?:$|[-_])|x-amz)/i.test(k)))bad('Yalnızca herkese açık HTTPS sponsor görseli kullanın.');
 return u.href;
}
function roomCrest(value){
 if(!value)return '';const v=text(value,1200);let u;const origin=configuredClubOrigin()||LEGACY_CLUB_ORIGIN;try{u=new URL(v,origin)}catch{return ''}
 if(u.origin!==origin&&u.origin!==LEGACY_CLUB_ORIGIN)return '';
 if(u.pathname==='/club-logo.png'||/^\/(?:crests|media)\/[A-Za-z0-9_.-]+$/.test(u.pathname))return u.pathname;
 if(u.pathname==='/api/club'&&u.searchParams.get('action')==='image'&&/^[a-f0-9]{64}$/.test(u.searchParams.get('id')||''))return u.pathname+'?action=image&id='+u.searchParams.get('id');
 return '';
}
function matchState(value){
 if(value===null||value===undefined)return null;
 bodyObject(value);
 if(typeof value.id!=='string'||!ID.test(value.id))bad('Maç kimliği geçersiz.');
 const minute=typeof value.minute==='number'?String(integer(value.minute,0,180)):value.minute;
 return {id:value.id,home:text(value.home,120,{required:true}),away:text(value.away,120,{required:true}),
  homeScore:score(value.homeScore),awayScore:score(value.awayScore),minute:text(minute,100),status:enumOf(value.status,['scheduled','live','finished'],'scheduled'),
  lineup:text(value.lineup,5000,{lines:true}),substitutes:text(value.substitutes,5000,{lines:true}),...(value.homeLineup===undefined?{}:{homeLineup:text(value.homeLineup,1200,{lines:true})}),...(value.homeSubstitutes===undefined?{}:{homeSubstitutes:text(value.homeSubstitutes,2400,{lines:true})}),...(value.awayLineup===undefined?{}:{awayLineup:text(value.awayLineup,1200,{lines:true})}),...(value.awaySubstitutes===undefined?{}:{awaySubstitutes:text(value.awaySubstitutes,2400,{lines:true})})};
}
function sanitizeNewsTicker(value,now){
 if(value===undefined||value===null)return {items:[],startedAt:0};
 bodyObject(value);if(!Array.isArray(value.items)||value.items.length>8)bad('En fazla 8 haber kullanılabilir.');
 const items=value.items.map(s=>text(s,180,{required:true}));
 const startedAt=items.length?(Number.isSafeInteger(value.startedAt)&&value.startedAt>0?Math.min(now,value.startedAt):now):0;
 return {items,startedAt};
}
// Only explicit public fields are returned; client updatedAt, auth tokens, keys or arbitrary metadata are ignored.
export function sanitizeCastState(value,now=Date.now()){
 bodyObject(value);
 if(!Number.isSafeInteger(now)||now<=0)throw Error('Invalid server clock');
 const incoming=value.eventUntil??0;
 if(!Number.isSafeInteger(incoming)||incoming<0)bad('Olay süresi geçersiz.');
 const eventUntil=incoming>now?Math.min(incoming,now+maxEventMs):0;
 const history=value.events===undefined?[]:value.events;
 if(!Array.isArray(history)||history.length>30)bad('Maç olayları geçersiz.');
 const events=history.map(e=>{if(!e||typeof e!=='object')bad();return {minute:text(e.minute,20),label:text(e.label,200,{required:true}),side:enumOf(e.side,['','home','away'],'')}});
 const scene=enumOf(value.scene,['camera','ready','lineup','half','sponsor','end'],'camera');
 const lineupStartedAt=scene==='lineup'?(Number.isSafeInteger(value.lineupStartedAt)&&value.lineupStartedAt>0?Math.max(1,Math.min(now,Math.max(now-60000,value.lineupStartedAt))):now):0;
 const lineupCloseAt=scene==='lineup'&&Number.isSafeInteger(value.lineupCloseAt)&&value.lineupCloseAt>=lineupStartedAt&&value.lineupCloseAt>0?Math.min(now,value.lineupCloseAt):0;
 const rawRotation=value.sponsorRotation??[];if(!Array.isArray(rawRotation)||rawRotation.length>30)bad('Sponsor dönüşümü geçersiz.');
 const sponsorRotation=rawRotation.map(r=>{if(!r||typeof r!=='object')bad();const image=imageURL(r.image);if(!/^\/api\/club\?action=image&id=[a-f0-9]{64}$/.test(image)&&!/^\/(?:media|crests)\//.test(image))bad('Yalnızca kulübün güvenli sponsor görseli.');return {image,name:text(r.name,100)}});
 const rawShowcase=value.showcaseImages??[];if(!Array.isArray(rawShowcase)||rawShowcase.length>20)bad('Tanıtım listesi geçersiz.');
 const showcaseImages=rawShowcase.map(r=>{if(!r||typeof r!=='object')bad();const image=imageURL(r.image);if(!/^\/api\/club\?action=image&id=[a-f0-9]{64}$/.test(image)&&!/^\/(?:media|crests)\/[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|svg|avif)$/i.test(image))bad('Yalnızca kulübün güvenli tanıtım görseli.');return {image,name:text(r.name,100)}});
 const sponsorRotationStartedAt=sponsorRotation.length?(Number.isSafeInteger(value.sponsorRotationStartedAt)&&value.sponsorRotationStartedAt>0?Math.min(now,value.sponsorRotationStartedAt):now):0;
 let eventGraphic=null;
 if(value.eventGraphic!==undefined&&value.eventGraphic!==null){
  const g=value.eventGraphic;bodyObject(g);const kind=enumOf(g.kind,['yellow','secondYellow','red','substitution'],null),side=enumOf(g.side,['home','away'],null);
  if(!kind||!side)bad('Olay grafiği geçersiz.');
  if(eventUntil)eventGraphic={kind,side,player:text(g.player,80),incoming:text(g.incoming,80),outgoing:text(g.outgoing,80)};
 }
 const red=value.redCards??{};bodyObject(red);const redCards={home:integer(red.home,0,11,0),away:integer(red.away,0,11,0)};
 const phase=enumOf(value.phase,['ready','first','half','second','end'],'ready');
 return {
  match:matchState(value.match),homeCrest:roomCrest(value.homeCrest),awayCrest:roomCrest(value.awayCrest),youtubePrivacy:enumOf(value.youtubePrivacy,['private','unlisted','public'],'private'),homeColor:color(value.homeColor,'#b3102a'),awayColor:color(value.awayColor,'#ffffff'),
  running:boolean(value.running,false)&&!['half','end'].includes(phase),seconds:integer(value.seconds,0,maxSeconds,0),addedMinutes:integer(value.addedMinutes,0,30,0),phase,events,redCards,eventGraphic,
  scene,lineupStartedAt,lineupCloseAt,
  score:boolean(value.score,true),showLogo:boolean(value.showLogo,true),showSponsor:boolean(value.showSponsor,true),
  sponsorName:text(value.sponsorName,120),sponsorImage:imageURL(value.sponsorImage),sponsorRotation,sponsorRotationStartedAt,goalSide:enumOf(value.goalSide,['','home','away'],''),
  goalText:text(value.goalText,160),eventText:text(value.eventText,200),eventUntil,lowerThird:text(value.lowerThird,160),newsTicker:sanitizeNewsTicker(value.newsTicker,now),
  bulletinKind:enumOf(value.bulletinKind,['bundled','local','schedule','program-world','program-manisa','program-akhisar','program-tactics','program-fans','program-buvuma','program-sal-a','program-sal-b','program-sal-c','program-birinci-akhisar','program-birinci-alasehir','program-birinci-merkeza','program-birinci-merkezb','program-birinci-salihli','program-birinci-turgutlu','program-coach','program-fourgoals','program-awayrun','program-karabulut','program-superkupa','program-transfer','program-basketbol','program-globe','program-ofsayt'],'bundled'),bulletinStartedAt:boolean(value.running,false)?0:Number.isSafeInteger(value.bulletinStartedAt)&&value.bulletinStartedAt>0?Math.min(now,value.bulletinStartedAt):0,showcaseEnabled:boolean(value.showcaseEnabled,false),showcaseImages,showcaseStartedAt:Number.isSafeInteger(value.showcaseStartedAt)&&value.showcaseStartedAt>0?Math.min(now,value.showcaseStartedAt):0,magazineEnabled:boolean(value.magazineEnabled,true),magazineSponsors:boolean(value.magazineSponsors,true),magazineCaption:text(value.magazineCaption,32),magazineTitle:text(value.magazineTitle,120),magazineStartedAt:Number.isSafeInteger(value.magazineStartedAt)&&value.magazineStartedAt>=0?Math.min(now,value.magazineStartedAt):0,scoreScale:integer(value.scoreScale,65,140,100),scoreAlpha:integer(value.scoreAlpha,45,90,70),graphic:enumOf(value.graphic,['classic','light'],'classic'),programVolume:integer(value.programVolume,0,100,100),programMuted:boolean(value.programMuted,false),voiceTone:enumOf(value.voiceTone,['natural','spiker'],'natural'),voiceIsolation:enumOf(value.voiceIsolation,['off','light','balanced','strong'],'off'),voiceOptIn:boolean(value.voiceOptIn,false),updatedAt:now
 };
}
function ownerCheck(owner){if(typeof owner!=='string'||!SESSION.test(owner))throw new CastRoomError(401,'Yönetici oturumu gerekli.')}
function roomCheck(room){if(typeof room!=='string'||!ROOM.test(room))gone();return room}
function parseRecord(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>maxBytes+2000)gone();
 let r;try{r=JSON.parse(raw)}catch{gone()}
 if(!r||typeof r.owner!=='string'||!SESSION.test(r.owner)||!Number.isSafeInteger(r.expiresAt)||!Number.isSafeInteger(r.revision)||r.revision<1||!r.state||!Number.isSafeInteger(r.state.updatedAt))gone();
 return r;
}
function output(room,record){
 // Revalidate the stored snapshot using its server-stamped time, never expose owner or internal TTL.
 return {room,revision:record.revision,...(record.hybrid===true?{hybrid:true}:{}),state:sanitizeCastState(record.state,record.state.updatedAt)};
}
// Redis scripts: ownership, valid session, revision, write and rate control are one atomic operation.
// Fixed expiry is kept with KEEPTTL, so traffic cannot extend room lifetime.
export const CAST_CREATE=String.raw`-- cast room create
if not redis.call('GET',KEYS[2]) then return -1 end
local n=redis.call('INCR',KEYS[3])
if n==1 then redis.call('EXPIRE',KEYS[3],600) end
if n>8 then return -2 end
local stored=redis.call('SET',KEYS[1],ARGV[1],'NX','EX',tonumber(ARGV[2]))
if not stored then return 0 end
return 1`;
export const CAST_UPDATE=String.raw`-- cast room update
if not redis.call('GET',KEYS[2]) then return -1 end
local raw=redis.call('GET',KEYS[1])
if not raw then return -3 end
local r=cjson.decode(raw)
if r.expiresAt<=tonumber(ARGV[3]) then return -3 end
if r.owner~=ARGV[1] then
 if r.hybrid~=true or r.hybridController~=true or r.cameraController~=ARGV[1] or (r.cameraControllerExpiresAt or 0)<=tonumber(ARGV[3]) or not redis.call('GET','kayaliogluspor:session:'..r.owner) then return -5 end
end
local op=ARGV[5] or ''
if r.hybrid==true and op~='' and r.operations then
 for _,old in ipairs(r.operations) do if old.owner==ARGV[1] and old.id==op then return raw end end
end
if r.revision~=tonumber(ARGV[2]) then return -4 end
local n=redis.call('INCR',KEYS[3])
if n==1 then redis.call('EXPIRE',KEYS[3],60) end
if n>240 then return -2 end
r.revision=r.revision+1
r.state=cjson.decode(ARGV[4])
if r.hybrid==true and op~='' then
 r.operations=r.operations or {}
 table.insert(r.operations,{owner=ARGV[1],id=op})
 if #r.operations>8 then table.remove(r.operations,1) end
end
local next=cjson.encode(r)
redis.call('SET',KEYS[1],next,'KEEPTTL')
return next`;
// A second administrator joins using the high-entropy QR/code; the public read URL alone never grants write access.
export const CAST_JOIN=String.raw`-- cast authenticated camera controller
if not redis.call('GET',KEYS[2]) then return -1 end
local raw=redis.call('GET',KEYS[1])
if not raw then return -3 end
local r=cjson.decode(raw)
if r.expiresAt<=tonumber(ARGV[2]) or not redis.call('GET','kayaliogluspor:session:'..r.owner) then return -3 end
local n=redis.call('INCR',KEYS[3])
if n==1 then redis.call('EXPIRE',KEYS[3],60) end
if n>30 then return -2 end
local slot=ARGV[3] or '1'
if r.hybrid==true and (slot~='1' or ARGV[4]~='1') then return -5 end
local peerRaw=redis.call('GET',KEYS[4])
if peerRaw then
 local peer=cjson.decode(peerRaw)
 if peer.camera~=ARGV[1] and redis.call('GET','kayaliogluspor:session:'..peer.camera) then return -5 end
end
if slot=='1' then
 if r.cameraController and r.cameraController~=ARGV[1] and (r.cameraControllerExpiresAt or 0)>tonumber(ARGV[2]) and redis.call('GET','kayaliogluspor:session:'..r.cameraController) then return -5 end
 r.cameraController=ARGV[1]
 r.hybridController=r.hybrid==true and ARGV[4]=='1'
 r.cameraControllerExpiresAt=tonumber(ARGV[2])+120000
else
 local binding=r.cameraSlots and r.cameraSlots[slot]
 if binding and binding.owner~=ARGV[1] and binding.expiresAt>tonumber(ARGV[2]) and redis.call('GET','kayaliogluspor:session:'..binding.owner) then return -5 end
 r.cameraSlots=r.cameraSlots or {}
 r.cameraSlots[slot]={owner=ARGV[1],expiresAt=tonumber(ARGV[2])+120000}
end
redis.call('SET',KEYS[1],cjson.encode(r),'KEEPTTL')
return cjson.encode(r)`;
export const CAST_LEAVE=String.raw`-- cast release camera controller
if not redis.call('GET',KEYS[2]) then return -1 end
local raw=redis.call('GET',KEYS[1])
if not raw then return -3 end
local r=cjson.decode(raw)
local slot=ARGV[2] or '1'
if slot=='1' then
 if r.cameraController~=ARGV[1] then return -5 end
 r.cameraController=nil
 r.hybridController=nil
 r.cameraControllerExpiresAt=nil
else
 local binding=r.cameraSlots and r.cameraSlots[slot]
 if not binding or binding.owner~=ARGV[1] then return -5 end
 r.cameraSlots[slot]=nil
end
redis.call('SET',KEYS[1],cjson.encode(r),'KEEPTTL')
return 1`;
export const CAST_CLOSE=String.raw`-- cast room close
if not redis.call('GET',KEYS[2]) then return -1 end
local raw=redis.call('GET',KEYS[1])
if not raw then return -3 end
local r=cjson.decode(raw)
if r.expiresAt<=tonumber(ARGV[2]) then return -3 end
if r.owner~=ARGV[1] then return -5 end
redis.call('DEL',KEYS[1])
return 1`;
function operationError(n){
 if(n===-1)throw new CastRoomError(401,'Yönetici oturumu sona erdi.');
 if(n===-2)throw new CastRoomError(429,'Çok fazla yayın kontrol isteği. Biraz bekleyip tekrar deneyin.');
 if(n===-3)gone();
 if(n===-4)throw new CastRoomError(409,'Yayın odası başka bir kontrol tarafından güncellendi. Durumu yenileyin.');
 if(n===-5)throw new CastRoomError(403,'Bu yayın odası bu yönetici oturumuna ait değil.');
 throw Error('Invalid cast storage response');
}
export function createCastRoomService({redis,now=Date.now,token=()=>randomBytes(16).toString('hex')}={}){
 return {
  async read(room){
   roomCheck(room);
   const raw=await redis('GET',roomKey(room));if(!raw)gone();
   const r=parseRecord(raw);if(r.expiresAt<=now())gone();
   return output(room,r);
  },
  async slots(owner,body){
   ownerCheck(owner);bodyObject(body);const room=roomCheck(body.room),raw=await redis('GET',roomKey(room));if(!raw)gone();const r=parseRecord(raw),stamp=now();if(r.expiresAt<=stamp)gone();if(r.owner!==owner||!await redis('GET',sessionKey(owner)))throw new CastRoomError(403,'Yalnızca reji odası sahibi kamera durumunu görebilir.');
   return {slots:[1,2,3,4].map(slot=>{const b=slot===1?{owner:r.cameraController,expiresAt:r.cameraControllerExpiresAt}:r.cameraSlots?.[String(slot)];return {slot,paired:!!(b?.owner&&Number.isFinite(b.expiresAt)&&b.expiresAt>stamp)}})};
  },
  async authorizeRelay(owner,body){
   ownerCheck(owner);bodyObject(body);const room=roomCheck(body.room),slot=cameraSlot(body.slot);if(!['director','camera'].includes(body.role))bad('Reji bağlantısı rolü gerekli.');
   if(!await redis('GET',sessionKey(owner)))throw new CastRoomError(401,'Yönetici oturumu gerekli.');
   const raw=await redis('GET',roomKey(room));if(!raw)gone();const r=parseRecord(raw),stamp=now();if(r.expiresAt<=stamp||!await redis('GET',sessionKey(r.owner)))gone();
   const cameraOwner=slot===1?r.cameraController:r.cameraSlots?.[String(slot)]?.owner;const lease=slot===1?r.cameraControllerExpiresAt:r.cameraSlots?.[String(slot)]?.expiresAt;
   if(body.role==='director'?r.owner!==owner:cameraOwner!==owner||!Number.isFinite(lease)||lease<=stamp)throw new CastRoomError(403,'Aktarım için yetkili reji veya eşleşmiş kamera gerekli.');
   return r.expiresAt-stamp;
  },
  async create(owner,body){
   ownerCheck(owner);bodyObject(body);
   const stamp=now(),state=sanitizeCastState(body.state,stamp),r={owner,...(body.hybrid===true?{hybrid:true}:{}),expiresAt:stamp+CAST_TTL_SECONDS*1000,revision:1,state};
   for(let attempt=0;attempt<3;attempt++){
    const room=token();if(!ROOM.test(room))throw Error('Invalid room entropy');
    const n=Number(await redis('EVAL',CAST_CREATE,3,roomKey(room),sessionKey(owner),rateKey(owner,'create'),JSON.stringify(r),String(CAST_TTL_SECONDS)));
    if(n===1)return output(room,r);if(n!==0)operationError(n);
   }
   throw Error('Could not allocate unique room');
  },
  async update(owner,body){
   ownerCheck(owner);bodyObject(body);
   const room=roomCheck(body.room),revision=body.revision;
   if(!Number.isSafeInteger(revision)||revision<1||revision>1000000)bad('Yayın odası sürümü geçersiz.');
   const stamp=now(),state=sanitizeCastState(body.state,stamp);
   if(body.operation!==undefined&&!ROOM.test(body.operation))bad('Geçersiz yayın işlemi.');
   const result=await redis('EVAL',CAST_UPDATE,3,roomKey(room),sessionKey(owner),rateKey(owner,'update'),owner,String(revision),String(stamp),JSON.stringify(state),body.operation||'');
   if(typeof result!=='string'||!result.startsWith('{'))operationError(Number(result));
   const r=parseRecord(result);return output(room,r);
  },
  async join(owner,body){
   ownerCheck(owner);bodyObject(body);const room=roomCheck(body.room),slot=cameraSlot(body.slot);
   const result=await redis('EVAL',CAST_JOIN,4,roomKey(room),sessionKey(owner),rateKey(owner,'join'),'ks:cast:peer:'+hash(room)+(slot===1?'':':'+slot),owner,String(now()),String(slot),body.hybrid===true?'1':'0');
   if(Number(result)===-5)throw new CastRoomError(403,'Kamera '+slot+' başka bir oturuma bağlı. Önce eski kamerayı ayırın veya bağlantının sona ermesini bekleyin.');
   if(typeof result!=='string'||!result.startsWith('{'))operationError(Number(result));
   return output(room,parseRecord(result));
  },
  async leave(owner,body){
   ownerCheck(owner);bodyObject(body);const room=roomCheck(body.room),slot=cameraSlot(body.slot);
   const result=Number(await redis('EVAL',CAST_LEAVE,2,roomKey(room),sessionKey(owner),owner,String(slot)));
   if(result!==1)operationError(result);
   return {ok:true};
  },
  async close(owner,body){
   ownerCheck(owner);bodyObject(body);const room=roomCheck(body.room);
   const n=Number(await redis('EVAL',CAST_CLOSE,2,roomKey(room),sessionKey(owner),owner,String(now())));
   if(n!==1)operationError(n);
   return {ok:true};
  }
 };
}
