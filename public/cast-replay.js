// Local rolling replay, never a recording started after the button is tapped.
// Only compressed images are retained. No audio capture, network or media upload.
export const REPLAY_WINDOW_MS=30000;
export const INSTANT_REPLAY_MS=15000;
// Keep the full archive buffer; quick replay takes a non-mutating time slice.
export function replayWindow(frames,endAt,windowMs=INSTANT_REPLAY_MS){
 if(!Array.isArray(frames)||!Number.isFinite(endAt))return [];
 const span=Math.max(100,Math.min(REPLAY_WINDOW_MS,Number(windowMs)||INSTANT_REPLAY_MS));
 return frames.filter(f=>f.at>=endAt-span+REPLAY_FRAME_MS&&f.at<=endAt);
}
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
export function createCastReplay({doc=globalThis.document,now=nowDefault,onChange=()=>{},continueCaptureDuringReplay=false,onFrame=()=>{},onDetach=()=>{}}={}){
 const capture=doc.createElement('canvas'),canvas=doc.createElement('canvas');
 capture.width=capture.height=canvas.width=canvas.height=1;
 const ring=new RollingReplayFrames();
 let mode='idle',source=null,captureTimer=null,playTimer=null,captureJob=null,decodeJob=null,sourceGen=0,playGen=0,frames=[],playStart=0,playDuration=0,lastIndex=-1,lastNotify=-Infinity,lastCaptureAttempt=-Infinity,kind='position',message='Canlı görüntü gelince son 30 saniye yerel bellekte tutulur.';
 function status(){
  const durationMs=ring.duration(),remainingMs=mode==='replay'?Math.max(0,playDuration-(now()-playStart)):0;
  return {mode,kind,active:mode==='loading'||mode==='replay',ready:durationMs>=MIN_READY_MS&&mode==='buffering',durationMs,frameCount:ring.frames.length,bytes:ring.bytes,replayDurationMs:playDuration,remainingMs,message}
 }
 function emit(force=false){const t=now();if(force||t-lastNotify>=350){lastNotify=t;try{onChange(status())}catch{}}}
 function cancelPlayTimer(){if(playTimer!==null)clearInterval(playTimer);playTimer=null}
 function clearPlayback(){cancelPlayTimer();playGen++;frames=[];playDuration=0;lastIndex=-1;decodeJob=null;kind='position';canvas.width=canvas.height=1}
 function stop(reason='Canlı görüntüye dönüldü.'){
  if(mode!=='replay'&&mode!=='loading')return false;
  clearPlayback();if(!continueCaptureDuringReplay)ring.clear();
  mode=source?'buffering':'idle';message=reason;emit(true);return true
 }
 function detach(){
  if(source)try{onDetach()}catch{}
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
   const frame={at,blob,width,height};if(!ring.append(frame))return false;
   try{onFrame(frame)}catch{};
   if(mode==='buffering')message=ring.duration()>=29000?'Son yaklaşık 30 saniye hazır.':ring.duration()>=MIN_READY_MS?'Mevcut son görüntüler hazır; tampon doluyor.':'Son 30 saniye için tampon doluyor…';
   emit();return true
  }catch(e){
   if(gen===sourceGen&&mode==='buffering'){ring.trim(now());message=String(e?.message||'Tekrar tamponu kullanılamıyor.');emit()}return false
  }finally{if(captureJob===job)captureJob=null}
 }
 async function play(windowMs=REPLAY_WINDOW_MS){
  if(mode!=='buffering')return false;
  const t=now();if(ring.frames.length&&t-ring.frames.at(-1).at>MAX_GAP_MS)ring.clear();
  const snapshot=replayWindow(ring.snapshot(t),ring.frames.at(-1)?.at,windowMs);
  if(snapshot.length<2||ring.duration()<MIN_READY_MS){message='Tekrar için en az bir saniye canlı görüntü gerekli.';emit(true);return false}
  return startPlayback(snapshot,Math.min(windowMs,snapshot.at(-1).at-snapshot[0].at+REPLAY_FRAME_MS));
 }
 async function playClip(clip,{goal=false}={}){
  let snapshot=Array.isArray(clip?.frames)?clip.frames.filter(validArchiveFrame):[];
  if(goal)snapshot=replayWindow(snapshot,clip.eventMs);
  if(snapshot.length<2||snapshot.some((f,i)=>i>0&&f.at<=snapshot[i-1].at)){message='Bu olay için yeterli görüntü yok.';emit(true);return false}
  if(mode==='loading'||mode==='replay')stop();
  return startPlayback(snapshot,Math.min(goal?INSTANT_REPLAY_MS:EVENT_PRE_MS+EVENT_POST_MS,archiveDuration(snapshot)),goal?'goal':'position');
 }
 async function startPlayback(snapshot,duration,replayKind='position'){
  kind=replayKind;
  const gen=++playGen;frames=snapshot;playDuration=duration;
  mode='loading';if(!continueCaptureDuringReplay)captureJob=null;message='Yerel tekrar hazırlanıyor…';emit(true);
  let first;
  try{
   first=await openFrame(snapshot[0].blob,doc);
   if(gen!==playGen||mode!=='loading')return false;
   canvas.width=first.width;canvas.height=first.height;drawContained(canvas,first);lastIndex=0;
   playStart=now();mode='replay';message='POZİSYON TEKRARI · Canlıya dön ile istediğin anda bitir.';emit(true);playTimer=setInterval(advance,40);return true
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
 return {canvas,attach,detach,dispose:detach,play,playClip,stop,status,captureNow:captureFrame,snapshot:()=>{const t=now();return ring.frames.length&&t-ring.frames[ring.frames.length-1].at<=MAX_GAP_MS?ring.snapshot(t):[]}}
}

// Event archive: local clean camera frames, with an explicit operator-controlled on-air replay.
export const EVENT_PRE_MS=30000,EVENT_POST_MS=15000,EVENT_FRAME_MS=90;
export const EVENT_MAX_COUNT=32,EVENT_MAX_BYTES=128*1024*1024,EVENT_CLIP_BYTES=16*1024*1024;
export const IMPORTANT_CAST_EVENTS=new Set(['goal','penaltyGoal','ownGoal','disallowed','yellow','secondYellow','red','penalty','penaltyMissed','penaltySaved','shotOn','shotOff','blockedShot','post','save','corner','offside','foul','freeKick','throwIn','goalKick','injury','treatment','review','restart','substitution']);
const validArchiveFrame=f=>f&&Number.isFinite(f.at)&&f.blob instanceof Blob&&f.blob.size>0&&f.blob.size<=EVENT_CLIP_BYTES;
const archiveDuration=frames=>frames.length<2?0:Math.min(EVENT_PRE_MS+EVENT_POST_MS,frames[frames.length-1].at-frames[0].at+100);
export class EventReplayArchive{
 constructor({now=nowDefault,wallNow=Date.now,onChange=()=>{},preMs=EVENT_PRE_MS,postMs=EVENT_POST_MS,maxBytes=EVENT_MAX_BYTES,maxCount=EVENT_MAX_COUNT,clipBytes=EVENT_CLIP_BYTES}={}){Object.assign(this,{now,wallNow,onChange,preMs,postMs,maxBytes,maxCount,clipBytes});this.clips=[];this.pending=[];this.sequence=0;this.message='';this.lastFrameAt=-Infinity}
 emit(){this.onChange(this)}
 addFrame(clip,frame){if(!validArchiveFrame(frame)||frame.blob.size>this.clipBytes)return false;const last=clip.frames[clip.frames.length-1];if(last&&frame.at-last.at<EVENT_FRAME_MS)return false;clip.frames.push(frame);clip.bytes+=frame.blob.size;// Lower frame density under pressure rather than cutting away the requested
 // 30-second lead-in. Keep endpoints and the frame closest to the event.
 while(clip.frames.length>2&&clip.bytes>this.clipBytes){
  const nearest=clip.frames.reduce((best,f,i)=>Math.abs(f.at-clip.eventAt)<Math.abs(clip.frames[best].at-clip.eventAt)?i:best,0);
  const before=clip.frames.length;clip.frames=clip.frames.filter((f,i)=>i===0||i===before-1||i===nearest||i%2===0);
  if(clip.frames.length===before){const keep=clip.frames[nearest];clip.frames=[clip.frames[0],clip.frames[before-1]];if(keep!==clip.frames[0]&&keep!==clip.frames[1]&&clip.frames.reduce((n,f)=>n+f.blob.size,0)+keep.blob.size<=this.clipBytes)clip.frames.splice(1,0,keep)}
  clip.bytes=clip.frames.reduce((sum,f)=>sum+f.blob.size,0);
 }
 if(clip.bytes>this.clipBytes){clip.bytes-=clip.frames.shift().blob.size}return true}
 mark({label,match='',minute='',priority=false}={},prior=[]){const at=this.now();if(!prior.length||at-prior[prior.length-1].at>MAX_GAP_MS){this.message='Önemli an kaydı için canlı kamera görüntüsü gerekiyor.';this.emit();return null}
  if(this.pending.length>=24)this.finish(this.pending.find(c=>!c.priority)||this.pending[0]);
  const createdAt=this.wallNow(),clip={id:createdAt.toString(36)+'-'+(++this.sequence)+'-'+Math.random().toString(36).slice(2,8),createdAt,priority:priority===true,label:String(label||'ÖNEMLİ AN').slice(0,180),match:String(match).slice(0,180),minute:String(minute).slice(0,24),eventAt:at,endAt:at+this.postMs,frames:[],bytes:0};
  for(const f of prior)if(f.at>=at-this.preMs&&f.at<=at)this.addFrame(clip,f);
  this.lastFrameAt=Math.max(this.lastFrameAt,prior[prior.length-1].at);this.pending.push(clip);this.message='Olay kaydı alınıyor · sonraki 15 saniye de eklenecek.';this.emit();return clip.id
 }
 frame(frame){if(!this.pending.length||!validArchiveFrame(frame))return;
  if(frame.at-this.lastFrameAt>MAX_GAP_MS){this.finishAll();return}this.lastFrameAt=frame.at;
  for(const clip of [...this.pending]){if(frame.at<=clip.endAt)this.addFrame(clip,frame);if(frame.at>=clip.endAt)this.finish(clip)}
 }
 tick(){for(const clip of [...this.pending])if(this.now()>=clip.endAt+MAX_GAP_MS)this.finish(clip)}
 finish(clip){if(!this.pending.includes(clip))return;this.pending=this.pending.filter(x=>x!==clip);const duration=archiveDuration(clip.frames);
  if(duration<500){this.message='Kayıt için yeterli kamera görüntüsü alınamadı.';this.emit();return}
  // Normalize monotonic timestamps per clip, so clips remain seekable after a restart.
  const first=clip.frames[0].at,frames=clip.frames.map(f=>({...f,at:f.at-first})),saved={id:clip.id,createdAt:clip.createdAt,priority:clip.priority,label:clip.label,match:clip.match,minute:clip.minute,frames,bytes:clip.bytes,durationMs:duration,eventMs:Math.max(0,Math.min(duration,clip.eventAt-first))};this.clips.unshift(saved);this.prune();this.message='Olay kaydedildi · dokunarak yayında tekrar gösterebilirsin.';this.emit()
 }
 playable(id){
  const done=this.clips.find(c=>c.id===id);if(done)return done;
  const clip=this.pending.find(c=>c.id===id);if(!clip||clip.frames.length<2)return null;
  const first=clip.frames[0].at,durationMs=archiveDuration(clip.frames);
  if(durationMs<500)return null;
  return {...clip,frames:clip.frames.map(f=>({...f,at:f.at-first})),durationMs,eventMs:Math.max(0,Math.min(durationMs,clip.eventAt-first))};
 }
 finishAll(){for(const clip of [...this.pending])this.finish(clip)}
 prune(){this.clips.sort((a,b)=>b.createdAt-a.createdAt);while(this.clips.length>this.maxCount||this.clips.reduce((sum,c)=>sum+c.bytes,0)>this.maxBytes){let i=this.clips.length-1;while(i>=0&&this.clips[i].priority===true)i--;this.clips.splice(i<0?this.clips.length-1:i,1)}}
 restore(rows){for(const row of Array.isArray(rows)?rows:[]){if(!row||typeof row.id!=='string'||this.clips.some(c=>c.id===row.id)||!Number.isFinite(row.createdAt)||!Array.isArray(row.frames)||row.frames.length>500||!row.frames.every(validArchiveFrame)||row.frames.some((f,i)=>i&&f.at<=row.frames[i-1].at))continue;const bytes=row.frames.reduce((n,f)=>n+f.blob.size,0),durationMs=archiveDuration(row.frames);if(bytes>this.clipBytes||durationMs<500)continue;this.clips.push({...row,priority:row.priority===true,bytes,durationMs,label:String(row.label||'ÖNEMLİ AN').slice(0,180),eventMs:Math.max(0,Math.min(durationMs,Number(row.eventMs)||0))})}this.prune();this.emit()}
 remove(id){const before=this.clips.length;this.clips=this.clips.filter(c=>c.id!==id);if(this.clips.length!==before){this.message='Seçilen olay kaydı silindi.';this.emit();return true}return false}
}
function openEventDB(indexedDB){return new Promise((resolve,reject)=>{if(!indexedDB){reject(Error('Yerel depolama desteklenmiyor.'));return}const req=indexedDB.open('ks-cast-event-replays',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('clips'))req.result.createObjectStore('clips',{keyPath:'id'})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Yerel arşiv açılamadı.'))})}
function readEventDB(db){return new Promise((resolve,reject)=>{const tx=db.transaction('clips','readonly'),r=tx.objectStore('clips').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.onabort=()=>reject(tx.error)})}
function saveEventDB(db,clips,previousIds=[]){return new Promise((resolve,reject)=>{const tx=db.transaction('clips','readwrite'),s=tx.objectStore('clips'),ids=new Set(clips.map(c=>c.id)),prev=new Set(previousIds);for(const id of prev)if(!ids.has(id))s.delete(id);for(const c of clips)if(!prev.has(c.id))s.put(c);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
export function createEventReplayPanel({doc=globalThis.document,indexedDB=globalThis.indexedDB,enabled=true,now=nowDefault,snapshot=()=>[],getMeta=()=>({}),onStatus=()=>{},onAir=async()=>false}={}){
 const make=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
 const element=make('section','cast-event-archive'),title=make('h3','','ÖNEMLİ ANLAR'),status=make('p','meta','Gol ve önemli olay tuşları otomatik kayıt alır.'),storage=make('p','meta','Kamera görüntüsü: 30 sn önce + 15 sn sonra. Ses kaydedilmez. Kayıt seçildiğinde yayında tekrar başlar; Canlıya dön ile bitir. Cihazda en fazla 32 klip / 128 MB, goller öncelikli.'),items=make('select',''),eventList=make('div','cast-event-list'),preview=make('canvas','cast-event-preview'),timeline=make('input',''),timeLabel=make('output','cast-event-time'),controls=make('div','cast-event-review-controls');
 items.setAttribute('aria-label','Kaydedilen önemli an');preview.width=854;preview.height=480;preview.setAttribute('aria-label','Yerel olay kaydı önizlemesi');timeline.type='range';timeline.min='0';timeline.max='0';timeline.step='100';timeline.value='0';timeline.setAttribute('aria-label','Olay kaydını ileri geri sar');status.setAttribute('role','status');
 const btn=(title,fn)=>{const b=make('button','outline',title);b.type='button';b.addEventListener('click',fn);return b};
 let selected='',position=0,playing=false,lastTick=0,playTimer=null,decodeToken=0,closed=false,db=null,loading=true,saving=false,dirty=false,persistedSignature='',loadError=false;
 const archive=new EventReplayArchive({now,onChange:changed});
 const markButton=btn('● Bu anı sakla',()=>mark({...getMeta(),label:'ÖNEMLİ AN'})),back=btn('◀ 5 sn',()=>seek(position-5000)),play=btn('▶ Oynat',()=>{if(playing)pause();else start()}),forward=btn('5 sn ▶',()=>seek(position+5000)),eventJump=btn('Olay anı',()=>{const c=current();if(c)seek(c.eventMs)}),airButton=btn('▶ Yayında tekrar göster',()=>void air(selected)),remove=btn('Kaydı sil',()=>{pause();if(archive.remove(selected)){selected='';position=0;paint()}});
 controls.append(back,play,forward,eventJump,airButton,remove);element.append(title,storage,markButton,status,eventList,items,preview,timeline,timeLabel,controls);
 function current(){return archive.playable(selected)}
 async function air(id){const clip=archive.playable(id);if(!clip){status.textContent='Kamera görüntüsü henüz hazır değil.';return}pause();selected=id;position=0;const ok=await onAir(clip);if(!ok)status.textContent='Pozisyon tekrarı başlatılamadı.'}
 function pause(){playing=false;if(playTimer!=null)clearInterval(playTimer);playTimer=null;play.textContent='▶ Oynat';decodeToken++}
 const fmt=ms=>{const s=Math.floor(Math.max(0,ms)/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
 async function render(){const clip=current(),token=++decodeToken;timeline.value=String(position);timeLabel.textContent=fmt(position)+' / '+fmt(clip?.durationMs||0);if(!clip)return;const f=clip.frames[frameAt(clip.frames,position)];let decoded;try{decoded=await openFrame(f.blob,doc);if(token===decodeToken&&!closed)drawContained(preview,decoded)}catch{if(token===decodeToken)status.textContent='Kayıt karesi görüntülenemedi.'}finally{decoded?.close()}}
 function seek(value){const c=current();if(!c)return;position=Math.max(0,Math.min(c.durationMs,Number(value)||0));lastTick=now();void render()}
 function start(){const c=current();if(!c)return;if(position>=c.durationMs)position=0;playing=true;play.textContent='⏸ Duraklat';lastTick=now();playTimer=setInterval(()=>{const clip=current();if(!clip){pause();return}const t=now();position=Math.min(clip.durationMs,position+Math.max(0,t-lastTick));lastTick=t;void render();if(position>=clip.durationMs){playing=false;clearInterval(playTimer);playTimer=null;play.textContent='▶ Oynat'}},200);void render()}
 function paint(){
  const keep=selected,all=[...archive.pending].reverse().concat(archive.clips),caption=c=>[c.minute,c.label,c.match,archive.pending.includes(c)?'(15 sn kayıt tamamlanıyor)':'('+Math.round(c.durationMs/1000)+' sn)'].filter(Boolean).join(' · ');
  items.replaceChildren(...all.map(c=>{const o=make('option','',caption(c));o.value=c.id;return o}));
  eventList.replaceChildren(...all.map(c=>{const b=btn('▶ '+caption(c),()=>void air(c.id));b.classList.add('cast-event-list-item');b.disabled=!archive.playable(c.id);return b}));
  if(!all.length){const o=make('option','','Henüz olay kaydı yok');o.value='';items.append(o)}
  selected=all.some(c=>c.id===keep)?keep:(all[0]?.id||'');items.value=selected;const c=current();if(keep!==selected){pause();position=0}items.disabled=!all.length;preview.hidden=timeline.hidden=timeLabel.hidden=controls.hidden=!c;remove.disabled=!archive.clips.some(x=>x.id===selected);timeline.max=String(c?.durationMs||0);if(c){position=Math.min(position,c.durationMs);void render()}
 }
 function changed(){if(closed)return;status.textContent=archive.message||'Gol ve önemli olay tuşları otomatik kayıt alır.';if(archive.pending.length)status.textContent+=' ('+archive.pending.length+' kayıt)';onStatus(archive.clips.length,archive.pending.length);paint();void persist()}
 function fingerprint(){return archive.clips.map(c=>c.id).join('|')}
 async function persist(){if(loading||!db||loadError)return;const signature=fingerprint();if(signature===persistedSignature)return;dirty=true;if(saving)return;saving=true;try{while(dirty){dirty=false;const snap=archive.clips.slice(),sig=fingerprint();await saveEventDB(db,snap,persistedSignature?persistedSignature.split('|'):[]);persistedSignature=sig;if(fingerprint()!==sig)dirty=true}}catch{loadError=true;storage.textContent='Cihaz depolama kaydı yapılamadı. Bu oturumda görüntüleyebilirsin.'}finally{saving=false;if(closed)db?.close()}}
 if(enabled)void (async()=>{try{db=await openEventDB(indexedDB);if(closed){db.close();return}const rows=await readEventDB(db);archive.restore(rows);persistedSignature=(rows||[]).map(c=>c.id).join('|')}catch{loadError=true;storage.textContent='Yerel depolama kullanılamıyor; klipler yalnızca bu oturumda kalır.'}finally{loading=false;if(!closed)void persist()}})();else loading=false;
 function mark(meta){if(!enabled||closed)return false;return archive.mark(meta,snapshot())}
 const frame=f=>{if(enabled&&!closed)archive.frame(f)},finish=()=>{if(enabled&&!closed)archive.finishAll()};
 items.addEventListener('change',()=>{pause();selected=items.value;position=0;timeline.max=String(current()?.durationMs||0);void render();void air(selected)});timeline.addEventListener('input',()=>seek(timeline.value));
 const tick=enabled?setInterval(()=>archive.tick(),500):null;paint();
 function dispose(){if(closed)return;finish();pause();closed=true;clearInterval(tick);if(!saving)db?.close()}
 return {element,mark,frame,finish,pause,dispose,archive,open:()=>paint()}
}
