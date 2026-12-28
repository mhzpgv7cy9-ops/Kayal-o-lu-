// Local-only QR pairing. Neither live camera pixels nor pairing codes are sent
// to a QR service; only the existing room verification uses the detected code.
import {qrDecoder,qrGenerator} from './vendor/cast-qr-vendor.min.js?v=162';
const CODE=/^[a-f0-9]{32}$/i;
const MAX_BYTES=25*1024*1024;
const MAX_EDGE=2300;
const trError=(message)=>new Error(message);
const getOrigin=()=>globalThis.location?.origin||'';
export function castPairingTarget(value,origin=getOrigin()){
 const raw=String(value??'').trim(),match=/^([a-f0-9]{32})(?::([1-4]))?$/i.exec(raw);
 if(match)return {room:match[1].toLowerCase(),slot:match[2]?Number(match[2]):null};
 if(!origin||raw.length>300)return null;
 try{
  const u=new URL(raw),o=new URL(origin);
  if(u.origin!==o.origin||!['http:','https:'].includes(u.protocol)||u.username||u.password||!['/','/cast-overlay.html','/camera.html'].includes(u.pathname))return null;
  const hash=new URLSearchParams(u.hash.slice(1)),rooms=hash.getAll('room'),slots=hash.getAll('slot');
  if(rooms.length!==1||!CODE.test(rooms[0])||slots.length>1||slots.length===1&&!/^[1-4]$/.test(slots[0]))return null;
  return {room:rooms[0].toLowerCase(),slot:slots.length?Number(slots[0]):null};
 }catch{return null}
}
export function castPairingCode(value,origin=getOrigin()){return castPairingTarget(value,origin)?.room||''}
export function castPairingPayload(value,{origin=getOrigin(),slot=null}={}){
 const target=castPairingTarget(value,origin);if(!target)return '';
 const s=slot??target.slot;return s!==null&&/^[1-4]$/.test(String(s))?target.room+':'+s:target.room;
}
export function castQrMatrix(value,{origin=getOrigin(),slot=null,nativeLink=false}={}){
 const code=castPairingPayload(value,{origin,slot});
 if(!code)throw trError('Geçerli bir yayın odası oluşturun.');
 const target=castPairingTarget(code,origin);
 const payload=nativeLink&&origin?new URL('/camera.html#room='+target.room+'&slot='+(target.slot||1),origin).href:code;
 const qr=qrGenerator(0,nativeLink?'M':'H');qr.addData(payload,'Byte');qr.make();
 return Array.from({length:qr.getModuleCount()},(_,y)=>Array.from({length:qr.getModuleCount()},(_,x)=>qr.isDark(y,x)));
}
export function drawCastQr(canvas,value,{origin=getOrigin(),pixels=256,slot=null,nativeLink=false}={}){
 const code=castPairingPayload(value,{origin,slot}),matrix=castQrMatrix(code,{origin,nativeLink});
 const size=matrix.length+8,requested=Math.max(196,Math.min(640,Math.floor(Number(pixels)||256)));
 const scale=Math.max(1,Math.floor(requested/size)),edge=scale*size;
 canvas.width=edge;canvas.height=edge;
 canvas.setAttribute?.('role','img');canvas.setAttribute?.('aria-label','Yayın odası eşleştirme QR kodu');
 const ctx=canvas.getContext('2d');
 if(!ctx)throw trError('QR kodu görüntülenemedi.');
 ctx.imageSmoothingEnabled=false;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,edge,edge);ctx.fillStyle='#000';
 matrix.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale)}));
 return code;
}
export function decodeCastQrPixels(data,width,height,{origin=getOrigin(),includeSlot=false}={}){
 if(!(data instanceof Uint8ClampedArray)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>MAX_EDGE||height>MAX_EDGE||data.length!==width*height*4)return '';
 let result;try{result=qrDecoder(data,width,height,{inversionAttempts:'attemptBoth'})}catch{return ''}
 return includeSlot?castPairingPayload(result?.data,{origin}):castPairingCode(result?.data,origin);
}
async function loadPhoto(file,doc){
 // ImageBitmap normally respects EXIF orientation. Safari versions without it
 // use an object URL + Image; the URL is revoked regardless of decode result.
 if(typeof globalThis.createImageBitmap==='function'){
  try{const image=await createImageBitmap(file,{imageOrientation:'from-image'});return {image,width:image.width,height:image.height,close:()=>image.close()}}catch{}
 }
 if(!doc?.createElement||!globalThis.URL?.createObjectURL)throw trError('Bu cihaz fotoğrafı okuyamıyor.');
 const url=URL.createObjectURL(file),image=doc.createElement('img');let timer;
 try{
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(trError('Fotoğraf açılamadı; JPEG veya PNG deneyin.'));timer=setTimeout(()=>reject(trError('Fotoğraf açılamadı.')),10000);image.src=url});
  return {image,width:image.naturalWidth,height:image.naturalHeight,close:()=>{image.onload=null;image.onerror=null;image.removeAttribute('src');URL.revokeObjectURL(url)}};
 }catch(e){image.onload=null;image.onerror=null;image.removeAttribute('src');URL.revokeObjectURL(url);throw e}finally{clearTimeout(timer)}
}
export async function scanCastQrPhoto(file,{origin=getOrigin(),doc=globalThis.document}={}){
 if(!file||!Number.isFinite(file.size)||file.size<1)throw trError('QR kodun fotoğrafını seçin.');
 if(file.size>MAX_BYTES)throw trError('Fotoğraf çok büyük. 25 MB altındaki bir görsel seçin.');
 if(file.type&&!/^image\/(?:jpeg|jpg|png|webp|bmp|gif|heic|heif|avif|tiff|x-ms-bmp)$/i.test(file.type))throw trError('QR kodu için bir fotoğraf seçin.');
 const decoded=await loadPhoto(file,doc);
 const canvas=doc?.createElement?.('canvas');
 try{
  if(!canvas||!decoded.width||!decoded.height)throw trError('Fotoğraf okunamadı.');
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw trError('QR okuyucu bu cihazda kullanılamıyor.');
  // Two resolutions help with closely cropped and wider phone snapshots while
  // bounding the decode workload; no pixels are retained after this call.
  const max=Math.max(decoded.width,decoded.height),sizes=[Math.min(max,1400),Math.min(max,MAX_EDGE)];
  for(const edge of [...new Set(sizes)]){
   const ratio=Math.min(1,edge/max);
   canvas.width=Math.max(1,Math.round(decoded.width*ratio));canvas.height=Math.max(1,Math.round(decoded.height*ratio));
   ctx.imageSmoothingEnabled=true;ctx.drawImage(decoded.image,0,0,canvas.width,canvas.height);
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   const code=decodeCastQrPixels(pixels.data,canvas.width,canvas.height,{origin});
   if(code)return code;
  }
  throw trError('Geçerli yayın QR kodu bulunamadı. Yakından, ışığı yansıtmadan tekrar çekin veya oda kodunu girin.');
 }finally{decoded.close();if(canvas){canvas.width=1;canvas.height=1}}
}

// Scan actual video frames locally; scale wide frames but retain enough detail for distant codes.
export function scanCastQrFrame(video,canvas,{origin=getOrigin(),maxEdge=1280,includeSlot=false,centerCrop=false}={}){
 const w=video?.videoWidth,h=video?.videoHeight;
 if(!w||!h||video.readyState<2||!canvas)return '';
 const size=centerCrop?Math.round(Math.min(w,h)*0.78):0;
 const sw=size||w,sh=size||h;
 const ratio=Math.min(1,Math.min(MAX_EDGE,maxEdge)/Math.max(sw,sh));
 const width=Math.max(1,Math.round(sw*ratio)),height=Math.max(1,Math.round(sh*ratio));
 if(canvas.width!==width)canvas.width=width;
 if(canvas.height!==height)canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)return '';
 if(centerCrop)ctx.drawImage(video,Math.round((w-sw)/2),Math.round((h-sh)/2),sw,sh,0,0,width,height);
 else ctx.drawImage(video,0,0,width,height);
 return decodeCastQrPixels(ctx.getImageData(0,0,width,height).data,width,height,{origin,includeSlot});
}
