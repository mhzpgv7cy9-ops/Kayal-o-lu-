// Authenticated video-only WebRTC preview. No camera permission is requested here;
// the caller must pass an existing camera stream after explicit operator consent.
const code=/^[a-f0-9]{32}$/;
const WAIT_MS=3500, CONNECTED_POLL_MS=12000, SIGNAL_TIMEOUT=8000, GATHER_TIMEOUT=8000, CONNECT_TIMEOUT=25000;
const DEFAULT_ICE=[{urls:'stun:stun.l.google.com:19302'}]; // free STUN only, no TURN relay
export async function castPeerApi(action,body){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),SIGNAL_TIMEOUT);
 try{
  const r=await fetch('/api/club?action='+encodeURIComponent(action),{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(data.error||'Reji görüntü bağlantısı başarısız.');e.status=r.status;throw e}
  return data;
 }finally{clearTimeout(timer)}
}
function randomID(crypto=globalThis.crypto){return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}
function statusOf(pc){return pc.connectionState==='new'||!pc.connectionState?pc.iceConnectionState:pc.connectionState}
function ready(pc){return ['connected','completed'].includes(statusOf(pc))}
function gather(pc,ms=GATHER_TIMEOUT){
 if(pc.iceGatheringState==='complete')return Promise.resolve();
 return new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',change);resolve()};
  const change=()=>{if(pc.iceGatheringState==='complete')done()};
  const timer=setTimeout(done,ms);pc.addEventListener('icegatheringstatechange',change);
 });
}
function assertDescription(pc,type){
 const d=pc.localDescription;
 if(!d||d.type!==type||!d.sdp||!d.sdp.includes('a=candidate:'))throw new Error('Doğrudan bağlantı adayı bulunamadı. Aynı Wi-Fi ağında tekrar deneyin.');
 return d.sdp;
}
export function createCastPeer({api=castPeerApi,onStatus=()=>{},onStream=()=>{},PeerConnection=globalThis.RTCPeerConnection,MediaStreamClass=globalThis.MediaStream,iceServers=DEFAULT_ICE,crypto=globalThis.crypto,pollMs=WAIT_MS,idlePollMs=pollMs,slot=1,now=Date.now}={}){
 if(!Number.isInteger(slot)||slot<1||slot>4)throw new Error('Kamera numarası 1–4 olmalıdır.');
 const request=(action,body)=>api(action,{...body,slot});
 let cameraRegistered=false,mode='',room='',peer='',pc=null,timer=null,generation=0,track=null,ended=null,hasAnswer=false,connected=false,answerAt=0,lastSuccess=0,lastDirector=0,lastDirectorStamp=0,disconnectAt=0,receivedStream=null;
 let queuedStatus='';
 const status=(message,kind)=>{const signature=kind+'|'+message;if(signature!==queuedStatus){queuedStatus=signature;onStatus(message,kind)}};
 const alive=g=>g===generation&&!!mode;
 const schedule=(g,callback,delay=pollMs)=>{clearTimeout(timer);if(alive(g))timer=setTimeout(()=>{if(alive(g))void callback(g)},delay)};
 function clearConnection(){
  if(pc){pc.ontrack=null;pc.onconnectionstatechange=null;pc.oniceconnectionstatechange=null;try{pc.close()}catch{}pc=null}
  if(track&&ended)track.removeEventListener?.('ended',ended);
  track=null;ended=null;hasAnswer=false;connected=false;answerAt=0;disconnectAt=0;
  if(receivedStream){receivedStream=null;onStream(null)}
 }
 async function stop(send=true,quiet=false){
  const old={mode,room,peer,cameraRegistered};cameraRegistered=false;const stoppedGeneration=++generation;mode='';room='';peer='';clearTimeout(timer);timer=null;clearConnection();
  if(!quiet)status('Reji görüntü bağlantısı kapalı.','stopped');
  if(send&&old.room&&old.peer&&(old.mode!=='camera'||old.cameraRegistered))try{await request(old.mode==='camera'?'castPeerLeave':'castPeerClose',{room:old.room,peer:old.peer})}catch{}
  return stoppedGeneration;
 }
 function newPC(g){
  if(typeof PeerConnection!=='function')throw new Error('Bu tarayıcı WebRTC görüntü bağlantısını desteklemiyor.');
  const p=new PeerConnection({iceServers,iceTransportPolicy:'all',bundlePolicy:'max-bundle'});
  const changed=()=>{
   if(!alive(g)||pc!==p)return;
   const s=statusOf(p);
   if(ready(p)){connected=true;disconnectAt=0;status('Reji görüntüsü bağlı • Şifreli doğrudan video','connected')}
   else if(s==='disconnected'||s==='failed'){if(!disconnectAt)disconnectAt=now();status('Görüntü bağlantısı kesildi; kontrol ediliyor…','connecting')}
  };
  p.onconnectionstatechange=changed;p.oniceconnectionstatechange=changed;return p;
 }
 async function failCamera(g,message){
  if(!alive(g))return;
  const stopped=await stop(true,true);
  if(stopped!==generation)return;
  status(message||'Reji görüntü bağlantısı kurulamadı. Aynı Wi-Fi ağı veya farklı ağ deneyin.','failed');
 }
 async function cameraPoll(g){
  if(!alive(g)||mode!=='camera'||!peer||!pc)return;
  try{
   const data=await request('castPeerCamera',{room,peer,hasAnswer});
   if(!alive(g)||mode!=='camera')return;
   lastSuccess=now();
   if(Number.isFinite(data.directorSeen)&&data.directorSeen>0&&data.directorSeen!==lastDirectorStamp){lastDirectorStamp=data.directorSeen;lastDirector=now()}
   if(data.peer!==peer)throw new Error('Kamera bağlantısı değişti.');
   if(!hasAnswer&&data.answer){await pc.setRemoteDescription({type:'answer',sdp:data.answer});if(!alive(g))return;hasAnswer=true;answerAt=now()}
  }catch(e){
   if(!alive(g))return;
   if([401,403,404,409,429].includes(e.status)||now()-lastSuccess>30000){await failCamera(g,e.message);return}
   status('Reji bağlantısı bekleniyor; yeniden kontrol ediliyor.','connecting');
  }
  if(!alive(g))return;
  if(!connected&&now()-answerAt>CONNECT_TIMEOUT&&hasAnswer){await failCamera(g,'Doğrudan bağlantı kurulamadı. Aynı Wi-Fi ağında deneyin; TURN aktarımı yok.');return}
  if(!hasAnswer&&now()-answerAt>CONNECT_TIMEOUT+10000){await failCamera(g,'Reji kamerayı yanıtlamadı. Reji odasını kontrol edip yeniden bağlanın.');return}
  if(connected&&lastDirector&&now()-lastDirector>35000){await failCamera(g,'Reji artık görüntüyü izlemiyor; kamera aktarımı durduruldu.');return}
  if(disconnectAt&&now()-disconnectAt>8000){await failCamera(g,'Reji görüntü bağlantısı kesildi. Yeniden bağlanın.');return}
  schedule(g,cameraPoll,connected?Math.max(pollMs,CONNECTED_POLL_MS):pollMs);
 }
 async function startCamera(roomCode,source){
  const stopped=await stop(true,true);
  if(stopped!==generation)return false;
  if(!code.test(roomCode||'')){status('Reji oda kodu geçersiz.','failed');return false}
  const sourceTrack=source?.getVideoTracks?.().find(x=>x.readyState==='live');
  if(!sourceTrack){status('Önce telefon kamerasını açın.','failed');return false}
  room=roomCode;mode='camera';peer=randomID(crypto);const g=++generation,localRoom=room,localPeer=peer;
  status('Reji görüntü bağlantısı hazırlanıyor…','connecting');
  try{
   pc=newPC(g);track=sourceTrack;ended=()=>void failCamera(g,'Telefon kamerası kapatıldı.');track.addEventListener?.('ended',ended,{once:true});
   // addTransceiver guarantees SDP direction and omits audio/data channels.
   pc.addTransceiver(track,{direction:'sendonly',sendEncodings:[{maxBitrate:1500000}]});
   const offer=await pc.createOffer();if(!alive(g))return false;await pc.setLocalDescription(offer);
   await gather(pc);if(!alive(g))return false;
   const result=await request('castPeerOffer',{room:localRoom,peer:localPeer,sdp:assertDescription(pc,'offer')});
   if(!alive(g)){try{await request('castPeerLeave',{room:localRoom,peer:localPeer})}catch{}return false}
   if(result.peer!==peer)throw new Error('Kamera bağlantısı doğrulanamadı.');
   cameraRegistered=true;
   answerAt=now();lastSuccess=now();lastDirector=0;lastDirectorStamp=0;
   status('Kamera hazır • Reji yanıtı bekleniyor','waiting');
   schedule(g,cameraPoll,0);return true;
  }catch(e){await failCamera(g,e.message);return false}
 }
 async function directorPoll(g){
  if(!alive(g)||mode!=='director')return;
  try{
   const data=await request('castPeerDirector',{room,knownPeer:peer});
   if(!alive(g))return;
   lastSuccess=now();
   if(!data.peer){
    if(peer){clearConnection();peer='';status('Kamera ayrıldı. Telefonun yeniden bağlanması bekleniyor.','waiting')}
    else status('Telefon kamerasının görüntü paylaşımı bekleniyor.','waiting');
   }else if(data.peer!==peer){
    if(!code.test(data.peer)||!data.offer)throw new Error('Kamera bağlantı bilgisi eksik.');
    clearConnection();peer=data.peer;pc=newPC(g);const p=pc;
    p.ontrack=e=>{
     if(!alive(g)||pc!==p||e.track.kind!=='video')return;
     receivedStream=new MediaStreamClass([e.track]);onStream(receivedStream);
    };
    status('Telefon kamerasına bağlanılıyor…','connecting');
    await p.setRemoteDescription({type:'offer',sdp:data.offer});if(!alive(g)||pc!==p)return;
    for(const transceiver of p.getTransceivers())transceiver.direction='recvonly';
    await p.setLocalDescription(await p.createAnswer());if(!alive(g)||pc!==p)return;
    await gather(p);if(!alive(g)||pc!==p)return;
    await request('castPeerAnswer',{room,peer,sdp:assertDescription(p,'answer')});
    if(!alive(g)||pc!==p)return;
    answerAt=now();
   }
  }catch(e){
   if(!alive(g))return;
   if([401,403,404,429].includes(e.status)||now()-lastSuccess>30000){await stop(false,true);status(e.message||'Reji görüntü sinyali kesildi.','failed');return}
   if(peer&&pc&&!answerAt){const old=peer;clearConnection();peer='';try{await request('castPeerClose',{room,peer:old})}catch{}}
   status(e.message||'Telefon bağlantısı alınamadı.','failed');
  }
  if(!alive(g))return;
  if(pc&&((!connected&&answerAt&&now()-answerAt>CONNECT_TIMEOUT)||(disconnectAt&&now()-disconnectAt>8000))){
   const old=peer;clearConnection();peer='';try{await request('castPeerClose',{room,peer:old})}catch{}
   if(!alive(g))return;
   status('Doğrudan video ulaşılamıyor. Kamerayı yeniden bağlayın; aynı Wi-Fi önerilir.','failed');
  }
  schedule(g,directorPoll,connected?Math.max(pollMs,CONNECTED_POLL_MS):!peer?idlePollMs:pollMs);
 }
 async function startDirector(roomCode){
  const stopped=await stop(true,true);
  if(stopped!==generation)return false;
  if(!code.test(roomCode||'')){status('Reji oda kodu geçersiz.','failed');return false}
  if(typeof PeerConnection!=='function'){status('Bu tarayıcı WebRTC desteklemiyor.','failed');return false}
  mode='director';room=roomCode;peer='';lastSuccess=now();const g=++generation;
  status('Telefon kamerasının görüntü paylaşımı bekleniyor.','waiting');schedule(g,directorPoll,0);return true;
 }
 return {startCamera,startDirector,stop,get active(){return !!mode},get role(){return mode}};
}


// Independent RTCPeerConnection per bounded camera slot; no video relay.
export const CAST_CAMERA_SLOTS=4;
export function createCastMultiPeer(options={}){
 const {onStatus=()=>{},onStream=()=>{},...rest}=options;
 const peers=Array.from({length:CAST_CAMERA_SLOTS},(_,n)=>createCastPeer({...rest,slot:n+1,idlePollMs:rest.idlePollMs??12000,onStatus:(m,k)=>onStatus(m,k,n+1),onStream:s=>onStream(s,n+1)}));
 let role='',generation=0;
 async function stop(){const stopped=++generation;role='';await Promise.all(peers.map(p=>p.stop()));return stopped;}
 async function startDirector(room){const stopped=await stop();if(stopped!==generation)return false;const g=++generation;role='director';const results=await Promise.all(peers.map(p=>p.startDirector(room)));if(g!==generation)return false;return results.every(Boolean)}
 async function startCamera(room,stream,slot=1){if(!Number.isInteger(slot)||slot<1||slot>CAST_CAMERA_SLOTS)return false;const stopped=await stop();if(stopped!==generation)return false;const g=++generation;role='camera';const result=await peers[slot-1].startCamera(room,stream);if(g!==generation)return false;if(!result)role='';return result}
 return {startDirector,startCamera,stop,get active(){return peers.some(p=>p.active)},get role(){return role}};
}
