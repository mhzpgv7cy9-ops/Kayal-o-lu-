// Private signaling for one of four bounded authenticated camera slots and room-owning director.
// SDP is ephemeral and never returned by public castRead; media never enters Redis.
import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {CastRoomError} from './cast-room.js';
export const CAST_PEER_TTL=75;
export const CAST_CAMERA_SLOTS=4;
export function castSlot(value){if(value===undefined)return 1;if(!Number.isInteger(value)||value<1||value>CAST_CAMERA_SLOTS)throw new CastRoomError(400,"Kamera numarası 1–4 olmalıdır.");return value}
export const CAST_PEER_ACTIONS=['castPeerOffer','castPeerDirector','castPeerAnswer','castPeerCamera','castPeerLeave','castPeerClose'];
const ID=/^[a-f0-9]{32}$/,SESSION=/^[a-f0-9]{64}$/,sha=s=>createHash('sha256').update(s).digest('hex');
const fail=(status,message)=>{throw new CastRoomError(status,message)};
const id=(s,label='Oda')=>typeof s==='string'&&ID.test(s)?s:fail(400,label+' kodu geçersiz.');
const maxSDP=18000;
export function validatePeerSDP(value,type){
 if(!['offer','answer'].includes(type)||typeof value!=='string'||Buffer.byteLength(value,'utf8')>maxSDP||/[^\x20-\x7e\r\n]/.test(value))fail(400,'Video bağlantısı bilgisi geçersiz.');
 const lines=value.split(/\r?\n/).filter(Boolean);
 if(lines[0]!=='v=0'||lines.length>320||lines.some(line=>line.length>2000||!/^[a-z]=/.test(line)))fail(400,'Video bağlantısı bilgisi geçersiz.');
 const sections=[];let section=null;
 for(const line of lines){if(line.startsWith('m=')){section=[line];sections.push(section)}else if(section)section.push(line)}
 const kinds=sections.map(s=>s[0].split(' ')[0]);
 if(kinds.filter(k=>k==='m=video').length!==1||kinds.filter(k=>k==='m=audio').length>1||kinds.filter(k=>k==='m=application').length>1||kinds.length>3)fail(400,'En çok bir görüntü, ses ve kontrol kanalı desteklenir.');
 for(const sec of sections){
  if(/^m=application [0-9]+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(sec[0])){
   if(!sec.some(x=>/^a=sctp-port:[0-9]{1,5}$/.test(x)))fail(400,'Kontrol kanalı geçersiz.');
   continue;
  }
  if(!/^m=(?:video|audio) [0-9]+ UDP\/TLS\/RTP\/SAVPF(?: [0-9]+)+$/.test(sec[0]))fail(400,'Medya kanalı geçersiz.');
  const directions=sec.filter(x=>/^a=(?:sendrecv|sendonly|recvonly|inactive)$/.test(x));
  if(directions.length!==1||directions[0]!==('a='+(type==='offer'?'sendonly':'recvonly')))fail(400,'Kamera yalnızca medya gönderir; reji yalnızca medya alır.');
 }
 if(!lines.some(x=>/^a=ice-ufrag:[A-Za-z0-9+/]{4,256}$/.test(x))||
    !lines.some(x=>/^a=ice-pwd:[A-Za-z0-9+/]{22,256}$/.test(x))||
    !lines.some(x=>/^a=fingerprint:sha-256 (?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(x)))fail(400,'Güvenli WebRTC bağlantısı geçersiz.');
 const candidates=lines.filter(x=>x.startsWith('a=candidate:'));
 if(candidates.length>24||!candidates.length||candidates.some(x=>{
  const m=/^a=candidate:[A-Za-z0-9+/.-]{1,64} ([12]) (udp|tcp) ([0-9]{1,10}) ([A-Za-z0-9.:%_-]{1,200}) ([0-9]{1,5}) typ (host|srflx|prflx)(?: |$)/i.exec(x);
  if(!m)return true;
  const [,component,protocol,priority,address,port]=m;
  return Number(priority)>4294967295||Number(port)<1||Number(port)>65535||
   (!isIP(address)&&!(/^[a-z0-9-]{1,100}\.local$/i.test(address)));
 }))fail(400,'Doğrudan bağlantı adayları geçersiz.');
 return lines.join('\r\n')+'\r\n';
}
// All auth, room expiry, ownership, role, rate, lease and signaling changes
// happen atomically in a single Redis command. Room itself is never updated.
export const CAST_PEER_SCRIPT=String.raw`-- cast peer signaling
local requester=ARGV[1]
local action=ARGV[2]
local peer=ARGV[3]
local stamp=tonumber(ARGV[4])
local sdp=ARGV[5]
local ttl=tonumber(ARGV[6])
local known=ARGV[7]
local slot=ARGV[8] or '1'
if not redis.call('GET',KEYS[2]) then return -1 end
local roomRaw=redis.call('GET',KEYS[1])
if not roomRaw then return -3 end
local room=cjson.decode(roomRaw)
if room.expiresAt<=stamp then return -3 end
if not redis.call('GET','kayaliogluspor:session:'..room.owner) then return -3 end
local director=action=='castPeerDirector' or action=='castPeerAnswer' or action=='castPeerClose'
if director and room.owner~=requester then return -5 end
local n=redis.call('INCR',KEYS[4])
if n==1 then redis.call('EXPIRE',KEYS[4],60) end
if n>90 then return -2 end
local raw=redis.call('GET',KEYS[3])
local record=nil
if raw then
 record=cjson.decode(raw)
 if not redis.call('GET','kayaliogluspor:session:'..record.camera) then redis.call('DEL',KEYS[3]); record=nil end
 if record and slot~='1' then
  local binding=room.cameraSlots and room.cameraSlots[slot]
  if not binding or binding.owner~=record.camera then redis.call('DEL',KEYS[3]); record=nil end
 end
end
local function save(r)
 local remain=math.ceil((room.expiresAt-stamp)/1000)
 redis.call('SET',KEYS[3],cjson.encode(r),'EX',math.min(ttl,remain))
end
if action=='castPeerOffer' then
 if slot=='1' and room.cameraController and room.cameraController~=requester and redis.call('GET','kayaliogluspor:session:'..room.cameraController) then return -5 end
 if slot~='1' then
  local binding=room.cameraSlots and room.cameraSlots[slot]
  if not binding or binding.owner~=requester or (binding.expiresAt<=stamp and not record) then return -5 end
 end
 if record and (record.camera~=requester or record.peer~=peer or record.offer~=sdp) then return -4 end
 if not record then record={camera=requester,peer=peer,offer=sdp,answer='',directorSeen=0} end
 save(record)
 return cjson.encode({ok=true,peer=peer})
end
if action=='castPeerDirector' then
 if not record then return cjson.encode({peer='',offer=''}) end
 record.directorSeen=stamp
 -- Director doesn't extend camera lease; camera owns heartbeat.
 redis.call('SET',KEYS[3],cjson.encode(record),'KEEPTTL')
 return cjson.encode({peer=record.peer,offer=known~=record.peer and record.offer or ''})
end
if not record then return -3 end
if record.peer~=peer then return -4 end
if not director and record.camera~=requester then return -5 end
if action=='castPeerAnswer' then
 if record.answer~='' and record.answer~=sdp then return -4 end
 record.answer=sdp; record.directorSeen=stamp
 redis.call('SET',KEYS[3],cjson.encode(record),'KEEPTTL')
 return cjson.encode({ok=true,peer=peer})
end
if action=='castPeerCamera' then
 if slot=='1' then
  if room.cameraController and room.cameraController~=requester then return -5 end
  if room.cameraController==requester then
   room.cameraControllerExpiresAt=stamp+120000
   redis.call('SET',KEYS[1],cjson.encode(room),'KEEPTTL')
  end
 end
 if slot~='1' then
  local binding=room.cameraSlots and room.cameraSlots[slot]
  if not binding or binding.owner~=requester then return -5 end
  binding.expiresAt=stamp+120000
  redis.call('SET',KEYS[1],cjson.encode(room),'KEEPTTL')
 end
 save(record)
 return cjson.encode({peer=peer,answer=known=='yes' and '' or record.answer,directorSeen=record.directorSeen})
end
if action=='castPeerClose' or action=='castPeerLeave' then
 redis.call('DEL',KEYS[3])
 return cjson.encode({ok=true})
end
return -6`;

export function createCastPeerService({redis,now=Date.now}={}){
 return {async signal(owner,action,body){
  if(typeof owner!=='string'||!SESSION.test(owner))fail(401,'Yönetici oturumu gerekli.');
  if(!CAST_PEER_ACTIONS.includes(action)||!body||typeof body!=='object'||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body),'utf8')>maxSDP+5000)fail(400,'Geçersiz bağlantı isteği.');
  const slot=castSlot(body.slot),room=id(body.room),peer=action==='castPeerDirector'?'':id(body.peer,'Kamera');
  let sdp='',known='';
  if(action==='castPeerOffer'||action==='castPeerAnswer')sdp=validatePeerSDP(body.sdp,action==='castPeerOffer'?'offer':'answer');
  if(action==='castPeerDirector'&&body.knownPeer)known=id(body.knownPeer,'Kamera');
  if(action==='castPeerCamera'&&body.hasAnswer===true)known='yes';
  const result=await redis('EVAL',CAST_PEER_SCRIPT,4,'ks:cast:room:'+sha(room),'kayaliogluspor:session:'+owner,'ks:cast:peer:'+sha(room)+(slot===1?'':':'+slot),'ks:cast:peer-rate:'+owner,owner,action,peer,String(now()),sdp,String(CAST_PEER_TTL),known,String(slot));
  if(typeof result==='string'&&result.startsWith('{'))return JSON.parse(result);
  switch(Number(result)){
   case -1:fail(401,'Yönetici oturumu sona erdi.');
   case -2:fail(429,'Çok fazla bağlantı isteği. Biraz bekleyin.');
   case -3:fail(404,'Reji odası veya kamera bağlantısı sona erdi.');
   case -4:fail(409,'Bu odada başka bir kamera bağlantısı var. Önce mevcut bağlantıyı kapatın.');
   case -5:fail(403,'Bu bağlantının yetkisi yok.');
   default:fail(400,'Geçersiz bağlantı işlemi.');
  }
 }};
}
