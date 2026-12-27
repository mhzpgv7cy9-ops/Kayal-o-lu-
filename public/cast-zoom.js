// Hardware-/driver-provided camera zoom. Never crops canvas, replaces the
// camera track, guesses an optical lens, requests media or alters encoder size.
export const CAST_ZOOM_PRESETS=Object.freeze([0.5,1,2,3,5,10,20]);
const EPS=1e-7;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const rounded=v=>Number(v.toFixed(8));
export function cameraZoomRange(track){
 if(!track||track.kind!=='video'||track.readyState==='ended'||typeof track.getCapabilities!=='function'||typeof track.applyConstraints!=='function')return null;
 let zoom;try{zoom=track.getCapabilities()?.zoom}catch{return null}
 if(!zoom||!finite(zoom.min)||!finite(zoom.max)||zoom.min<=0||zoom.max<=zoom.min)return null;
 const base=zoom.min,step=finite(zoom.step)&&zoom.step>0?zoom.step:null;
 let min=Math.max(.5,zoom.min),max=Math.min(20,zoom.max);
 if(step){min=rounded(base+Math.ceil((min-base)/step-EPS)*step);max=rounded(base+Math.floor((max-base)/step+EPS)*step)}
 if(max-min<=EPS)return null;
 return {min,max,step,base};
}
export function cameraZoomActual(track){
 try{const value=track?.getSettings?.().zoom;return finite(value)&&value>0?value:null}catch{return null}
}
export function zoomTarget(value,range){
 if(!range||!finite(value)||value<range.min-EPS||value>range.max+EPS)return null;
 const bounded=Math.max(range.min,Math.min(range.max,value));
 return range.step?rounded(Math.max(range.min,Math.min(range.max,range.base+Math.round((bounded-range.base)/range.step)*range.step))):bounded;
}
export function cameraZoomPresets(range){return CAST_ZOOM_PRESETS.filter(v=>{const n=zoomTarget(v,range);return n!==null&&Math.abs(n-v)<=EPS})}
function zoomConstraints(track,value){
 let previous={};try{previous=track.getConstraints?.()||{}}catch{}
 const {zoom:oldZoom,advanced=[],...other}=previous;
 const retained=(Array.isArray(advanced)?advanced:[]).map(set=>{const {zoom:old,...rest}=set||{};return rest}).filter(rest=>Object.keys(rest).length);
 return {...other,advanced:[...retained,{zoom:value}]};
}
export class CastCameraZoom {
 constructor(onChange=()=>{}){this.onChange=onChange;this.track=null;this.generation=0;this.pending=0;this.queues=new WeakMap();this.ended=null;this.message='Kamerayı açın.'}
 state(){const track=this.track,range=cameraZoomRange(track);return {hasCamera:!!track&&track.readyState!=='ended',range,actual:cameraZoomActual(track),presets:cameraZoomPresets(range),busy:this.pending>0,message:this.message}}
 emit(){this.onChange(this.state())}
 attach(stream){
  const track=stream?.getVideoTracks?.()[0]||null;
  if(track===this.track)return this.state();
  this.detach(false);
  if(!track){this.emit();return this.state()}
  this.track=track;
  this.ended=()=>{if(this.track===track)this.detach()};
  track.addEventListener?.('ended',this.ended,{once:true});
  this.message=cameraZoomRange(track)?'Kameranın desteklediği aralıkta yakınlaştırın.':'Bu kamera/tarayıcı fiziksel kamera zoom kontrolünü sunmuyor.';
  this.emit();return this.state();
 }
 detach(notify=true){
  if(this.track&&this.ended)this.track.removeEventListener?.('ended',this.ended);
  this.track=null;this.ended=null;this.generation++;this.pending=0;this.message='Kamerayı açın.';if(notify)this.emit();
 }
 request(value){
  const track=this.track,gen=this.generation;
  const target=zoomTarget(value,cameraZoomRange(track));
  if(target===null){this.message='Bu zoom değeri kamera tarafından desteklenmiyor.';this.emit();return Promise.resolve(false)}
  const isCurrent=()=>this.track===track&&this.generation===gen&&track.readyState!=='ended';
  this.pending++;this.message='Kamera zoom ayarı uygulanıyor…';this.emit();
  const task=(this.queues.get(track)||Promise.resolve()).catch(()=>{}).then(async()=>{
   if(!isCurrent())return false;
   try{
    // Existing camera resolution, frame rate and facing constraints stay intact.
    // Advanced zoom may be silently ignored by some browsers: only settings
    // readback decides success; never report the requested value as actual.
    await track.applyConstraints(zoomConstraints(track,target));
    if(!isCurrent())return false;
    const actual=cameraZoomActual(track),range=cameraZoomRange(track);
    const tolerance=Math.max(EPS,(range?.step||0)*0.1,Math.abs(target)*0.00001);
    if(actual===null){this.message='Kamera zoom değerini bildirmiyor; değişiklik doğrulanamadı.';return false}
    if(Math.abs(actual-target)>tolerance){this.message='Kamera istenen zoom değerini uygulamadı; gerçek değer gösteriliyor.';return false}
    this.message='Kameranın bildirdiği zoom değeri uygulandı.';return true;
   }catch{if(isCurrent())this.message='Kamera zoom ayarını kabul etmedi; gerçek değer gösteriliyor.';return false}
  }).finally(()=>{if(isCurrent()){this.pending=Math.max(0,this.pending-1);this.emit()}});
  this.queues.set(track,task);
  return task;
 }
}
const make=(doc,tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
const fmt=n=>n===null?'—':rounded(n).toLocaleString('tr-TR',{maximumFractionDigits:4})+'×';
export function createCastZoomControl(doc=globalThis.document){
 const root=make(doc,'section','broadcast-operator cast-zoom');
 const title=make(doc,'h3','','KAMERA ZOOM');const value=make(doc,'strong','','Gerçek zoom: —');
 const slider=make(doc,'input','cast-zoom-range');slider.type='range';slider.disabled=true;slider.min='.5';slider.max='20';slider.step='any';slider.setAttribute('aria-label','Kamera zoom ayarı');
 const presets=make(doc,'div','broadcast-actions cast-zoom-presets');
 const status=make(doc,'p','broadcast-status','Kamerayı açın.');status.setAttribute('role','status');
 const info=make(doc,'p','broadcast-note','Yalnızca kameranın tarayıcıya sunduğu zoom kullanılır. Optik/dijital farkı her cihazda bildirilmiyor; kalite kaybı olmaması garanti edilemez. Desteklenmeyen lensler veya değerler etkin değildir.');
 const buttons=CAST_ZOOM_PRESETS.map(p=>{const b=make(doc,'button','outline',fmt(p));b.type='button';b.disabled=true;b.addEventListener('click',()=>{void control.request(p)});presets.append(b);return b});
 const control=new CastCameraZoom(({range,actual,presets:allowed,busy,message})=>{
  root.setAttribute('aria-busy',String(busy));
  value.textContent='Gerçek zoom: '+fmt(actual);
  status.textContent=message+(range?' · Aralık '+fmt(range.min)+' – '+fmt(range.max):'');
  slider.disabled=!range||busy;slider.setAttribute('aria-valuetext',actual===null?'Kamera zoom değerini bildirmiyor':fmt(actual));
  if(range){slider.min=String(range.min);slider.max=String(range.max);slider.step=range.step?String(range.step):'any';if(actual!==null)slider.value=String(Math.max(range.min,Math.min(range.max,actual)))}
  for(let i=0;i<buttons.length;i++){const p=CAST_ZOOM_PRESETS[i],enabled=allowed.includes(p);buttons[i].disabled=!enabled||busy;buttons[i].title=enabled?'Kamera destekliyor':'Kamera bu zoom değerini desteklemiyor';buttons[i].setAttribute('aria-pressed',String(actual!==null&&Math.abs(actual-p)<=EPS))}
 });
 slider.addEventListener('change',()=>{void control.request(Number(slider.value))});
 root.append(title,value,slider,presets,status,info);
 control.emit();
 return {element:root,attach:stream=>control.attach(stream),detach:()=>control.detach(),controller:control};
}
