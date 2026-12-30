// The bulletin uses the publishing device's existing program output, not a second encoder.
export const CAST_BULLETIN_URL='/media/cast-news-bulletin.mp4';
export function bulletinAllowed({startedAt=0,running=false,panel=false,replaying=false,advertising=false}={}){return Number.isSafeInteger(startedAt)&&startedAt>0&&!running&&panel&&!replaying&&!advertising}
// Only TV media uses this mild clean-up; commentary/headset graph remains untouched.
export function connectTvCleanAudio(ctx,source,dest){
 if(!ctx.createBiquadFilter||!ctx.createDynamicsCompressor){source.connect(dest);return source}
 let high,low,comp,level;
 try{
  high=ctx.createBiquadFilter();high.type='highpass';high.frequency.value=65;high.Q.value=.707;
  low=ctx.createBiquadFilter();low.type='lowpass';low.frequency.value=10000;low.Q.value=.707;
  comp=ctx.createDynamicsCompressor();comp.threshold.value=-5;comp.knee.value=3;comp.ratio.value=12;comp.attack.value=.004;comp.release.value=.12;
  level=ctx.createGain();level.gain.value=.79;source.connect(high);high.connect(low);low.connect(comp);comp.connect(level);level.connect(dest);return level;
 }catch{try{source.disconnect()}catch{}for(const n of [high,low,comp,level])try{n?.disconnect()}catch{}source.connect(dest);return source}
}
export function createCastBulletin(doc,{onStatus=()=>{},onMonitorStatus=()=>{},onEnd=()=>{},onChange=()=>{}}={}){
 const video=doc.createElement('video');video.className='broadcast-source';video.playsInline=true;video.setAttribute('playsinline','');video.preload='auto';video.loop=false;
 // Safari's Web Audio graph can be silent even when its state is "running".
 // Monitor the same clip on the native media-audio channel independently of
 // the program graph. Never feed the native monitor back into the encoder.
 const nativeAudio=doc.createElement('audio');nativeAudio.hidden=true;nativeAudio.preload='none';nativeAudio.playsInline=true;nativeAudio.setAttribute('playsinline','');nativeAudio.muted=true;
 const Context=doc.defaultView?.AudioContext||doc.defaultView?.webkitAudioContext;
 let title='HABER BÜLTENİ',ctx=null,source=null,dest=null,monitorGain=null,monitoring=false,key='',ready=false,token=0,armed=false,wanted=false,attempt=0,nativeStarted=false,nativePending=false,nativeFailed=false,dying=false,continuousMode=false;
 function silenceGain(){if(monitorGain)monitorGain.gain.value=0;monitoring=false}
 function stopNative(clear=false){++attempt;nativeStarted=nativePending=false;nativeAudio.muted=true;try{if(!nativeAudio.paused)nativeAudio.pause()}catch{}if(clear){nativeAudio.removeAttribute('src');try{nativeAudio.load()}catch{}nativeFailed=false}}
 function syncNative(){if(!wanted||!nativeStarted||nativeAudio.paused||!Number.isFinite(video.currentTime)||!Number.isFinite(nativeAudio.currentTime)||nativeAudio.readyState<1)return;if(Math.abs(nativeAudio.currentTime-video.currentTime)>.25)try{nativeAudio.currentTime=video.currentTime}catch{}}
 function fallbackMonitor(){if(!wanted||!ready||!nativeFailed||nativeStarted||!ctx||ctx.state!=='running')return;try{monitorGain.gain.value=1;monitoring=true}catch{}}
 async function playNative(fromGesture=false){
  if(!key||!wanted||nativePending)return;
  if(fromGesture)nativeFailed=false;
  if(nativeFailed)return;
  if(nativeStarted&&!nativeAudio.paused){silenceGain();syncNative();return}
  const n=token, a=++attempt;nativePending=true;silenceGain();
  try{
   if(nativeAudio.src!==video.src){nativeAudio.crossOrigin=video.crossOrigin;nativeAudio.src=video.src}
   if(Number.isFinite(video.currentTime)&&nativeAudio.readyState>=1)try{nativeAudio.currentTime=video.currentTime}catch{}
   nativeAudio.muted=false;nativeAudio.volume=1;
   await nativeAudio.play();
   if(n!==token||a!==attempt||!wanted)return;
   nativePending=false;nativeStarted=true;nativeFailed=false;silenceGain();syncNative();onMonitorStatus('Telefonun yerel medya oynatıcısı açık.');
  }catch(e){
   if(n!==token||a!==attempt||!wanted)return;
   nativePending=false;nativeStarted=false;nativeFailed=true;nativeAudio.muted=true;fallbackMonitor();onMonitorStatus('Önizleme sesi tarayıcıda açılamadı. Telefonda sesi aç düğmesine dokunun; medya sesini ve sessiz modu kontrol edin.');
  }
 }
 function monitor(value,{fromGesture=false}={}){
  wanted=!!value&&!dying;
  if(!wanted){silenceGain();if(nativeStarted||nativePending||!nativeAudio.paused)stopNative();return}
  if(!key||!ready&&!fromGesture)return;
  if(continuousMode&&ctx?.state==='running'&&monitorGain&&!/iPhone|iPad|iPod/i.test(doc.defaultView?.navigator?.userAgent||'')){if(nativeStarted||nativePending)stopNative();monitorGain.gain.value=1;monitoring=true;return}
  if(!fromGesture&&(video.paused||video.readyState<2)){silenceGain();if(nativeStarted||nativePending)stopNative();return}
  if(nativeStarted&&nativeAudio.paused)nativeStarted=false;
  if(fromGesture||!nativeStarted&&!nativeFailed)void playNative(fromGesture);else if(nativeFailed)fallbackMonitor();else syncNative();
 }
 function reset(){++token;const changed=ready||key;ready=false;key='';wanted=false;silenceGain();stopNative(true);video.pause();video.removeAttribute('src');video.load();if(changed)onChange()}
 async function arm(){if(!Context)throw Error('Bu tarayıcı haber sesini desteklemiyor.');if(!ctx){let next;try{next=new Context({sampleRate:48000})}catch{next=new Context()}try{const out=next.createMediaStreamDestination(),src=next.createMediaElementSource(video);const clean=connectTvCleanAudio(next,src,out);const gain=next.createGain();gain.gain.value=0;clean.connect(gain);gain.connect(next.destination);ctx=next;source=src;dest=out;monitorGain=gain}catch(e){void next.close().catch(()=>{});throw e}}await ctx.resume();if(ctx.state!=='running')throw Error('Haber sesini yayıncı cihazda açın.');armed=true;return true}
 async function begin(url,id,{fromGesture=false,listen=false,startAt=0,name='HABER BÜLTENİ',continuous=false}={}){if(!id||!url||key===id)return;reset();continuousMode=continuous;key=id;title=String(name||'HABER BÜLTENİ').slice(0,100);const n=++token;if(!fromGesture&&(!armed||ctx?.state!=='running')){onStatus('Haber sesi hazır değil. Yayıncı cihazda Haber sesini hazırla düğmesine dokunun.');onEnd('error');return}
  video.muted=false;video.crossOrigin=url.startsWith('https://upload.wikimedia.org/')?'anonymous':null;video.src=url;
  try{const soundReady=fromGesture?arm():Promise.resolve();const started=video.play();if(listen&&fromGesture){wanted=true;if(!continuousMode||/iPhone|iPad|iPod/i.test(doc.defaultView?.navigator?.userAgent||''))void playNative(true)}await Promise.all([soundReady,started]);if(n!==token)return;if(startAt>0&&Number.isFinite(video.duration)){try{video.currentTime=Math.min(Math.max(0,video.duration-.1),startAt)}catch{}}if(ctx.state!=='running'||!dest?.stream.getAudioTracks()?.some(t=>t.readyState==='live'))throw Error('Haber ses kanalı hazır değil.');ready=true;onStatus(title+' OYNUYOR · Ses program çıkışında.');if(wanted)monitor(true);onChange()}catch(e){if(n!==token)return;monitor(false);onStatus('Haber oynatılamadı; kamera ve mikrofon korunuyor. '+(e.message||''));onEnd('error')}}
 function frame(){if(!key||!ready||ctx?.state!=='running'||video.paused||video.readyState<2||!video.videoWidth)return null;return {media:video,name:title}}
 function track({continuous=false}={}){return (frame()||continuous&&armed&&ctx?.state==='running')?dest?.stream.getAudioTracks()?.find(t=>t.readyState==='live')||null:null}
 video.addEventListener('ended',()=>{if(key){monitor(false);onStatus('Haber bülteni bitti; normal TV ekranına dönüldü.');onEnd('ended')}});
 video.addEventListener('error',()=>{if(key){monitor(false);onStatus('Haber videosu açılamadı; kamera ve mikrofon korunuyor.');onEnd('error')}});
 video.addEventListener('waiting',()=>{silenceGain();stopNative();onChange()});video.addEventListener('playing',()=>{if(wanted&&ready)monitor(true);onChange()});
 video.addEventListener('timeupdate',syncNative);video.addEventListener('seeking',()=>{silenceGain();stopNative()});video.addEventListener('seeked',()=>{if(wanted&&ready)monitor(true)});
 nativeAudio.addEventListener('ended',()=>{if(wanted&&key&&!video.ended){nativeStarted=false;nativeFailed=true;fallbackMonitor()}});nativeAudio.addEventListener('error',()=>{if(wanted&&key){nativeStarted=nativePending=false;nativeFailed=true;nativeAudio.muted=true;fallbackMonitor()}});
 function dispose(){dying=true;reset();try{source?.disconnect();dest?.stream.getAudioTracks().forEach(t=>t.stop());void ctx?.close().catch(()=>{})}catch{}ctx=source=dest=monitorGain=null;armed=false}
 return {video,nativeAudio,arm,begin,frame,track,reset,monitor,dispose,get key(){return key},get armed(){return armed&&ctx?.state==='running'}};
}
