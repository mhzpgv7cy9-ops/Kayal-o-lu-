// Local-only crop/contain editor. No upload occurs until the caller receives Apply.
const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number.isFinite(+n)?+n:min));
export const PHOTO_RATIOS=[['original','Orijinal'],['1:1','1:1 · Kare'],['4:5','4:5 · Dikey'],['2:3','2:3 · Portre'],['3:2','3:2 · Yatay'],['16:9','16:9 · Geniş'],['9:16','9:16 · Hikâye']];
export function photoRatio(value,iw,ih){
 const found=PHOTO_RATIOS.find(([key])=>key===value);
 if(!found||value==='original')return iw/ih;
 const [w,h]=value.split(':').map(Number);return w/h;
}
export function photoFrame(iw,ih,w,h,{mode='fit',zoom=1,x=0,y=0}={}){
 if(![iw,ih,w,h].every(v=>Number.isFinite(v)&&v>0))throw Error('Fotoğraf boyutu geçersiz.');
 const crop=mode==='crop',scale=crop?Math.max(w/iw,h/ih)*clamp(zoom,1,4):Math.min(w/iw,h/ih);
 const dw=iw*scale,dh=ih*scale,ex=Math.max(0,(dw-w)/2),ey=Math.max(0,(dh-h)/2);
 return {x:(w-dw)/2+(crop?clamp(x,-1,1)*ex:0),y:(h-dh)/2+(crop?clamp(y,-1,1)*ey:0),w:dw,h:dh,ex,ey};
}
export function photoSize(iw,ih,ratio,max=1600){
 if(![iw,ih,ratio,max].every(v=>Number.isFinite(v)&&v>0))throw Error('Fotoğraf boyutu geçersiz.');
 // Preserve original detail, never stretch the photograph.
 const w=Math.min(max,Math.max(iw,ih*ratio)),h=w/ratio,limit=Math.min(1,max/h);
 return {width:Math.max(1,Math.round(w*limit)),height:Math.max(1,Math.round(h*limit))};
}
function paint(canvas,image,state,max){
 const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
 const size=photoSize(iw,ih,photoRatio(state.ratio,iw,ih),max);
 canvas.width=size.width;canvas.height=size.height;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Fotoğraf işlenemedi.');
 const f=photoFrame(iw,ih,size.width,size.height,state);
 ctx.clearRect(0,0,size.width,size.height);
 if(state.background==='white'||state.background==='black'){ctx.fillStyle=state.background==='white'?'#fff':'#141414';ctx.fillRect(0,0,size.width,size.height)}
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,f.x,f.y,f.w,f.h);return f;
}
export function photoDisplayFit(url){try{const u=new URL(url);return u.pathname==='/api/club'&&u.searchParams.get('action')==='image'&&u.searchParams.get('fit')==='contain'?'contain':'cover'}catch{return 'cover'}}
export async function loadPhotoSource(source,{ImageClass=globalThis.Image,urlApi=globalThis.URL,origin=globalThis.location?.origin}={}){
 const local=typeof source!=='string';let url;
 if(local){if(!source?.size||source.size>15_000_000)throw Error('En fazla 15 MB fotoğraf seçin.');if(source.type&&!source.type.startsWith('image/'))throw Error('Bir görsel dosyası seçin.');url=urlApi.createObjectURL(source)}
 else{const u=new URL(source,origin);if(u.protocol!=='https:'&&u.origin!==origin)throw Error('Geçerli bir görsel adresi seçin.');url=u.href}
 try{return await new Promise((resolve,reject)=>{const i=new ImageClass();if(!local&&new URL(url).origin!==origin)i.crossOrigin='anonymous';i.onload=()=>resolve(i);i.onerror=()=>reject(Error(local?'Fotoğraf açılamadı. JPG, PNG veya WebP deneyin.':'Bu adres düzenlemeye izin vermiyor. Fotoğrafı cihazından yeniden seç.'));i.src=url})}
 finally{if(local)urlApi.revokeObjectURL(url)}
}
function el(doc,tag,cls,txt){const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e}
function button(doc,text,fn,cls='outline'){const e=el(doc,'button',cls,text);e.type='button';e.addEventListener('click',fn);return e}
function label(doc,text,child){const e=el(doc,'label','photo-editor-field',text);e.append(child);return e}
export function editPhoto(image,{document:doc=globalThis.document,max=1600,initialRatio='original',title='Fotoğrafı düzenle'}={}){
 const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
 if(!iw||!ih)throw Error('Fotoğraf boyutu geçersiz.');
 return new Promise((resolve,reject)=>{
  let done=false,drag=null;const state={ratio:initialRatio,mode:'fit',zoom:1,x:0,y:0,background:'transparent'};
  const prior=doc.activeElement,dialog=el(doc,'dialog','photo-editor');dialog.setAttribute('aria-label',title);
  const header=el(doc,'div','photo-editor-header');header.append(el(doc,'h2','',title),button(doc,'✕',()=>finish(null)));
  const hint=el(doc,'p','meta','Fotoğrafı ekrana sığdır veya kırp. Kırpma modunda sürükleyerek konumlandır.');
  const canvas=el(doc,'canvas','photo-editor-preview');canvas.setAttribute('aria-label','Fotoğraf önizlemesi');const frame=el(doc,'div','photo-editor-frame');frame.append(canvas);
  const modes=el(doc,'div','photo-editor-modes');
  const fit=button(doc,'Ekrana sığdır',()=>setMode('fit')),crop=button(doc,'Kırp / doldur',()=>setMode('crop'));modes.append(fit,crop);
  const ratio=el(doc,'select');for(const [v,t] of PHOTO_RATIOS){const o=el(doc,'option','',t);o.value=v;ratio.append(o)}ratio.value=state.ratio;
  const bg=el(doc,'select');for(const [v,t] of [['transparent','Şeffaf'],['white','Beyaz'],['black','Siyah']]){const o=el(doc,'option','',t);o.value=v;bg.append(o)}bg.value=state.background;
  const zoom=el(doc,'input');zoom.type='range';zoom.min='1';zoom.max='4';zoom.step='.05';zoom.value='1';
  const horizontal=el(doc,'input'),vertical=el(doc,'input');for(const input of [horizontal,vertical]){input.type='range';input.min='-1';input.max='1';input.step='.02';input.value='0'}
  const sliders=el(doc,'div','photo-editor-sliders');sliders.append(label(doc,'Yakınlaştır',zoom),label(doc,'Yatay konum',horizontal),label(doc,'Dikey konum',vertical));
  const details=el(doc,'div','photo-editor-options');details.append(label(doc,'Çerçeve oranı',ratio),label(doc,'Boşluk rengi',bg));
  const status=el(doc,'p','meta');status.setAttribute('role','status');
  const actions=el(doc,'div','photo-editor-actions');actions.append(button(doc,'Sıfırla',()=>{Object.assign(state,{ratio:'original',mode:'fit',zoom:1,x:0,y:0,background:'transparent'});ratio.value=state.ratio;bg.value=state.background;render()}),button(doc,'Vazgeç',()=>finish(null)),button(doc,'Uygula',()=>{try{const out=doc.createElement('canvas');paint(out,image,state,max);out.dataset.displayFit=state.mode==='fit'?'contain':'cover';finish(out)}catch(e){status.textContent=e.message||'Fotoğraf işlenemedi.'}},'photo-editor-apply'));
  function finish(result,error){if(done)return;done=true;try{if(dialog.open)dialog.close();dialog.remove();if(prior?.isConnected)prior.focus({preventScroll:true})}finally{error?reject(error):resolve(result)}}
  function render(){const cropMode=state.mode==='crop';sliders.hidden=!cropMode;fit.setAttribute('aria-pressed',String(!cropMode));crop.setAttribute('aria-pressed',String(cropMode));zoom.value=String(state.zoom);horizontal.value=String(state.x);vertical.value=String(state.y);canvas.classList.toggle('is-crop',cropMode);const f=paint(canvas,image,state,540);horizontal.disabled=f.ex<.01;vertical.disabled=f.ey<.01;bg.disabled=cropMode;const out=photoSize(iw,ih,photoRatio(state.ratio,iw,ih),max);status.textContent=out.width+' × '+out.height+' px';}
  function setMode(mode){state.mode=mode;state.zoom=1;state.x=state.y=0;render()}
  ratio.addEventListener('change',()=>{state.ratio=ratio.value;state.x=state.y=0;render()});
  bg.addEventListener('change',()=>{state.background=bg.value;render()});
  for(const [input,key] of [[zoom,'zoom'],[horizontal,'x'],[vertical,'y']])input.addEventListener('input',()=>{state[key]=Number(input.value);render()});
  canvas.addEventListener('pointerdown',e=>{if(state.mode!=='crop')return;const r=canvas.getBoundingClientRect(),f=photoFrame(iw,ih,canvas.width,canvas.height,state);drag={id:e.pointerId,cx:e.clientX,cy:e.clientY,sx:state.x,sy:state.y,ex:f.ex*r.width/canvas.width,ey:f.ey*r.height/canvas.height};canvas.setPointerCapture?.(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;state.x=drag.ex>.01?clamp(drag.sx+(e.clientX-drag.cx)/drag.ex,-1,1):0;state.y=drag.ey>.01?clamp(drag.sy+(e.clientY-drag.cy)/drag.ey,-1,1):0;render()});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null});
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null)});dialog.addEventListener('close',()=>finish(null));
  dialog.append(header,hint,frame,modes,details,sliders,status,actions);doc.body.append(dialog);
  try{render();dialog.showModal()}catch(e){finish(null,e)}
 })
}
export function encodeEditedPhoto(canvas,{document:doc=globalThis.document,maxData=1_300_000}={}){
 // WebP keeps transparency. On browsers without WebP encoding, use PNG and
 // downscale only if needed; never flatten a transparent crest.
 let current=canvas;
 for(let pass=0;pass<10;pass++){
  for(const [type,q] of [['image/webp',.88],['image/webp',.72],['image/webp',.55],['image/png',1]]){
   const data=current.toDataURL(type,q);if(data.startsWith('data:'+type+';base64,')&&data.length<=maxData)return {type,base64:data.split(',')[1]}
  }
  const smaller=doc.createElement('canvas');smaller.width=Math.max(1,Math.round(current.width*.78));smaller.height=Math.max(1,Math.round(current.height*.78));const ctx=smaller.getContext('2d');if(!ctx)break;ctx.drawImage(current,0,0,smaller.width,smaller.height);current=smaller;
 }
 throw Error('Görsel çok büyük; daha küçük bir dosya seçin.');
}
