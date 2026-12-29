// The bulletin uses the publishing device's existing program output, not a second encoder.
export const CAST_BULLETIN_URL='/media/cast-news-bulletin.mp4';
export function bulletinAllowed({startedAt=0,running=false,panel=false,replaying=false,advertising=false}={}){return Number.isSafeInteger(startedAt)&&startedAt>0&&!running&&panel&&!replaying&&!advertising}
export function createCastBulletin(doc,{onStatus=()=>{},onEnd=()=>{},onChange=()=>{}}={}){
 const video=doc.createElement('video');video.className='broadcast-source';video.playsInline=true;video.setAttribute('playsinline','');video.preload='metadata';video.loop=false;
 const Context=doc.defaultView?.AudioContext||doc.defaultView?.webkitAudioContext;
 let ctx=null,source=null,dest=null,monitorGain=null,monitoring=false,key='',ready=false,token=0,armed=false;
 function silenceMonitor(){if(monitorGain)monitorGain.gain.value=0;monitoring=false}
 function monitor(value){if(!value){silenceMonitor();return}if(!ready||monitoring||!ctx||ctx.state!=='running')return;try{monitorGain.gain.value=1;monitoring=true}catch{}}
 function reset(){++token;const changed=ready||key;ready=false;key='';silenceMonitor();video.pause();video.removeAttribute('src');video.load();if(changed)onChange()}
 async function arm(){if(!Context)throw Error('Bu tarayıcı haber sesini desteklemiyor.');if(!ctx){const next=new Context();try{const out=next.createMediaStreamDestination(),src=next.createMediaElementSource(video);src.connect(out);const gain=next.createGain();gain.gain.value=0;src.connect(gain);gain.connect(next.destination);ctx=next;source=src;dest=out;monitorGain=gain}catch(e){void next.close().catch(()=>{});throw e}}await ctx.resume();if(ctx.state!=='running')throw Error('Haber sesini yayıncı cihazda açın.');armed=true;return true}
 async function begin(url,id,{fromGesture=false}={}){if(!id||!url||key===id)return;reset();key=id;const n=++token;if(!fromGesture&&(!armed||ctx?.state!=='running')){onStatus('Haber sesi hazır değil. Yayıncı cihazda Haber sesini hazırla düğmesine dokunun.');onEnd();return}
  video.muted=false;video.src=url;
  try{const soundReady=fromGesture?arm():Promise.resolve();const started=video.play();await Promise.all([soundReady,started]);if(n!==token)return;if(ctx.state!=='running'||!dest?.stream.getAudioTracks()?.some(t=>t.readyState==='live'))throw Error('Haber ses kanalı hazır değil.');ready=true;onStatus('HABER BÜLTENİ OYNUYOR · Ses program çıkışında.');onChange()}catch(e){if(n!==token)return;onStatus('Haber oynatılamadı; kamera ve mikrofon korunuyor. '+(e.message||''));onEnd()}}
 function frame(){if(!key||!ready||ctx?.state!=='running'||video.paused||video.readyState<2||!video.videoWidth)return null;return {media:video,name:'HABER BÜLTENİ'}}
 function track(){return frame()?dest?.stream.getAudioTracks()?.find(t=>t.readyState==='live')||null:null}
 video.addEventListener('ended',()=>{if(key){onStatus('Haber bülteni bitti; normal TV ekranına dönüldü.');onEnd()}});
 video.addEventListener('error',()=>{if(key){onStatus('Haber videosu açılamadı; kamera ve mikrofon korunuyor.');onEnd()}});
 video.addEventListener('waiting',()=>onChange());video.addEventListener('playing',()=>onChange());
 function dispose(){reset();try{source?.disconnect();dest?.stream.getAudioTracks().forEach(t=>t.stop());void ctx?.close().catch(()=>{})}catch{}ctx=source=dest=monitorGain=null;armed=false}
 return {video,arm,begin,frame,track,reset,monitor,dispose,get armed(){return armed&&ctx?.state==='running'}};
}
