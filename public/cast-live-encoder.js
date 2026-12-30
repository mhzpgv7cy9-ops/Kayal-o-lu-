// Browser-only DASH encoder. The selected program canvas is encoded, never the
// director's controls. Audio is routed from the selected, consenting camera,
// with silence during replay, or when there is no authorised microphone.
// Media is sent via bounded HTTPS requests; no persistent server process.
import {createCastVoiceProcessor,normalizeCastVoice,castVoiceEnabled,castVoiceSignalMissing} from './cast-voice.js?v=211';
import {createAdaptiveBitrate} from './cast-adaptive.js?v=232';
const MAX_MEDIA=2_900_000;
export const DASH_FORMAT=Object.freeze({container:'webm',width:1280,height:720,frameRate:30,codecs:'vp8,opus'});
export const DASH_PROFILES=Object.freeze({
 '720p30':Object.freeze({...DASH_FORMAT,bitrate:1_200_000}),
 '720p60':Object.freeze({...DASH_FORMAT,frameRate:60,bitrate:3_000_000}),
 '1080p30':Object.freeze({...DASH_FORMAT,width:1920,height:1080,bitrate:6_800_000}),
 '1080p60':Object.freeze({...DASH_FORMAT,width:1920,height:1080,frameRate:60,bitrate:6_800_000})
});
export const CAST_TV_PROFILE=Object.freeze({...DASH_PROFILES['720p30'],bitrate:2500000,tvOnly:true});
export function dashProfile(value){return Object.prototype.hasOwnProperty.call(DASH_PROFILES,value)?DASH_PROFILES[value]:DASH_PROFILES['720p30']}

export function encodeBase64(bytes){
 let string='';for(let i=0;i<bytes.length;i+=16384)string+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(string);
}
export function joinBytes(a,b){const out=new Uint8Array(a.length+b.length);out.set(a);out.set(b,a.length);return out}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
export function openCastAudio(doc=globalThis.document){
 const Context=doc.defaultView?.AudioContext||doc.defaultView?.webkitAudioContext;
 if(!Context)throw Error('Bu tarayıcı yayın sesini işlemeyi desteklemiyor. Güncel Chrome kullanın.');
 const ctx=new Context({sampleRate:48000}),destination=ctx.createMediaStreamDestination(),silence=ctx.createConstantSource(),gain=ctx.createGain(),meter=ctx.createAnalyser();gain.gain.value=1;meter.fftSize=1024;gain.connect(meter);meter.connect(destination);const samples=new Float32Array(meter.fftSize);
 silence.offset.value=0;silence.connect(destination);silence.start();
 let source=null,track=null,closed=false,lastResume=0,lastGain=1,voice=null,voiceKey='',voiceBypassed=false,missingChecks=0;const resume=()=>{if(closed||doc.hidden||ctx.state==='running'||Date.now()-lastResume<2000)return;lastResume=Date.now();void ctx.resume().catch(()=>{})};doc.addEventListener?.('visibilitychange',resume);
 // The default and emergency path are identical to the verified v204 graph:
 // microphone -> master gain -> meter -> outgoing MediaStream. Do not even
 // instantiate optional filters unless an operator explicitly selects them.
 function rawVoice(bypassed=false){
  voiceBypassed=bypassed;missingChecks=0;if(!voice)return;
  const old=voice;voice=null;
  try{source?.disconnect();source?.connect(gain)}finally{try{old.close()}catch{}}
 }
 function setVoice(value){
  const next=normalizeCastVoice(value),key=next.tone+'|'+next.isolation;
  if(key===voiceKey)return;voiceKey=key;voiceBypassed=false;missingChecks=0;
  if(!castVoiceEnabled(next)){rawVoice();return}
  try{
   if(!voice){voice=createCastVoiceProcessor(ctx,gain);voice.setSettings(next);source?.disconnect();source?.connect(voice.input)}
   else voice.setSettings(next)
  }catch{rawVoice(true)}
 }
 // Resume directly in the click gesture, before any network operation.
 const resumed=ctx.resume();
 return {destination,async ready(){await resumed;if(ctx.state!=='running')throw Error('Yayın sesi başlatılamadı. Tarayıcı izinlerini kontrol edin.')},
  select(next){resume();const chosen=next&&next.kind==='audio'&&next.readyState==='live'?next:null;if(chosen===track)return;try{source?.disconnect()}catch{}source=null;track=chosen;missingChecks=0;if(track){source=ctx.createMediaStreamSource(new MediaStream([track]));if(voice){try{source.connect(voice.input)}catch{rawVoice(true)}}else source.connect(gain)}},
  setVoice,
  level(){meter.getFloatTimeDomainData(samples);let sum=0;for(const v of samples)sum+=v*v;const output=Math.sqrt(sum/samples.length);
   if(voice&&track?.enabled&&!track.muted&&lastGain>0){if(castVoiceSignalMissing(voice.signalLevel?.()??0,output,lastGain)){if(++missingChecks>=2)rawVoice(true)}else missingChecks=0}
   else missingChecks=0;return output},
  get voiceBypassed(){return voiceBypassed},
  setGain(value){const n=Number(value),next=!track||!track.enabled||track.muted?0:Number.isFinite(n)?Math.max(0,Math.min(1,n)):1;if(next===lastGain)return;lastGain=next;gain.gain.setTargetAtTime(next,ctx.currentTime,.015)},
  async close(){if(closed)return;closed=true;doc.removeEventListener?.('visibilitychange',resume);try{source?.disconnect();voice?.close();silence.stop();silence.disconnect();gain.disconnect();meter.disconnect();destination.stream.getTracks().forEach(t=>t.stop());await ctx.close()}catch{}}
 };
}
// YouTube recommends 128 kbps for stereo. Prefer true CBR: a VBR target
// can undershoot substantially on speech or silence, even when configured correctly.
export const CAST_AUDIO_PROFILES=Object.freeze([
 Object.freeze({bitrate:128_000,mode:'constant'}),
 Object.freeze({bitrate:160_000,mode:'variable'}),
 Object.freeze({bitrate:128_000,mode:'variable'}),
 Object.freeze({bitrate:96_000,mode:'variable'})
]);
const castAudioCapabilities=new WeakMap();
// The variable-rate fallback deliberately omits bitrateMode, as older browser
// encoders used the working v206 default without accepting an explicit mode.
const castAudioQualityOptions=profile=>({bitrate:profile.bitrate,...(profile.mode==='constant'?{bitrateMode:'constant'}:{})});
export async function chooseCastAudioEncoding(media){
 if(castAudioCapabilities.has(media))return castAudioCapabilities.get(media);
 const chosen=(async()=>{
  for(const profile of CAST_AUDIO_PROFILES){
   try{
    if(profile.mode==='constant'&&typeof globalThis.AudioEncoder?.isConfigSupported==='function'){
     const check=await globalThis.AudioEncoder.isConfigSupported({codec:'opus',numberOfChannels:2,sampleRate:48000,bitrate:profile.bitrate,bitrateMode:'constant'});
     if(!check.supported||check.config?.bitrateMode!=='constant')continue;
    }
    const quality=new media.Quality(castAudioQualityOptions(profile));
    if(await media.canEncodeAudio('opus',{numberOfChannels:2,sampleRate:48000,quality}))return profile;
   }catch{}
  }
  throw Error('Bu cihaz Opus yayın sesini kodlayamıyor.');
 })();
 castAudioCapabilities.set(media,chosen);try{return await chosen}catch(e){castAudioCapabilities.delete(media);throw e}
}
export function createCastAudioBitrateMeter(){
 let bytes=0,seconds=0,kbps=null;
 return {packet(p){const n=p?.byteLength??p?.data?.byteLength,d=p?.duration;if(!Number.isFinite(n)||n<0||!Number.isFinite(d)||d<=0)return;bytes+=n;seconds+=d;if(seconds>=2){kbps=Math.round(bytes*8/seconds/1000*10)/10;bytes=0;seconds=0}},get kbps(){return kbps}};
}
// Prefer the Studio's Full HD target and constant-rate video, but keep a
// working legacy profile if a particular encoder cannot handle the higher rate.
const castVideoCapabilities=new WeakMap();
export async function chooseCastVideoEncoding(media,profile){
 let choices=castVideoCapabilities.get(media);if(!choices){choices=new Map();castVideoCapabilities.set(media,choices)}
 const key=[profile.width,profile.height,profile.frameRate,profile.bitrate,profile.tvOnly===true].join(':');if(choices.has(key))return choices.get(key);
 const chosen=(async()=>{
  const rates=[profile.bitrate,...(profile.tvOnly?[1_200_000]:profile.height===1080?[profile.frameRate===60?5_000_000:2_800_000]:[])];
  for(const bitrate of [...new Set(rates)])for(const mode of profile.tvOnly?['constant','variable']:profile.height===1080?['variable','constant']:['variable']){
   try{
    const cfg={codec:'vp8',width:profile.width,height:profile.height,framerate:profile.frameRate,bitrate,...(mode==='constant'?{bitrateMode:mode}:{}),latencyMode:'realtime',hardwareAcceleration:'no-preference'};
    const support=await globalThis.VideoEncoder.isConfigSupported(cfg);
    if(!support.supported||(mode==='constant'&&support.config?.bitrateMode!=='constant'))continue;
    const quality=new media.Quality({bitrate,...(mode==='constant'?{bitrateMode:mode}:{})});
    if(await media.canEncodeVideo('vp8',{width:profile.width,height:profile.height,quality}))return {bitrate,mode};
   }catch{}
  }
  throw Error('Bu cihaz '+profile.height+'p / '+profile.frameRate+' FPS kodlayamıyor. Daha düşük kalite seçin.');
 })();choices.set(key,chosen);try{return await chosen}catch(e){choices.delete(key);throw e}
}
export async function loadCastEncoder(profile=dashProfile('720p30')){
 if(!globalThis.VideoEncoder||!globalThis.AudioEncoder||!globalThis.MediaStreamTrack||!globalThis.HTMLCanvasElement?.prototype?.captureStream)throw Error('Doğrudan YouTube yayını için güncel masaüstü Chrome kullanın. iPhone 7 ek kamera olarak çalışabilir.');
 const media=await import('./vendor/cast/mediabunny.mjs');
 await chooseCastVideoEncoding(media,profile);await chooseCastAudioEncoding(media);return media;
}
// DASH supports overlapping HTTP PUTs. Keep the stream near real time even
// when a slow request stalls: bounded queue, recent segments first, no unbounded RAM.
export function createCastUploadQueue({send,onSegment=()=>{},onWarning=()=>{},onFatal=()=>{},onPressure=()=>{},now=Date.now,limit=10,parallel=3}){
 let waiting=[],running=new Set(),closed=false,dropped=0,lastWarning=0,failed=false;
 const warn=(message)=>{if(now()-lastWarning>=3000||!lastWarning){lastWarning=now();onWarning({message,dropped,queued:waiting.length,active:running.size})}};
 function pump(){
  if(closed||failed)return;
  while(running.size<parallel&&waiting.length){
   const item=waiting.shift(),sendStarted=now();
   // Long-delayed segments no longer help live viewers. Drop a stale unsent segment
   // instead of failing the entire broadcast; fresh closed GOPs remain decodable.
   if(now()-item.created>20000){dropped++;warn('Aktarım yavaşladı; güncel görüntü korunuyor.');continue}
   let job;job=Promise.resolve().then(()=>send(item)).then(result=>{if(!closed)onSegment({number:item.number,bytes:item.bytes.length,timestamp:item.timestamp,upstreamStatus:result?.upstreamStatus,dropped,queued:waiting.length,elapsedMs:Math.max(1,now()-sendStarted)})}).catch(e=>{
    if(closed)return;
    if(e?.permanent&&![409,429].includes(e.status)){failed=true;waiting=[];onFatal(e);return}
    dropped++;warn('Aktarım gecikti; yayın yeni görüntülerle devam ediyor.');
   }).finally(()=>{running.delete(job);pump()});
   running.add(job)
  }
 }
 return {push(item){if(closed||failed)return;while(waiting.length>=limit){waiting.shift();dropped++;warn('Aktarım kuyruğu doldu; en güncel görüntüyle devam ediliyor.')}waiting.push({...item,created:now()});if(running.size>=parallel)onPressure({queued:waiting.length,active:running.size});pump()},
  get state(){return {queued:waiting.length,active:running.size,dropped}},
  async close(){closed=true;waiting=[];await Promise.race([Promise.allSettled([...running]),delay(4000)])}
 }
}
// A native encoder can change target bitrate without replacing the muxer,
// manifest, audio clock, or YouTube session. The resolution/FPS remain fixed even when manually adjusting the live bitrate.
export function makeAdaptiveVideo({media,profile,target,videoMode='variable',hardwareAcceleration='no-preference',now=()=>performance.now(),onPacket=()=>{},onError=()=>{}}){
 const source=new media.EncodedVideoPacketSource('vp8'),config={codec:'vp8',width:profile.width,height:profile.height,framerate:profile.frameRate,bitrate:profile.bitrate,bitrateMode:videoMode,latencyMode:'realtime',hardwareAcceleration};
 let desired=config.bitrate,applied=config.bitrate,pending=0,chain=Promise.resolve(),startedAt=null,nextKey=0,lastTimestamp=-1,closed=false,metadataSent=false,forced=true;
 const encoder=new VideoEncoder({output:(chunk,meta)=>{if(closed)return;try{onPacket(chunk);const packet=media.EncodedPacket.fromEncodedChunk(chunk);const first=metadataSent?undefined:meta?.decoderConfig?meta:{decoderConfig:{codec:'vp8',codedWidth:profile.width,codedHeight:profile.height}};metadataSent=true;pending++;chain=chain.then(()=>source.add(packet,first)).catch(onError).finally(()=>{pending--})}catch(e){onError(e)}},error:onError});
 encoder.configure(config);
 function timestampAt(t){return Math.round(Math.floor((t-(startedAt??t))*profile.frameRate/1000+.02)*1000000/profile.frameRate)}
 function ready(){return !closed&&encoder.state==='configured'&&encoder.encodeQueueSize<5&&pending<10&&timestampAt(now())>lastTimestamp}
 function submit(frameSource=target){
  if(!ready())return false;
  const t=now();if(startedAt===null)startedAt=t;const timestamp=timestampAt(t);if(timestamp<=lastTimestamp)return false;
  try{
   const boundary=timestamp>=nextKey;if(desired!==applied&&encoder.encodeQueueSize===0&&boundary){try{encoder.configure({...config,bitrate:desired});applied=desired;forced=true}catch{desired=applied}}
   const keyFrame=forced||boundary;if(keyFrame){nextKey=(Math.floor(timestamp/2000000)+1)*2000000;forced=false}
   const frame=new VideoFrame(frameSource,{timestamp,duration:Math.round(1000000/profile.frameRate)});
   try{encoder.encode(frame,{keyFrame})}finally{frame.close()}
   lastTimestamp=timestamp;return true
  }catch(e){onError(e);return false}
 }
 return {source,submit,ready,setBitrate(value){desired=value},get bitrate(){return applied},close(){closed=true;try{encoder.close()}catch{}}};
}
export async function createCastLiveEncoder({doc=globalThis.document,media,audio,profile=dashProfile('720p30'),getCanvas,getAudioTrack,getAudioGain,getVoiceSettings,audioProfile=null,videoMode='variable',hardwareAcceleration='no-preference',upload,onSegment=()=>{},onWarning=()=>{},onError=()=>{},onAdaptive=()=>{},onFrameStats=()=>{},onAudioState=()=>{},adaptive=false,initialBitrate=profile.bitrate,initialCeiling=profile.bitrate,now=Date.now}){
 const {width:WIDTH,height:HEIGHT,frameRate:FPS,bitrate:VIDEO_BITRATE}=profile;
 const target=doc.createElement('canvas');target.width=WIDTH;target.height=HEIGHT;
 const ctx=target.getContext('2d',{alpha:false});if(!ctx)throw Error('Yayın görüntüsü hazırlanamadı.');
 const Quality=media.Quality,audioBitrateMeter=createCastAudioBitrateMeter(),audioEncoding=audioProfile||await chooseCastAudioEncoding(media);let adaptiveVideo=null,adaptiveController=null,reportedDrops=0,encodedFrames=0,encodedVideoBytes=0,lastFrameReport=now(),lastAudioReport=0;const noteFrame=packet=>{encodedFrames++;const bytes=packet?.byteLength??packet?.data?.byteLength;if(Number.isFinite(bytes)&&bytes>=0)encodedVideoBytes+=bytes};let stopped=false,failed=false,closed=false,timer=0,videoStream=null,out=null,header=null,init=null,seq=0,lastManifest=0,manifestPromise=null,initialWall=0;
 function fail(error){if(failed||stopped)return;failed=true;onError(error instanceof Error?error:Error(String(error)))}
 async function send(body){
  let last;for(let i=0;i<3;i++){if(stopped)throw Object.assign(Error('Yayın durduruldu.'),{permanent:true});try{return await upload(body)}catch(e){last=e;if(e?.permanent||e?.status===429||stopped)throw e;if(i<2)await delay(250*(2**i))}}throw last||Error('YouTube medya aktarımı başarısız.');
 }
 function manifest(number,force=false){
  if(manifestPromise)return manifestPromise;
  if(!force&&lastManifest&&now()-lastManifest<30000)return Promise.resolve();
  const start=Math.max(1,number-3);
  manifestPromise=send({kind:'manifest',initialization:encodeBase64(init),startNumber:start,availabilityStartTime:new Date(initialWall+(start-1)*2000).toISOString()}).then(()=>{lastManifest=now()}).finally(()=>{manifestPromise=null});
  return manifestPromise
 }
 if(adaptive)adaptiveController=createAdaptiveBitrate({initial:initialBitrate,maximum:VIDEO_BITRATE,initialCeiling,now,onChange:v=>{adaptiveVideo?.setBitrate(v.bitrate);onAdaptive(v)}});
 const queue=createCastUploadQueue({now,onSegment:s=>{adaptiveController?.sample({...s,dropped:Math.max(0,s.dropped-reportedDrops)});reportedDrops=s.dropped;onSegment(s)},onWarning:w=>{adaptiveController?.warning();onWarning(w)},onFatal:fail,onPressure:q=>{if(q.queued>=1)adaptiveController?.pressure('Aktarım birikiyor; akıcılık için hız düşürüldü')},send:async item=>{
  await manifest(item.number);
  const body={kind:'media',number:item.number,base64:encodeBase64(item.bytes)};
  try{return await send(body)}catch(e){if(e?.status!==409)throw e;await manifest(item.number,true);return send(body)}
 }});
 const format=new media.WebMOutputFormat({appendOnly:true,minimumClusterDuration:1.8,
  onEbmlHeader(data){header=new Uint8Array(data)},
  onSegmentHeader(data){if(!header){fail(Error('WebM başlığı eksik.'));return}init=joinBytes(header,new Uint8Array(data));if(init.length>75_000)fail(Error('Yayın başlığı izin verilen boyutu aşıyor.'))},
  onCluster(data,_position,timestamp){if(!init){fail(Error('Yayın başlangıç dosyası eksik.'));return}const bytes=new Uint8Array(data),number=++seq;if(bytes.length>MAX_MEDIA){adaptiveController?.warning();onWarning({message:'Bir görüntü parçası fazla büyük; güncel görüntüyle devam ediliyor.',dropped:1});return}if(!initialWall)initialWall=now()-Math.round((timestamp||0)*1000)-2000;queue.push({number,bytes,timestamp})}
 });
 function frame(){if(stopped||failed)return;try{
  const track=getAudioTrack?.(),volume=getAudioGain?.()??1;audio.select(track);audio.setVoice?.(getVoiceSettings?.());audio.setGain?.(volume);
  const t=now();if(t-lastAudioReport>=1000){lastAudioReport=t;onAudioState({connected:!!track&&track.readyState==='live',muted:!track?.enabled||!!track?.muted||volume<=0,level:audio.level?.()??0,voiceBypassed:audio.voiceBypassed===true,encodedKbps:audioBitrateMeter.kbps,targetKbps:audioEncoding.bitrate/1000,bitrateMode:audioEncoding.mode})}if(t-lastFrameReport>=5000){const stats={fps:Math.round(encodedFrames*1000/(t-lastFrameReport)),target:FPS,kbps:Math.round(encodedVideoBytes*8/(t-lastFrameReport))};onFrameStats(stats);adaptiveController?.sampleEncoder(stats);lastFrameReport=t;encodedFrames=0;encodedVideoBytes=0}
  if(adaptiveVideo&&!adaptiveVideo.ready())return;
  const source=getCanvas();if(!source?.width||!source?.height)throw Error('Program görüntüsü yok.');
  if(adaptiveVideo&&source.width===WIDTH&&source.height===HEIGHT)adaptiveVideo.submit(source);
  else{ctx.drawImage(source,0,0,WIDTH,HEIGHT);adaptiveVideo?.submit()}
 }catch(e){fail(e)}}
 try{
  await audio.ready();frame();if(failed)throw Error('Program görüntüsü okunamadı.');
  const audioTrack=audio.destination.stream.getAudioTracks()[0];if(!audioTrack)throw Error('Ses kanalı oluşturulamadı.');
  out=new media.Output({format,target:new media.NullTarget()});
  let v;
  if(adaptive){adaptiveVideo=makeAdaptiveVideo({media,profile:{...profile,bitrate:initialBitrate},target,videoMode,hardwareAcceleration,onPacket:noteFrame,onError:fail});v=adaptiveVideo.source}
  else{videoStream=target.captureStream(FPS);const videoTrack=videoStream.getVideoTracks()[0];if(!videoTrack)throw Error('Görüntü kanalı oluşturulamadı.');v=new media.MediaStreamVideoTrackSource(videoTrack,{codec:'vp8',quality:new Quality({bitrate:initialBitrate,...(videoMode==='constant'?{bitrateMode:videoMode}:{})}),keyFrameInterval:2,latencyMode:'realtime',hardwareAcceleration,onEncodedPacket:noteFrame},{frameRate:FPS});v.errorPromise.catch(fail)}
  const a=new media.MediaStreamAudioTrackSource(audioTrack,{codec:'opus',quality:new Quality(castAudioQualityOptions(audioEncoding)),onEncodedPacket:p=>audioBitrateMeter.packet(p)},adaptive?{timestampBase:'zero'}:{});
  a.errorPromise.catch(fail);out.addVideoTrack(v,{frameRate:FPS});out.addAudioTrack(a);
  await out.start();frame();timer=setInterval(frame,adaptive?Math.max(8,1000/FPS*.68):1000/FPS);
 }catch(e){stopped=true;clearInterval(timer);adaptiveVideo?.close();try{await out?.cancel()}catch{}videoStream?.getTracks().forEach(t=>t.stop());await audio.close();throw e}
 return {get canAdjust(){return !!adaptiveController},setVideoCeiling:value=>adaptiveController?.setCeiling(value)??false,relievePressure:reason=>adaptiveController?.pressure(reason)??false,async stop(){if(closed)return;closed=true;stopped=true;clearInterval(timer);adaptiveVideo?.close();try{await out.cancel()}catch{}videoStream?.getTracks().forEach(t=>t.stop());await audio.close();await queue.close()},get segments(){return seq}};
}
