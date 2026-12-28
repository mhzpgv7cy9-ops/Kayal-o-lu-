// Optional TURN relay: off unless an administrator explicitly configures it.
// Only authenticated and paired room participants can ask for temporary keys.
// The provider's long-lived secret remains server-side; only known ICE hosts are returned.
import {CastRoomError} from './cast-room.js';
const endpoint='https://rtc.live.cloudflare.com/v1/turn/keys/';
const allowed=new Set(['stun:stun.cloudflare.com:3478','stun:stun.cloudflare.com:443','turn:turn.cloudflare.com:3478?transport=udp','turn:turn.cloudflare.com:3478?transport=tcp','turns:turn.cloudflare.com:5349?transport=tcp','turn:turn.cloudflare.com:443?transport=udp','turn:turn.cloudflare.com:80?transport=tcp','turns:turn.cloudflare.com:443?transport=tcp']);
const validText=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[\x00-\x20\x7f]/.test(v);
export function sanitizeTurnServers(input){
 if(!Array.isArray(input)||input.length>8)return [];
 const result=[];for(const item of input){const urls=(Array.isArray(item?.urls)?item.urls:[item?.urls]).filter(url=>allowed.has(url));if(!urls.length)continue;
 const stun=urls.filter(url=>url.startsWith('stun:'));if(stun.length)result.push({urls:stun});
 const turn=urls.filter(url=>url.startsWith('turn:')||url.startsWith('turns:'));if(turn.length&&validText(item.username,126)&&validText(item.credential,512))result.push({urls:turn,username:item.username,credential:item.credential});}
 return result;
}
export function createCastTurnService({authorize,redis,env=process.env,fetchImpl=fetch}={}){
 return async function credentials(owner,body){
  if(env.CAST_TURN_ENABLED!=='1')return {enabled:false,iceServers:[]};
  const id=env.CAST_TURN_KEY_ID,key=env.CAST_TURN_KEY_SECRET;
  if(!/^[a-f0-9]{32}$/i.test(id||'')||!validText(key,512))return {enabled:false,iceServers:[]};
  const lifetime=await authorize(owner,body);const ttl=Math.min(14400,Math.floor(lifetime/1000));if(ttl<60)throw new CastRoomError(404,'Yayın odası sona eriyor.');
  const rate=await redis('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],3600) end; return n",1,'ks:cast:turn-rate:'+owner);if(Number(rate)>24)throw new CastRoomError(429,'Aktarım bağlantısı istek sınırı doldu.');
  let response;try{response=await fetchImpl(endpoint+id+'/credentials/generate-ice-servers',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({ttl}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)})}catch{throw new CastRoomError(503,'Aktarım sunucusu yanıt vermedi.');}
  if(!response.ok)throw new CastRoomError(503,'Aktarım sunucusu bağlantı bilgisi veremedi.');
  let servers;try{servers=sanitizeTurnServers((await response.json())?.iceServers)}catch{servers=[]}
  if(!servers.some(x=>x.username&&x.credential))throw new CastRoomError(503,'Aktarım sunucusu bağlantı bilgisi doğrulanamadı.');
  return {enabled:true,iceServers:servers};
 }
}
