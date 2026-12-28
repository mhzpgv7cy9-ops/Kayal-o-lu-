// Browser-only DASH encoder. The selected program canvas is encoded, never the
// director's controls. Audio is routed from the selected, consenting camera,
// with silence during replay, or when there is no authorised microphone.
// Media is sent via bounded HTTPS requests; no persistent server process.
const MAX_MEDIA=2_900_000;
export const DASH_FORMAT=Object.freeze({container:'webm',width:1280,height:720,frameRate:30,codecs:'vp8,opus'});
export const DASH_PROFILES=Object.freeze({
 '720p30':Object.freeze({...DASH_FORMAT,bitrate:1_200_000}),
 '1080p60':Object.freeze({...DASH_FORMAT,width:1920,height:1080,frameRate:60,bitrate:5_000_000})
});
export function dashProfile(value){return Object.prototype.hasOwnProperty.call(DASH_PROFILES,value)?DASH_PROFILES[value]:DASH_PROFILES['720p30']}

export function encodeBase64(bytes){
 let string='';for(let i=0;i<bytes.length;i+=16384)string+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(string);
}
export function joinBytes(a,b){const out=new Uint8Array(a.length+b.length);out.set(a);out.set(b,a.length);return out}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
export function openCastAudio(doc=globalThis.document){
 const Context=doc.defaultView?.AudioContext||doc.defaultView?.webkitAudioContext;
 if(!Context)throw Error('Bu tarayıcı yayın sesini işlemeyi desteklemiyor. Güncel Chrome kullanın.');
 const ctx=new Context({sampleRate:48000}),destination=ctx.createMediaStreamDestination(),silence=ctx.createConstantSource(),gain=ctx.createGain();gain.gain.value=1;gain.connect(destination);
 silence.offset.value=0;silence.connect(destination);silence.start();
 let source=null,track=null,closed=false,lastResume=0,lastGain=1;const resume=()=>{if(closed||doc.hidden||ctx.state==='running'||Date.now()-lastResume<2000)return;lastResume=Date.now();void ctx.resume().catch(()=>{})};doc.addEventListener?.('visibilitychange',resume);
 // Resume directly in the click gesture, before any network operation.
 const resumed=ctx.resume();
 return {destination,async ready(){await resumed;if(ctx.state!=='running')throw Error('Yayın sesi başlatılamadı. Tarayıcı izinlerini kontrol edin.')},
  select(next){resume();const chosen=next&&next.kind==='audio'&&next.readyState==='live'&&next.enabled&&!next.muted?next:null;if(chosen===track)return;try{source?.disconnect()}catch{}source=null;track=chosen;if(track){source=ctx.createMediaStreamSource(new MediaStream([track]));source.connect(gain)}},
  setGain(value){const n=Number(value),next=Number.isFinite(n)?Math.max(0,Math.min(1,n)):1;if(next===lastGain)return;lastGain=next;gain.gain.setTargetAtTime(next,ctx.currentTime,.015)},
  async close(){if(closed)return;closed=true;doc.removeEventListener?.('visibilitychange',resume);try{source?.disconnect();silence.stop();silence.disconnect();gain.disconnect();destination.stream.getTracks().forEach(t=>t.stop());await ctx.close()}catch{}}
 };
}
export async function loadCastEncoder(profile=dashProfile('720p30')){
 const {width:WIDTH,height:HEIGHT,frameRate:FPS,bitrate:VIDEO_BITRATE}=profile;
 if(!globalThis.VideoEncoder||!globalThis.AudioEncoder||!globalThis.MediaStreamTrack||!globalThis.HTMLCanvasElement?.prototype?.captureStream)throw Error('Doğrudan YouTube yayını için güncel masaüstü Chrome kullanın. iPhone 7 ek kamera olarak çalışabilir.');
 const supported=await VideoEncoder.isConfigSupported({codec:'vp8',width:WIDTH,height:HEIGHT,framerate:FPS,bitrate:VIDEO_BITRATE,latencyMode:'realtime'});
 if(!supported.supported)throw Error('Bu cihaz '+HEIGHT+'p / '+FPS+' FPS kodlayamıyor. Daha düşük kalite seçin.');
 const media=await import('./vendor/cast/mediabunny.mjs');
 if(!await media.canEncodeVideo('vp8',{width:WIDTH,height:HEIGHT,bitrate:VIDEO_BITRATE})||!await media.canEncodeAudio('opus',{numberOfChannels:2,sampleRate:48000,bitrate:96_000}))throw Error('Bu cihaz seçilen '+HEIGHT+'p / '+FPS+' FPS yayın kodlamasını desteklemiyor. 720p30 veya güncel Chrome ile tekrar deneyin.');
 return media;
}
// DASH supports overlapping HTTP PUTs. Keep the stream near real time even
// when a slow request stalls: bounded queue, recent segments first, no unbounded RAM.
export function createCastUploadQueue({send,onSegment=()=>{},onWarning=()=>{},onFatal=()=>{},now=Date.now,limit=10,parallel=3}){
 let waiting=[],running=new Set(),closed=false,dropped=0,lastWarning=0,failed=false;
 const warn=(message)=>{if(now()-lastWarning>=3000||!lastWarning){lastWarning=now();onWarning({message,dropped,queued:waiting.length,active:running.size})}};
 function pump(){
  if(closed||failed)return;
  while(running.size<parallel&&waiting.length){
   const item=waiting.shift();
   // Long-delayed segments no longer help live viewers. Drop a stale unsent segment
   // instead of failing the entire broadcast; fresh closed GOPs remain decodable.
   if(now()-item.created>20000){dropped++;warn('Aktarım yavaşladı; güncel görüntü korunuyor.');continue}
   let job;job=Promise.resolve().then(()=>send(item)).then(result=>{if(!closed)onSegment({number:item.number,bytes:item.bytes.length,timestamp:item.timestamp,upstreamStatus:result?.upstreamStatus,dropped,queued:waiting.length})}).catch(e=>{
    if(closed)return;
    if(e?.permanent&&![409,429].includes(e.status)){failed=true;waiting=[];onFatal(e);return}
    dropped++;warn('Aktarım gecikti; yayın yeni görüntülerle devam ediyor.');
   }).finally(()=>{running.delete(job);pump()});
   running.add(job)
  }
 }
 return {push(item){if(closed||failed)return;while(waiting.length>=limit){waiting.shift();dropped++;warn('Aktarım kuyruğu doldu; en güncel görüntüyle devam ediliyor.')}waiting.push({...item,created:now()});pump()},
  get state(){return {queued:waiting.length,active:running.size,dropped}},
  async close(){closed=true;waiting=[];await Promise.race([Promise.allSettled([...running]),delay(4000)])}
 }
}
export async function createCastLiveEncoder({doc=globalThis.document,media,audio,profile=dashProfile('720p30'),getCanvas,getAudioTrack,getAudioGain,upload,onSegment=()=>{},onWarning=()=>{},onError=()=>{},now=Date.now}){
 const {width:WIDTH,height:HEIGHT,frameRate:FPS,bitrate:VIDEO_BITRATE}=profile;
 const target=doc.createElement('canvas');target.width=WIDTH;target.height=HEIGHT;
 const ctx=target.getContext('2d',{alpha:false});if(!ctx)throw Error('Yayın görüntüsü hazırlanamadı.');
 const Quality=media.Quality;let stopped=false,failed=false,closed=false,timer=0,videoStream=null,out=null,header=null,init=null,seq=0,lastManifest=0,manifestPromise=null,initialWall=0;
 function fail(error){if(failed||stopped)return;failed=true;onError(error instanceof Error?error:Error(String(error)))}
 async function send(body){
  let last;for(let i=0;i<3;i++){if(stopped)throw Object.assign(Error('Yayın durduruldu.'),{permanent:true});try{return await upload(body)}catch(e){last=e;if(e?.permanent||stopped)throw e;if(i<2)await delay(250*(2**i))}}throw last||Error('YouTube medya aktarımı başarısız.');
 }
 function manifest(number,force=false){
  if(manifestPromise)return manifestPromise;
  if(!force&&lastManifest&&now()-lastManifest<30000)return Promise.resolve();
  const start=Math.max(1,number-3);
  manifestPromise=send({kind:'manifest',initialization:encodeBase64(init),startNumber:start,availabilityStartTime:new Date(initialWall+(start-1)*2000).toISOString()}).then(()=>{lastManifest=now()}).finally(()=>{manifestPromise=null});
  return manifestPromise
 }
 const queue=createCastUploadQueue({now,onSegment,onWarning,onFatal:fail,send:async item=>{
  await manifest(item.number);
  const body={kind:'media',number:item.number,base64:encodeBase64(item.bytes)};
  try{return await send(body)}catch(e){if(e?.status!==409)throw e;await manifest(item.number,true);return send(body)}
 }});
 const format=new media.WebMOutputFormat({appendOnly:true,minimumClusterDuration:1.8,
  onEbmlHeader(data){header=new Uint8Array(data)},
  onSegmentHeader(data){if(!header){fail(Error('WebM başlığı eksik.'));return}init=joinBytes(header,new Uint8Array(data));if(init.length>75_000)fail(Error('Yayın başlığı izin verilen boyutu aşıyor.'))},
  onCluster(data,_position,timestamp){if(!init){fail(Error('Yayın başlangıç dosyası eksik.'));return}const bytes=new Uint8Array(data);if(bytes.length>MAX_MEDIA){onWarning({message:'Bir görüntü parçası fazla büyük; güncel görüntüyle devam ediliyor.',dropped:1});return}const number=++seq;if(!initialWall)initialWall=now()-Math.round((timestamp||0)*1000)-2000;queue.push({number,bytes,timestamp})}
 });
 function frame(){if(stopped||failed)return;try{const source=getCanvas();if(!source?.width||!source?.height)throw Error('Program görüntüsü yok.');ctx.drawImage(source,0,0,WIDTH,HEIGHT);audio.select(getAudioTrack?.());audio.setGain?.(getAudioGain?.()??1)}catch(e){fail(e)}}
 try{
  await audio.ready();frame();if(failed)throw Error('Program görüntüsü okunamadı.');
  videoStream=target.captureStream(FPS);const videoTrack=videoStream.getVideoTracks()[0],audioTrack=audio.destination.stream.getAudioTracks()[0];if(!videoTrack||!audioTrack)throw Error('Görüntü veya ses kanalı oluşturulamadı.');
  out=new media.Output({format,target:new media.NullTarget()});
  const v=new media.MediaStreamVideoTrackSource(videoTrack,{codec:'vp8',quality:new Quality({bitrate:VIDEO_BITRATE}),keyFrameInterval:2,latencyMode:'realtime',hardwareAcceleration:FPS===60?'no-preference':'prefer-software'},{frameRate:FPS});
  const a=new media.MediaStreamAudioTrackSource(audioTrack,{codec:'opus',quality:new Quality({bitrate:96_000})});
  v.errorPromise.catch(fail);a.errorPromise.catch(fail);out.addVideoTrack(v,{frameRate:FPS});out.addAudioTrack(a);
  await out.start();timer=setInterval(frame,1000/FPS);
 }catch(e){stopped=true;clearInterval(timer);try{await out?.cancel()}catch{}videoStream?.getTracks().forEach(t=>t.stop());await audio.close();throw e}
 return {async stop(){if(closed)return;closed=true;stopped=true;clearInterval(timer);try{await out.cancel()}catch{}videoStream.getTracks().forEach(t=>t.stop());await audio.close();await queue.close()},get segments(){return seq}};
}
