// On-device capability checks. Nothing here creates a YouTube session, records
// footage, or transfers camera frames. Advertised support is not a real-time test.
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const monoNow=()=>globalThis.performance?.now?.()??Date.now();
export const CAST_TRANSPORT_LIMIT=Object.freeze({segmentSeconds:2,maxMediaBytes:2_900_000,maxTotalKbps:11_600});
export const CAST_4K_CODECS=Object.freeze([
 {name:'H.264',codec:'avc1.640034'},{name:'HEVC',codec:'hvc1.1.6.L153.B0'},
 {name:'VP9',codec:'vp09.00.51.08'},{name:'VP8',codec:'vp8'}
]);
export function sourceGeometry(settings={}){
 const width=Math.max(0,Number(settings.width)||0),height=Math.max(0,Number(settings.height)||0),fps=Math.max(0,Number(settings.frameRate)||0);
 return {width,height,fps,full4K:Math.max(width,height)>=3840&&Math.min(width,height)>=2160,sixty:fps>=59};
}
export async function probeCast4KCodecs({Encoder=globalThis.VideoEncoder}={}){
 return Promise.all(CAST_4K_CODECS.map(async c=>{
  if(typeof Encoder?.isConfigSupported!=='function')return {...c,supported:false,hardwareHint:false};
  const base={codec:c.codec,width:3840,height:2160,framerate:60,bitrate:18_000_000,latencyMode:'realtime'};
  try{
   const preferred=await Encoder.isConfigSupported({...base,hardwareAcceleration:'prefer-hardware'});
   if(preferred.supported)return {...c,supported:true,hardwareHint:preferred.config?.hardwareAcceleration==='prefer-hardware'};
  }catch{}
  try{const result=await Encoder.isConfigSupported({...base,hardwareAcceleration:'no-preference'});return {...c,supported:!!result.supported,hardwareHint:false}}catch{return {...c,supported:false,hardwareHint:false}}
 }));
}
// requestVideoFrameCallback measures delivered camera frames, not a capability
// maximum. Some legacy browsers cannot expose this measurement.
export function measureCastCameraFps(video,{durationMs=950,clock=monoNow,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 if(typeof video?.requestVideoFrameCallback!=='function')return Promise.resolve(null);
 return new Promise(resolve=>{
  let first=null,last=null,handle=null,done=false;
  const finish=()=>{if(done)return;done=true;clearTimer(timer);try{if(handle!==null)video.cancelVideoFrameCallback?.(handle)}catch{};const ms=(last?.time??0)-(first?.time??0),frames=(last?.frames??0)-(first?.frames??0);resolve(ms>=250&&frames>=2?Math.round(frames*1000/ms*10)/10:null)};
  const tick=(time,meta)=>{if(done)return;const frames=Number(meta?.presentedFrames);if(Number.isFinite(frames)){const sample={time:Number.isFinite(time)?time:clock(),frames};if(!first)first=sample;last=sample}try{handle=video.requestVideoFrameCallback(tick)}catch{finish()}};
  const timer=setTimer(finish,durationMs);try{handle=video.requestVideoFrameCallback(tick)}catch{finish()}
 });
}
// Probe real delivered frames through the same native encoder used for live.
// Bounded, disposable, no audio, no network. A brief test is an Estimate, not a
// sustained thermal guarantee. Unsupported or inconclusive results are distinct.
export async function benchmarkCastVideo({getSource,profile,codec='vp8',bitrate=profile.bitrate,mode='variable',acceleration='prefer-hardware',Encoder=globalThis.VideoEncoder,Frame=globalThis.VideoFrame,clock=monoNow,sleep=wait,frames=12,budgetMs=1800}={}){
 if(typeof Encoder?.isConfigSupported!=='function'||typeof Frame!=='function'||typeof getSource!=='function')return {status:'unavailable'};
 const base={codec,width:profile.width,height:profile.height,framerate:profile.frameRate,bitrate,bitrateMode:mode,latencyMode:'realtime'};
 let hardwareAcceleration=acceleration,config=null;
 for(const hint of [...new Set([acceleration,'no-preference'])]){
  try{const c={...base,hardwareAcceleration:hint},supported=await Encoder.isConfigSupported(c);if(supported.supported&&(hint!=='prefer-hardware'||supported.config?.hardwareAcceleration==='prefer-hardware')){hardwareAcceleration=hint;config=c;break}}catch{}
 }
 if(!config)return {status:'unsupported'};
 let encoder=null,count=0,submitted=0,error=null,expired=false,timer=null;
 try{
  encoder=new Encoder({output:()=>{count++},error:e=>{error=e}});
  encoder.configure(config);
  const started=clock(),deadline=started+budgetMs;
  for(let i=0;i<frames&&clock()<deadline&&!error;i++){
   while(encoder.encodeQueueSize>=4&&clock()<deadline&&!error)await sleep(8);
   if(clock()>=deadline||error)break;
   const source=getSource();if(!source)break;
   const size={width:source.videoWidth||source.width,height:source.videoHeight||source.height};
   if(size.width!==profile.width||size.height!==profile.height)return {status:'unavailable',hardwareAcceleration};
   const frame=new Frame(source,{timestamp:Math.round(i*1000000/profile.frameRate),duration:Math.round(1000000/profile.frameRate)});
   try{encoder.encode(frame,{keyFrame:i===0});submitted++}finally{frame.close()}
   await sleep(Math.min(12,1000/profile.frameRate));
  }
  await Promise.race([encoder.flush().catch(e=>{error=e}),new Promise(r=>{timer=setTimeout(()=>{expired=true;r()},Math.max(1,deadline-clock()))})]);
  if(error)return {status:'error',hardwareAcceleration};
  const elapsed=Math.max(1,clock()-started),fps=Math.round(count*1000/elapsed);
  if(!submitted)return {status:'unavailable',hardwareAcceleration};
  return {status:'measured',fps,frames:count,submitted,target:profile.frameRate,suitable:!expired&&count>=Math.min(8,frames)&&fps>=profile.frameRate*.72,hardwareAcceleration,expired};
 }catch{return {status:'error',hardwareAcceleration}}
 finally{clearTimeout(timer);try{encoder?.close()}catch{}}
}
// The existing camera track is tested briefly before publishing, then restored.
// Keeping exact device constraints and previous zoom prevents a lens change.
export async function probeCast4KCamera({track,video,isCurrent=()=>true,sleep=wait,onActual=async()=>null,measure=measureCastCameraFps}={}){
 if(!track||track.readyState!=='live'||typeof track.applyConstraints!=='function')return {status:'unavailable'};
 const old=track.getConstraints?.()||{},before=track.getSettings?.()||{};
 const portrait=(before.height||0)>(before.width||0),width=portrait?2160:3840,height=portrait?3840:2160;
 const availableZoom=Number.isFinite(before.zoom)?[{zoom:before.zoom}]:[];
 const advanced=Array.isArray(old.advanced)?old.advanced.map(({zoom,...rest})=>rest).filter(x=>Object.keys(x).length):[];
 const preserve={...old,advanced:[...advanced,...availableZoom]};
 const restore={...preserve,...(!old.width&&before.width?{width:{ideal:before.width}}:{}),...(!old.height&&before.height?{height:{ideal:before.height}}:{}),...(!old.frameRate&&before.frameRate?{frameRate:{ideal:before.frameRate}}:{})};
 let result={status:'error'},restored=false;
 try{
  await track.applyConstraints({...preserve,width:{ideal:width},height:{ideal:height},frameRate:{ideal:60,max:60}});await sleep(350);
  if(!isCurrent()||track.readyState!=='live')return {status:'cancelled',restored:false};
  const actual=sourceGeometry(track.getSettings?.()||{}),measured=await measure(video);
  if(!isCurrent())return {status:'cancelled',restored:false};
  const encoding=actual.full4K&&actual.sixty?await onActual(actual):null;
  result={status:'measured',...actual,measuredFps:measured,encoding};
 }catch(e){result={status:'unsupported',reason:e?.name||'Kamera ayarı desteklenmiyor',...sourceGeometry(track.getSettings?.()||{})}}
 finally{if(isCurrent()&&track.readyState==='live'){try{await track.applyConstraints(restore);restored=true}catch{restored=false}}}
 return {...result,restored};
}
