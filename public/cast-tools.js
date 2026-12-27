// Cast production tools. No streaming keys or video uploads are handled here.
const validId=/^[A-Za-z0-9-]{1,80}$/;
export function castOverlayURL(origin,match){
 if(!match||!validId.test(match.id||''))return '';
 const u=new URL('/cast-overlay.html',origin);
 u.searchParams.set('match',match.id);
 if(/^\d{4}-\d{2}-\d{2}/.test(String(match.date||'')))u.searchParams.set('date',match.date.slice(0,10));
 if(match.home&&match.away){u.searchParams.set('home',String(match.home).slice(0,100));u.searchParams.set('away',String(match.away).slice(0,100))}
 return u.href;
}
export function youtubeVideoID(value){
 const s=String(value||'').trim();if(/^[\w-]{11}$/.test(s))return s;
 try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)return '';
 let id='';if(u.hostname==='youtu.be')id=u.pathname.slice(1).split('/')[0];
 else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)){
  if(u.pathname==='/watch')id=u.searchParams.get('v')||'';
  else if(/^\/(live|embed|shorts)\//.test(u.pathname))id=u.pathname.split('/')[2];
 }return /^[\w-]{11}$/.test(id)?id:''}catch{return ''}
}
export function clipMime(Recorder){
 if(!Recorder||typeof Recorder.isTypeSupported!=='function')return '';
 return ['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>Recorder.isTypeSupported(t))||'';
}
export function makeLocalClip(canvas,audio,onDone,onError,{Recorder=globalThis.MediaRecorder,maxMs=30000}={}){
 if(!Recorder||typeof canvas.captureStream!=='function')throw new Error('Bu cihazda grafiklerle video kaydı desteklenmiyor.');
 const output=canvas.captureStream(30);const videoTracks=output.getVideoTracks();let recorder,chunks=[],timer,ended=false;
 try{
  for(const track of audio||[])if(track.readyState==='live')output.addTrack(track);
  const mimeType=clipMime(Recorder);recorder=new Recorder(output,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:4000000,audioBitsPerSecond:128000});
  const release=()=>{clearTimeout(timer);for(const t of videoTracks)t.stop()};
  const stop=()=>{if(!ended&&recorder.state!=='inactive')recorder.stop()};
  recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
  recorder.onerror=()=>{ended=true;release();onError('Klip kaydedilemedi. PNG kareyi kaydedebilirsin.')};
  recorder.onstop=()=>{if(ended)return;ended=true;release();const blob=new Blob(chunks,{type:recorder.mimeType||mimeType||'video/webm'});chunks=[];if(blob.size)onDone(blob);else onError('Kayıt boş geldi.')};
  recorder.start(1000);timer=setTimeout(stop,Math.max(1000,Math.min(maxMs,30000)));return {stop};
 }catch(e){for(const t of videoTracks)t.stop();throw e}
}
