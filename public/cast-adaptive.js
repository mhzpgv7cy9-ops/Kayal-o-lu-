// Select the real output profile before opening YouTube's fixed-format stream.
// A running stream adapts encoding bitrate, not its declared pixel size/FPS.
export const CAST_PROFILE_CHOICES=Object.freeze([
 {id:'1080p60',width:1920,height:1080,frameRate:60,bitrate:6800000,minimumMbps:14},
 {id:'720p60',width:1280,height:720,frameRate:60,bitrate:3000000,minimumMbps:6},
 {id:'1080p30',width:1920,height:1080,frameRate:30,bitrate:6800000,minimumMbps:13},
 {id:'720p30',width:1280,height:720,frameRate:30,bitrate:1200000,minimumMbps:0}
]);
export function chooseCastProfile(mbps,source={}){
 const width=Math.max(0,Number(source.width)||0),height=Math.max(0,Number(source.height)||0),fps=Math.max(0,Number(source.frameRate)||0);
 const long=Math.max(width,height),short=Math.min(width,height);
 return CAST_PROFILE_CHOICES.find(p=>Number.isFinite(mbps)&&mbps>=p.minimumMbps&&long>=p.width&&short>=p.height&&fps>=p.frameRate-1)?.id||'720p30';
}
// Small, authenticated upload to the same app server; no camera data and no
// external speed-test vendor. Includes round trip overhead deliberately.
export async function measureCastUpload(request,{bytes=384*1024,clock=()=>performance.now(),random=globalThis.crypto,encode}={}){
 if(!random?.getRandomValues||typeof encode!=='function'||!Number.isInteger(bytes)||bytes<1||bytes>1024*1024)return null;
 const payload=new Uint8Array(bytes);for(let i=0;i<payload.length;i+=65536)random.getRandomValues(payload.subarray(i,Math.min(i+65536,payload.length)));
 const base64=encode(payload),start=clock();
 try{const reply=await request('dashProbe',{base64,...(bytes>384*1024?{quality:true}:{})});const ms=clock()-start;if(reply?.bytes!==bytes||!Number.isFinite(ms)||ms<=0)return null;return bytes*8/(Math.max(ms,80)*1000)}catch{return null}
}
// The initial rate leaves ample headroom for the audio, HTTPS and base64 transport.
export function initialCastVideoBitrate(mbps,maximum,audioBitrate=128000){return Math.max(500000,Math.min(maximum,Math.floor(((Number.isFinite(mbps)?mbps:1.5)*550000-audioBitrate)/50000)*50000))}
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export function createAdaptiveBitrate({initial,maximum=initial,minimum=500000,now=Date.now,onChange=()=>{}}){
 const max=Math.max(initial,maximum),min=Math.min(initial,minimum);let bitrate=initial,fast=0,lastChange=0,congested=0;
 function change(value,reason){const next=clamp(Math.round(value/50000)*50000,min,max);if(next===bitrate)return false;bitrate=next;lastChange=now();fast=0;congested=0;onChange({bitrate,reason,ratio:bitrate/max});return true}
 function sample({elapsedMs,bytes,queued=0,dropped=0}={}){
  const slow=dropped>0||queued>=2||elapsedMs>3800;
  if(slow){fast=0;congested++;if(congested>=2||dropped>0||queued>=4){return change(bitrate*.72,'Bağlantı yavaşladı; veri hızı düşürüldü')}}else if(elapsedMs<1500&&queued===0&&bytes>0){congested=0;fast++;if(fast>=8&&now()-lastChange>=15000)return change(bitrate*1.18,'Bağlantı kararlı; kalite artırıldı')}else{fast=0;congested=0}
  return false
 }
 return {sample,warning:()=>change(bitrate*.68,'Aktarım kuyruğu oluştu; veri hızı düşürüldü'),get bitrate(){return bitrate},get ratio(){return bitrate/max}};
}
