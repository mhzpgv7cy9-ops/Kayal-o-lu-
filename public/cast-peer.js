// Authenticated WebRTC preview; audio is opt-in for the paired room. No camera permission is requested here;
// the caller must pass an existing camera stream after explicit operator consent.
const code=/^[a-f0-9]{32}$/;
const WAIT_MS=3500, CONNECTED_POLL_MS=12000, SIGNAL_TIMEOUT=8000, GATHER_TIMEOUT=12000, CONNECT_TIMEOUT=25000;
const DEFAULT_ICE=[{urls:'stun:stun.l.google.com:19302'}]; // Free direct fallback; TURN is server-configured and disabled by default.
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
export function castCameraBitrate(track){
 const s=track?.getSettings?.()||{},pixels=Number(s.width||0)*Number(s.height||0),fps=Number(s.frameRate||30);
 return pixels>=1920*1080?(fps>=45?5000000:3000000):pixels>=1280*720?(fps>=45?2400000:1500000):pixels>0?800000:1500000;
}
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
function assertDescription(pc,type,relayAvailable=false){
 const d=pc.localDescription;
 if(!d||d.type!==type||!d.sdp||!d.sdp.includes('a=candidate:'))throw new Error(relayAvailable?'Aktarım sunucusuna bağlantı adayı bulunamadı. Ağ bağlantınızı kontrol edin.':'Doğrudan bağlantı adayı bulunamadı. Aynı Wi-Fi ağında deneyin; uzak ağ aktarımı yapılandırılmamış.');
 return d.sdp;
}
export function createCastPeer({api=castPeerApi,onStatus=()=>{},onStream=()=>{},onDeviceState=()=>{},onCommand=async()=>false,onRoomChanged=()=>{},getDeviceState=()=>null,PeerConnection=globalThis.RTCPeerConnection,MediaStreamClass=globalThis.MediaStream,iceServers=DEFAULT_ICE,getIceServers=api===castPeerApi?((body)=>castPeerApi('castTurn',body)):null,crypto=globalThis.crypto,pollMs=WAIT_MS,idlePollMs=pollMs,slot=1,now=Date.now}={}){
 if(!Number.isInteger(slot)||slot<1||slot>4)throw new Error('Kamera numarası 1–4 olmalıdır.');
 const request=(action,body)=>api(action,{...body,slot});
 let cameraRegistered=false,mode='',room='',peer='',pc=null,timer=null,generation=0,track=null,ended=null,hasAnswer=false,connected=false,answerAt=0,lastSuccess=0,lastDirector=0,lastDirectorStamp=0,disconnectAt=0,receivedStream=null;
 let audioSender=null;let lastRoomNotice=0;let relayAvailable=false,queuedStatus='',channel=null,receivedTracks=[],remoteEnabled=false,audioEnabled=false,commandSerial=0,commandBusy=false,commandTimer=null;const pendingAcks=new Map();
 const validCommand=c=>c&&['zoom','flip','video','mic','program'].includes(c.type)&&((c.type==='zoom'&&Number.isFinite(c.value)&&c.value>=0.5&&c.value<=20)||(c.type==='flip'&&['user','environment'].includes(c.value))||(['video','mic'].includes(c.type)&&typeof c.value==='boolean')||(c.type==='program'&&['replay','goalReplay','live','qualityAuto','qualitySmooth','qualityBalanced','qualityHigh'].includes(c.value)));
 const cleanState=s=>s&&typeof s==='object'?{remote:s.remote===true,audio:s.audio===true,...(s.program===true?{program:true,replayReady:s.replayReady===true,goalReady:s.goalReady===true,replaying:s.replaying===true,programLive:s.programLive===true,bulletinAudio:s.bulletinAudio===true}:{}),video:s.video===true,mic:s.mic===true,facing:['user','environment'].includes(s.facing)?s.facing:'unknown',zoom:Number.isFinite(s.zoom)&&s.zoom>=.5&&s.zoom<=20?s.zoom:null,min:Number.isFinite(s.min)&&s.min>=.5&&s.min<=20?s.min:null,max:Number.isFinite(s.max)&&s.max>=.5&&s.max<=20?s.max:null,...(Number.isFinite(s.zoomStep)&&s.zoomStep>0&&s.zoomStep<=19.5?{zoomStep:s.zoomStep}:{})}:null;
 const sendControl=value=>{if(channel?.readyState==='open')try{channel.send(JSON.stringify(value));return true}catch{}return false};
 function pushState(){if(mode!=='camera')return;const state=cleanState(getDeviceState());if(state)sendControl({kind:'state',state:{...state,remote:remoteEnabled&&state.remote,audio:(audioEnabled||state.program===true)&&state.audio}})}
 function bindChannel(ch,g){
  if(!ch||ch.label!=='cast-control'||channel){try{ch?.close()}catch{}return}
  channel=ch;ch.onopen=()=>{if(alive(g)&&mode==='camera')pushState()};
  ch.onmessage=async event=>{
   if(!alive(g)||typeof event.data!=='string'||event.data.length>2048)return;
   let data;try{data=JSON.parse(event.data)}catch{return}
   if(data.kind==='room-changed'){if(now()-lastRoomNotice>=150){lastRoomNotice=now();onRoomChanged()}return}
   if(mode==='director'&&['state','ack'].includes(data.kind)){const state=cleanState(data.state);if(state){onDeviceState(state,data.kind==='ack'?{id:data.id,ok:data.ok===true}:null);if(data.kind==='ack'){const pending=pendingAcks.get(data.id);if(pending){pendingAcks.delete(data.id);clearTimeout(pending.timer);pending.resolve(data.ok===true)}}}return}
   if(mode!=='camera'||data.kind!=='command'||!Number.isSafeInteger(data.id)||data.id<1||!validCommand(data.command))return;
   if(commandBusy){const state=cleanState(getDeviceState());if(state)sendControl({kind:'ack',id:data.id,ok:false,state:{...state,remote:remoteEnabled&&state.remote,audio:(audioEnabled||state.program===true)&&state.audio}});return}
   commandBusy=true;let ok=false;
   try{if(remoteEnabled&&getDeviceState()?.remote===true)ok=await onCommand(data.command)===true}catch{}
   finally{commandBusy=false}
   if(alive(g)){const state=cleanState(getDeviceState());if(state)sendControl({kind:'ack',id:data.id,ok,state:{...state,remote:remoteEnabled&&state.remote,audio:(audioEnabled||state.program===true)&&state.audio}})}
  };
  if(ch.readyState==='open'&&mode==='camera')pushState();
 }
 function command(command){if(mode!=='director'||!validCommand(command)||channel?.readyState!=='open')return false;return sendControl({kind:'command',id:++commandSerial,command})}
 function commandWithAck(command){if(mode!=='director'||!validCommand(command)||channel?.readyState!=='open'||pendingAcks.size>=1)return Promise.resolve(false);const id=++commandSerial;return new Promise(resolve=>{const timer=setTimeout(()=>{pendingAcks.delete(id);resolve(false)},3500);pendingAcks.set(id,{resolve,timer});if(!sendControl({kind:'command',id,command})){clearTimeout(timer);pendingAcks.delete(id);resolve(false)}})}
 async function replaceVideo(next){if(mode!=='camera'||!pc||!next||next.kind!=='video')return false;const p=pc,g=generation,sender=p.getSenders?.().find(s=>s.track?.kind==='video');if(!sender)return false;const old=track;try{await sender.replaceTrack(next);if(pc!==p||generation!==g||mode!=='camera')return false;old?.removeEventListener?.('ended',ended);track=next;track.addEventListener?.('ended',ended,{once:true});pushState();return true}catch{return false}}

 const status=(message,kind)=>{const signature=kind+'|'+message;if(signature!==queuedStatus){queuedStatus=signature;onStatus(message,kind)}};
 const alive=g=>g===generation&&!!mode;
 const schedule=(g,callback,delay=pollMs)=>{clearTimeout(timer);if(alive(g))timer=setTimeout(()=>{if(alive(g))void callback(g)},delay)};
 async function replaceAudio(next){if(mode!=='camera'||!pc||!audioEnabled||!audioSender||next&&next.kind!=='audio')return false;const p=pc,g=generation;try{await audioSender.replaceTrack(next||null);if(pc!==p||g!==generation)return false;pushState();return true}catch{return false}}
 function clearConnection(){audioSender=null;
  for(const pending of pendingAcks.values()){clearTimeout(pending.timer);pending.resolve(false)}pendingAcks.clear();
  if(channel){channel.onopen=null;channel.onmessage=null;try{channel.close()}catch{}channel=null}receivedTracks=[];remoteEnabled=false;audioEnabled=false;commandBusy=false;onDeviceState(null,null);
  if(pc){pc.ontrack=null;pc.ondatachannel=null;pc.onconnectionstatechange=null;pc.oniceconnectionstatechange=null;try{pc.close()}catch{}pc=null}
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
 async function newPC(g){
  if(typeof PeerConnection!=='function')throw new Error('Bu tarayıcı WebRTC görüntü bağlantısını desteklemiyor.');
  let servers=iceServers;relayAvailable=false;
  if(getIceServers)try{const response=await getIceServers({room,slot,role:mode});if(response?.enabled&&Array.isArray(response.iceServers)&&response.iceServers.length){servers=response.iceServers;relayAvailable=true}}catch{/* Direct same-network connections remain available. */}
  if(!alive(g))return null;
  const p=new PeerConnection({iceServers:servers,iceTransportPolicy:'all',bundlePolicy:'max-bundle'});
  const changed=()=>{
   if(!alive(g)||pc!==p)return;
   const s=statusOf(p);
   if(ready(p)){connected=true;disconnectAt=0;status('Reji görüntüsü bağlı • Şifreli video','connected')}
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
   lastSuccess=now();pushState();
   if(Number.isFinite(data.directorSeen)&&data.directorSeen>0&&data.directorSeen!==lastDirectorStamp){lastDirectorStamp=data.directorSeen;lastDirector=now()}
   if(data.peer!==peer)throw new Error('Kamera bağlantısı değişti.');
   if(!hasAnswer&&data.answer){await pc.setRemoteDescription({type:'answer',sdp:data.answer});if(!alive(g))return;hasAnswer=true;answerAt=now()}
  }catch(e){
   if(!alive(g))return;
   if([401,403,404,409,429].includes(e.status)||now()-lastSuccess>30000){await failCamera(g,e.message);return}
   status('Reji bağlantısı bekleniyor; yeniden kontrol ediliyor.','connecting');
  }
  if(!alive(g))return;
  if(!connected&&now()-answerAt>CONNECT_TIMEOUT&&hasAnswer){await failCamera(g,relayAvailable?'Aktarım sunucusu üzerinden de görüntü kurulamadı. Ağı kontrol edip yeniden bağlanın.':'Doğrudan bağlantı kurulamadı. Aynı Wi-Fi ağında deneyin; uzak ağ aktarımı henüz yapılandırılmamış.');return}
  if(!hasAnswer&&now()-answerAt>CONNECT_TIMEOUT+10000){await failCamera(g,'Reji kamerayı yanıtlamadı. Reji odasını kontrol edip yeniden bağlanın.');return}
  if(connected&&lastDirector&&now()-lastDirector>35000){await failCamera(g,'Reji artık görüntüyü izlemiyor; kamera aktarımı durduruldu.');return}
  if(disconnectAt&&now()-disconnectAt>8000){await failCamera(g,'Reji görüntü bağlantısı kesildi. Yeniden bağlanın.');return}
  schedule(g,cameraPoll,connected?Math.max(pollMs,CONNECTED_POLL_MS):pollMs);
 }
 async function startCamera(roomCode,source,permissions={}){
  const stopped=await stop(true,true);
  if(stopped!==generation)return false;
  if(!code.test(roomCode||'')){status('Reji oda kodu geçersiz.','failed');return false}
  const sourceTrack=source?.getVideoTracks?.().find(x=>x.readyState==='live');
  if(!sourceTrack){status('Önce telefon kamerasını açın.','failed');return false}
  room=roomCode;mode='camera';remoteEnabled=permissions.remote===true;audioEnabled=permissions.audio===true;peer=randomID(crypto);const g=++generation,localRoom=room,localPeer=peer;
  status('Reji görüntü bağlantısı hazırlanıyor…','connecting');
  try{
   const connection=await newPC(g);if(!connection||!alive(g))return false;pc=connection;track=sourceTrack;ended=()=>void failCamera(g,'Telefon kamerası kapatıldı.');track.addEventListener?.('ended',ended,{once:true});
   const encoding=permissions.previewOnly?{maxBitrate:600000,scaleResolutionDownBy:Math.max(1,Math.min(2,(track.getSettings?.().width||1280)/640)),maxFramerate:12}:{maxBitrate:castCameraBitrate(track)};
   try{pc.addTransceiver(track,{direction:'sendonly',sendEncodings:[encoding]})}
   catch(e){if(pc.getTransceivers?.().some(t=>t.sender?.track===track))throw e;const tr=pc.addTransceiver(track,{direction:'sendonly'});try{const params=tr.sender.getParameters();if(params.encodings?.length){Object.assign(params.encodings[0],encoding);await tr.sender.setParameters(params)}}catch{/* older Safari can still negotiate standard video */}}
   const audio=audioEnabled?source.getAudioTracks?.().find(t=>t.readyState==='live'):null;
   if(audio||audioEnabled&&permissions.reserveAudio===true){
    // Reserve a sender even when permission initially yielded video only.
    // A later microphone selection replaces only the WebRTC monitor track.
    const tr=pc.addTransceiver(audio||'audio',{direction:'sendonly'});audioSender=tr.sender;
    try{const params=audioSender?.getParameters();if(params?.encodings?.length){params.encodings[0].maxBitrate=64000;await audioSender.setParameters(params)}}catch{}
   }
   if(typeof pc.createDataChannel==='function')bindChannel(pc.createDataChannel('cast-control',{ordered:true}),g);
   const offer=await pc.createOffer();if(!alive(g))return false;await pc.setLocalDescription(offer);
   await gather(pc);if(!alive(g))return false;
   const result=await request('castPeerOffer',{room:localRoom,peer:localPeer,sdp:assertDescription(pc,'offer',relayAvailable)});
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
    clearConnection();peer=data.peer;const connection=await newPC(g);if(!connection||!alive(g))return;pc=connection;const p=pc;
    p.ondatachannel=e=>{if(alive(g)&&pc===p)bindChannel(e.channel,g);else try{e.channel.close()}catch{}};
    p.ontrack=e=>{
     if(!alive(g)||pc!==p||!['video','audio'].includes(e.track.kind))return;
     receivedTracks=receivedTracks.filter(t=>t.kind!==e.track.kind);receivedTracks.push(e.track);
     if(receivedTracks.some(t=>t.kind==='video')){receivedStream=new MediaStreamClass(receivedTracks);onStream(receivedStream)}
    };
    status('Telefon kamerasına bağlanılıyor…','connecting');
    await p.setRemoteDescription({type:'offer',sdp:data.offer});if(!alive(g)||pc!==p)return;
    for(const transceiver of p.getTransceivers())transceiver.direction='recvonly';
    await p.setLocalDescription(await p.createAnswer());if(!alive(g)||pc!==p)return;
    await gather(p);if(!alive(g)||pc!==p)return;
    await request('castPeerAnswer',{room,peer,sdp:assertDescription(p,'answer',relayAvailable)});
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
   status(relayAvailable?'Aktarım sunucusu üzerinden görüntü ulaşılamıyor. Kamerayı yeniden bağlayın.':'Doğrudan video ulaşılamıyor. Kamerayı yeniden bağlayın; aynı Wi-Fi önerilir.','failed');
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
 return {startCamera,startDirector,stop,command,commandWithAck,pushState,replaceVideo,replaceAudio,notifyRoom:()=>sendControl({kind:'room-changed'}),get active(){return !!mode},get role(){return mode}};
}


// Independent RTCPeerConnection per bounded camera slot; optional configured TURN.
export const CAST_CAMERA_SLOTS=4;
export function createCastMultiPeer(options={}){
 const {onStatus=()=>{},onStream=()=>{},onDeviceState=()=>{},onRoomChanged=()=>{},...rest}=options;
 const peers=Array.from({length:CAST_CAMERA_SLOTS},(_,n)=>createCastPeer({...rest,slot:n+1,idlePollMs:rest.idlePollMs??6000,onStatus:(m,k)=>onStatus(m,k,n+1),onStream:s=>onStream(s,n+1),onDeviceState:(s,a)=>onDeviceState(s,a,n+1),onRoomChanged:()=>onRoomChanged(n+1)}));
 let role='',generation=0;
 async function stop(){const stopped=++generation;role='';await Promise.all(peers.map(p=>p.stop()));return stopped;}
 async function startDirector(room,onlySlot=null){const stopped=await stop();if(stopped!==generation)return false;const g=++generation;role='director';const results=await Promise.all(peers.filter((p,i)=>!onlySlot||i+1===onlySlot).map(p=>p.startDirector(room)));if(g!==generation)return false;return results.every(Boolean)}
 async function startCamera(room,stream,slot=1,permissions={}){if(!Number.isInteger(slot)||slot<1||slot>CAST_CAMERA_SLOTS)return false;const stopped=await stop();if(stopped!==generation)return false;const g=++generation;role='camera';const result=await peers[slot-1].startCamera(room,stream,permissions);if(g!==generation)return false;if(!result)role='';return result}
 return {startDirector,startCamera,stop,notifyRoom:slot=>peers[slot-1]?.notifyRoom(),command:(slot,c)=>peers[slot-1]?.command(c)??false,commandWithAck:(slot,c)=>peers[slot-1]?.commandWithAck(c)??Promise.resolve(false),pushState:slot=>peers[slot-1]?.pushState(),replaceVideo:(slot,t)=>peers[slot-1]?.replaceVideo(t)??false,replaceAudio:(slot,t)=>peers[slot-1]?.replaceAudio(t)??false,get active(){return peers.some(p=>p.active)},get role(){return role}};
}
