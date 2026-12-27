// Browser-only DASH encoder. The selected program canvas is encoded, never the
// director's controls. Audio is routed from the selected, consenting camera,
// with silence during replay, or when there is no authorised microphone.
// Media is sent via bounded HTTPS requests; no persistent server process.
const WIDTH=1280,HEIGHT=720,FPS=30,MAX_MEDIA=2_900_000;
export const DASH_FORMAT={container:'webm',width:WIDTH,height:HEIGHT,frameRate:FPS,codecs:'vp8,opus'};
export function encodeBase64(bytes){
 let string='';for(let i=0;i<bytes.length;i+=16384)string+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(string);
}
export function joinBytes(a,b){const out=new Uint8Array(a.length+b.length);out.set(a);out.set(b,a.length);return out}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
export function openCastAudio(doc=globalThis.document){
 const Context=doc.defaultView?.AudioContext||doc.defaultView?.webkitAudioContext;
 if(!Context)throw Error('Bu tarayıcı yayın sesini işlemeyi desteklemiyor. Güncel Chrome kullanın.');
 const ctx=new Context({sampleRate:48000}),destination=ctx.createMediaStreamDestination(),silence=ctx.createConstantSource();
 silence.offset.value=0;silence.connect(destination);silence.start();
 let source=null,track=null,closed=false;
 // Resume directly in the click gesture, before any network operation.
 const resumed=ctx.resume();
 return {destination,async ready(){await resumed;if(ctx.state!=='running')throw Error('Yayın sesi başlatılamadı. Tarayıcı izinlerini kontrol edin.')},
  select(next){const chosen=next&&next.kind==='audio'&&next.readyState==='live'&&next.enabled&&!next.muted?next:null;if(chosen===track)return;try{source?.disconnect()}catch{}source=null;track=chosen;if(track){source=ctx.createMediaStreamSource(new MediaStream([track]));source.connect(destination)}},
  async close(){if(closed)return;closed=true;try{source?.disconnect();silence.stop();silence.disconnect();destination.stream.getTracks().forEach(t=>t.stop());await ctx.close()}catch{}}
 };
}
export async function loadCastEncoder(){
 if(!globalThis.VideoEncoder||!globalThis.AudioEncoder||!globalThis.MediaStreamTrack||!globalThis.HTMLCanvasElement?.prototype?.captureStream)throw Error('Doğrudan YouTube yayını için güncel masaüstü Chrome kullanın. iPhone 7 ek kamera olarak çalışabilir.');
 const media=await import('./vendor/cast/mediabunny.mjs');
 if(!await media.canEncodeVideo('vp8',{width:WIDTH,height:HEIGHT,bitrate:2_000_000})||!await media.canEncodeAudio('opus',{numberOfChannels:2,sampleRate:48000,bitrate:96_000}))throw Error('Bu cihaz VP8/Opus yayın kodlamasını desteklemiyor. Güncel Chrome ile tekrar deneyin.');
 return media;
}
export async function createCastLiveEncoder({doc=globalThis.document,media,audio,getCanvas,getAudioTrack,upload,onSegment=()=>{},onError=()=>{},now=Date.now}){
 const target=doc.createElement('canvas');target.width=WIDTH;target.height=HEIGHT;
 const ctx=target.getContext('2d',{alpha:false});if(!ctx)throw Error('Yayın görüntüsü hazırlanamadı.');
 const Quality=media.Quality;let stopped=false,failed=false,closed=false,timer=0,videoStream=null,out=null,header=null,init=null,seq=0,pending=0,lastManifest=0,queue=Promise.resolve(),initialWall=0;
 function fail(error){if(failed||stopped)return;failed=true;onError(error instanceof Error?error:Error(String(error)))}
 async function send(body){
  let last;for(let i=0;i<3;i++){try{return await upload(body)}catch(e){last=e;if(e?.permanent||stopped&&!closed)throw e;await delay(100*(2**i))}}throw last||Error('YouTube medya aktarımı başarısız.');
 }
 function enqueue(fn){if(stopped||failed)return;if(++pending>4){pending--;fail(Error('Yayın yükleme hızı yetersiz; medya kuyruğu doldu.'));return}queue=queue.then(async()=>{if(!failed)await fn()}).catch(e=>fail(e)).finally(()=>pending--)}
 async function manifest(number){const start=Math.max(1,number-3);await send({kind:'init',base64:encodeBase64(init)});await send({kind:'manifest',startNumber:start,availabilityStartTime:new Date(initialWall+(start-1)*2000).toISOString()});lastManifest=now()}
 const format=new media.WebMOutputFormat({appendOnly:true,minimumClusterDuration:1.8,
  onEbmlHeader(data){header=new Uint8Array(data)},
  onSegmentHeader(data){if(!header){fail(Error('WebM başlığı eksik.'));return}init=joinBytes(header,new Uint8Array(data));if(init.length>75_000)fail(Error('Yayın başlığı izin verilen boyutu aşıyor.'))},
  onCluster(data,_position,timestamp){if(!init){fail(Error('Yayın başlangıç dosyası eksik.'));return}const bytes=new Uint8Array(data);if(bytes.length>MAX_MEDIA){fail(Error('Yayın parçası çok büyük.'));return}const number=++seq;if(!initialWall)initialWall=now()-Math.round((timestamp||0)*1000)-2000;enqueue(async()=>{if(number===1||now()-lastManifest>30000)await manifest(number);const body={kind:'media',number,base64:encodeBase64(bytes)};let result;try{result=await send(body)}catch(e){if(e?.status!==409)throw e;await manifest(number);result=await send(body)}onSegment({number,bytes:bytes.length,timestamp,upstreamStatus:result?.upstreamStatus})})}
 });
 function frame(){if(stopped||failed)return;try{const source=getCanvas();if(!source?.width||!source?.height)throw Error('Program görüntüsü yok.');ctx.drawImage(source,0,0,WIDTH,HEIGHT);audio.select(getAudioTrack?.())}catch(e){fail(e)}}
 try{
  await audio.ready();frame();if(failed)throw Error('Program görüntüsü okunamadı.');
  videoStream=target.captureStream(FPS);const videoTrack=videoStream.getVideoTracks()[0],audioTrack=audio.destination.stream.getAudioTracks()[0];if(!videoTrack||!audioTrack)throw Error('Görüntü veya ses kanalı oluşturulamadı.');
  out=new media.Output({format,target:new media.NullTarget()});
  const v=new media.MediaStreamVideoTrackSource(videoTrack,{codec:'vp8',quality:new Quality({bitrate:2_000_000}),keyFrameInterval:2,latencyMode:'realtime',hardwareAcceleration:'prefer-software'},{frameRate:FPS});
  const a=new media.MediaStreamAudioTrackSource(audioTrack,{codec:'opus',quality:new Quality({bitrate:96_000})});
  v.errorPromise.catch(fail);a.errorPromise.catch(fail);out.addVideoTrack(v,{frameRate:FPS});out.addAudioTrack(a);
  await out.start();timer=setInterval(frame,1000/FPS);
 }catch(e){stopped=true;clearInterval(timer);try{await out?.cancel()}catch{}videoStream?.getTracks().forEach(t=>t.stop());await audio.close();throw e}
 return {async stop(){if(closed)return;closed=true;stopped=true;clearInterval(timer);try{await out.cancel()}catch{}videoStream.getTracks().forEach(t=>t.stop());await audio.close();await Promise.race([queue,delay(4000)])},get segments(){return seq}};
}
