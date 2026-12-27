// Local rolling replay, never a recording started after the button is tapped.
// Only compressed images are retained. No audio capture, network or media upload.
export const REPLAY_WINDOW_MS=30000;
export const REPLAY_FRAME_MS=100;
export const REPLAY_RING_BYTES=12*1024*1024; // replay snapshot + ring <= 24 MiB
export const REPLAY_WIDTH=854,REPLAY_HEIGHT=480;
const MIN_READY_MS=1000;
const MAX_GAP_MS=600;
const nowDefault=()=>performance.now();
export class RollingReplayFrames{
 constructor({windowMs=REPLAY_WINDOW_MS,intervalMs=REPLAY_FRAME_MS,maxBytes=REPLAY_RING_BYTES}={}){this.windowMs=windowMs;this.intervalMs=intervalMs;this.maxBytes=maxBytes;this.frames=[];this.bytes=0}
 clear(){this.frames=[];this.bytes=0}
 removeFirst(){const f=this.frames.shift();if(f)this.bytes-=f.blob.size}
 trim(now){while(this.frames.length&&this.frames[0].at<now-this.windowMs)this.removeFirst()}
 append(frame){
  if(!frame||!Number.isFinite(frame.at)||!frame.blob||!Number.isFinite(frame.blob.size)||frame.blob.size<1||frame.blob.size>this.maxBytes)return false;
  const last=this.frames.at(-1);
  if(last&&frame.at<=last.at)return false;
  // If capture has been suspended (e.g. page background or lost camera), keep
  // only continuous recent footage rather than presenting a frozen "30s".
  if(last&&frame.at-last.at>Math.max(MAX_GAP_MS,this.intervalMs*5))this.clear();
  this.frames.push(frame);this.bytes+=frame.blob.size;this.trim(frame.at);
  const countCap=Math.ceil(this.windowMs/this.intervalMs)+1;
  while(this.frames.length>countCap||this.bytes>this.maxBytes)this.removeFirst();
  return true
 }
 duration(){if(this.frames.length<2)return 0;return Math.min(this.windowMs,this.frames.at(-1).at-this.frames[0].at+this.intervalMs)}
 snapshot(now){this.trim(now);return this.frames.slice()}
}
function sourceSize(source){
 if(!source)return null;
 if(typeof source.readyState==='number'){
  if(source.readyState<2||source.paused===true||source.ended===true)return null;
  return source.videoWidth>0&&source.videoHeight>0?[source.videoWidth,source.videoHeight]:null
 }
 return source.width>0&&source.height>0?[source.width,source.height]:null
}
function fitSize(w,h){
 const ratio=Math.min(1,REPLAY_WIDTH/w,REPLAY_HEIGHT/h);
 return [Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio))]
}
function jpeg(canvas,quality=.58){
 return new Promise((resolve,reject)=>{
  if(typeof canvas.toBlob!=='function'){reject(Error('Bu tarayıcı yerel tekrar belleğini desteklemiyor.'));return}
  const timer=setTimeout(()=>reject(Error('Kare kaydı zaman aşımına uğradı.')),1200);
  try{canvas.toBlob(blob=>{clearTimeout(timer);blob?resolve(blob):reject(Error('Kare kaydedilemedi.'))},'image/jpeg',quality)}
  catch(error){clearTimeout(timer);reject(error)}
 })
}
async function openFrame(blob,doc){
 if(typeof globalThis.createImageBitmap==='function'){
  try{const image=await createImageBitmap(blob);return {image,width:image.width,height:image.height,close:()=>image.close()}}catch{}
 }
 if(!globalThis.URL?.createObjectURL)throw Error('Bu cihaz tekrar karelerini açamıyor.');
 const url=URL.createObjectURL(blob),image=doc.createElement('img');let timer;
 try{
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('Tekrar karesi açılamadı.'));timer=setTimeout(()=>reject(Error('Tekrar karesi açılamadı.')),4000);image.src=url});
  return {image,width:image.naturalWidth,height:image.naturalHeight,close:()=>{image.onload=null;image.onerror=null;image.removeAttribute('src');URL.revokeObjectURL(url)}}
 }catch(e){image.onload=null;image.onerror=null;image.removeAttribute('src');URL.revokeObjectURL(url);throw e}finally{clearTimeout(timer)}
}
function frameAt(frames,elapsed){
 const target=frames[0].at+elapsed;let lo=0,hi=frames.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(frames[mid].at<=target)lo=mid;else hi=mid-1}return lo
}
function drawContained(canvas,decoded){
 const ctx=canvas.getContext('2d');
 if(!ctx||!decoded.width||!decoded.height)throw Error('Tekrar karesi görüntülenemedi.');
 const ratio=Math.min(canvas.width/decoded.width,canvas.height/decoded.height),w=decoded.width*ratio,h=decoded.height*ratio;
 ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(decoded.image,(canvas.width-w)/2,(canvas.height-h)/2,w,h)
}
export function createCastReplay({doc=globalThis.document,now=nowDefault,onChange=()=>{},continueCaptureDuringReplay=false}={}){
 const capture=doc.createElement('canvas'),canvas=doc.createElement('canvas');
 capture.width=capture.height=canvas.width=canvas.height=1;
 const ring=new RollingReplayFrames();
 let mode='idle',source=null,captureTimer=null,playTimer=null,captureJob=null,decodeJob=null,sourceGen=0,playGen=0,frames=[],playStart=0,playDuration=0,lastIndex=-1,lastNotify=-Infinity,lastCaptureAttempt=-Infinity,message='Canlı görüntü gelince son 30 saniye yerel bellekte tutulur.';
 function status(){
  const durationMs=ring.duration(),remainingMs=mode==='replay'?Math.max(0,playDuration-(now()-playStart)):0;
  return {mode,active:mode==='loading'||mode==='replay',ready:durationMs>=MIN_READY_MS&&mode==='buffering',durationMs,frameCount:ring.frames.length,bytes:ring.bytes,replayDurationMs:playDuration,remainingMs,message}
 }
 function emit(force=false){const t=now();if(force||t-lastNotify>=350){lastNotify=t;try{onChange(status())}catch{}}}
 function cancelPlayTimer(){if(playTimer!==null)clearInterval(playTimer);playTimer=null}
 function clearPlayback(){cancelPlayTimer();playGen++;frames=[];playDuration=0;lastIndex=-1;decodeJob=null;canvas.width=canvas.height=1}
 function stop(reason='Canlı görüntüye dönüldü.'){
  if(mode!=='replay'&&mode!=='loading')return false;
  clearPlayback();if(!continueCaptureDuringReplay)ring.clear();
  mode=source?'buffering':'idle';message=reason;emit(true);return true
 }
 function detach(){
  sourceGen++;source=null;captureJob=null;lastCaptureAttempt=-Infinity;if(captureTimer!==null)clearInterval(captureTimer);captureTimer=null;
  clearPlayback();ring.clear();capture.width=capture.height=1;mode='idle';message='Canlı görüntü gelince son 30 saniye yerel bellekte tutulur.';emit(true)
 }
 function attach(newSource){
  if(!newSource){detach();return false}
  if(newSource===capture||newSource===canvas)throw Error('Tekrar çıktısı yeniden kaydedilemez.');
  if(source===newSource&&captureTimer!==null)return true;
  detach();source=newSource;sourceGen++;mode='buffering';message='Son 30 saniye için tampon doluyor…';emit(true);
  captureTimer=setInterval(captureFrame,REPLAY_FRAME_MS);void captureFrame();return true
 }
 async function captureFrame(){
  const activeSource=source,gen=sourceGen;
  if(!activeSource||captureJob||(!continueCaptureDuringReplay&&mode!=='buffering'))return false;
  const at=now();if(at-lastCaptureAttempt<REPLAY_FRAME_MS*.9)return false;lastCaptureAttempt=at;const size=sourceSize(activeSource);
  if(!size){
   if(ring.frames.length&&at-ring.frames.at(-1).at>MAX_GAP_MS){ring.clear();emit(true)}return false
  }
  const job={};captureJob=job;
  try{
   let [width,height]=fitSize(...size);
   if(capture.width!==width||capture.height!==height){capture.width=width;capture.height=height}
   const ctx=capture.getContext('2d');if(!ctx)throw Error('Kamera karesi alınamadı.');
   ctx.drawImage(activeSource,0,0,width,height);
   let blob=await jpeg(capture);
   // A complete 30s at 10 fps needs about 41 KiB per frame within the fixed ring.
   // For a busy pitch, reduce JPEG quality (and only then resolution) instead
   // of silently losing older seconds from the buffer.
   const budget=Math.floor(REPLAY_RING_BYTES/(Math.ceil(REPLAY_WINDOW_MS/REPLAY_FRAME_MS)+1));
   if(blob.size>budget)blob=await jpeg(capture,.40);
   if(blob.size>budget)blob=await jpeg(capture,.25);
   if(blob.size>budget&&width>640){const ratio=640/width;width=640;height=Math.max(1,Math.round(height*ratio));capture.width=width;capture.height=height;ctx.drawImage(activeSource,0,0,width,height);blob=await jpeg(capture,.36)}
   if(gen!==sourceGen||activeSource!==source||captureJob!==job||(!continueCaptureDuringReplay&&mode!=='buffering'))return false;
   if(!ring.append({at,blob,width,height}))return false;
   if(mode==='buffering')message=ring.duration()>=29000?'Son yaklaşık 30 saniye hazır.':ring.duration()>=MIN_READY_MS?'Mevcut son görüntüler hazır; tampon doluyor.':'Son 30 saniye için tampon doluyor…';
   emit();return true
  }catch(e){
   if(gen===sourceGen&&mode==='buffering'){ring.trim(now());message=String(e?.message||'Tekrar tamponu kullanılamıyor.');emit()}return false
  }finally{if(captureJob===job)captureJob=null}
 }
 async function play(){
  if(mode!=='buffering')return false;
  const t=now();if(ring.frames.length&&t-ring.frames.at(-1).at>MAX_GAP_MS)ring.clear();
  const snapshot=ring.snapshot(t);
  if(snapshot.length<2||ring.duration()<MIN_READY_MS){message='Tekrar için en az bir saniye canlı görüntü gerekli.';emit(true);return false}
  const gen=++playGen;frames=snapshot;playDuration=Math.min(REPLAY_WINDOW_MS,snapshot.at(-1).at-snapshot[0].at+REPLAY_FRAME_MS);
  mode='loading';if(!continueCaptureDuringReplay)captureJob=null;message='Yerel tekrar hazırlanıyor…';emit(true);
  let first;
  try{
   first=await openFrame(snapshot[0].blob,doc);
   if(gen!==playGen||mode!=='loading')return false;
   canvas.width=first.width;canvas.height=first.height;drawContained(canvas,first);lastIndex=0;
   playStart=now();mode='replay';message='POZİSYON TEKRARI · Canlı görüntüye otomatik dönülür.';emit(true);playTimer=setInterval(advance,40);return true
  }catch(e){if(gen===playGen)stop('Tekrar açılamadı; canlı görüntüye dönüldü.');return false}
  finally{first?.close()}
 }
 async function advance(){
  if(mode!=='replay')return;
  const elapsed=now()-playStart;
  if(elapsed>=playDuration){stop();return}
  const index=frameAt(frames,elapsed);
  if(index===lastIndex||decodeJob){emit();return}
  const gen=playGen,frame=frames[index],job={};decodeJob=job;
  let decoded;
  try{
   decoded=await openFrame(frame.blob,doc);
   if(gen!==playGen||mode!=='replay'||decodeJob!==job)return;
   // Avoid drawing a late decoded frame after the replay has ended.
   if(now()-playStart>=playDuration){stop();return}
   drawContained(canvas,decoded);lastIndex=index;emit()
  }catch{if(gen===playGen)stop('Tekrar karesi açılamadı; canlı görüntüye dönüldü.')}
  finally{decoded?.close();if(decodeJob===job)decodeJob=null}
 }
 return {canvas,attach,detach,dispose:detach,play,stop,status,captureNow:captureFrame}
}
