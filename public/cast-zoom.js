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
// One outstanding driver/RTC command and one latest intent. Fast wheel/touch
// gestures never accumulate obsolete zoom operations.
export function createLatestZoom(send,{interval=65,now=Date.now}={}){
 let pending=null,active=null,epoch=0,timer=null,lastStart=-Infinity,target=null;
 function pump(){
  if(active||!pending)return;
  const wait=interval-(now()-lastStart);if(wait>0){clearTimeout(timer);timer=setTimeout(pump,wait);return}
  const item=pending;pending=null;active=item;lastStart=now();
  Promise.resolve().then(()=>item.epoch===epoch?send(item.value):false).then(v=>item.resolve(v===true),()=>item.resolve(false)).finally(()=>{if(active!==item)return;active=null;if(item.epoch===epoch&&!pending)target=null;pump()})
 }
 return {request(value){if(!Number.isFinite(value))return Promise.resolve(false);target=value;if(pending)pending.resolve(false);const promise=new Promise(resolve=>{pending={value,resolve,epoch}});pump();return promise},
 cancel(){epoch++;target=null;clearTimeout(timer);timer=null;if(pending){pending.resolve(false);pending=null}if(active){active.resolve(false);active=null}},
 get target(){return target},get busy(){return !!active||!!pending}};
}
// Keep the input's thumb under the pointer while the true camera readback may
// arrive later. The status label always shows the actual hardware value.
export function bindCastZoomSlider(slider,{getState,request}){
 let dragging=false,pending=false,serial=0,lastSent=null,rangeKey='',scope=null,rotatedPointer=null,rotatedTouch=null;
 function paint(){
  const z=getState(),r=z?.range,key=z?.scope??null;
  if(key!==scope){scope=key;dragging=false;pending=false;lastSent=null;rotatedPointer=rotatedTouch=null;serial++}
  const rk=r?JSON.stringify(r):'';slider.disabled=!r;
  if(r&&rk!==rangeKey){slider.min=String(r.min);slider.max=String(r.max);slider.step=r.step?String(r.step):'any'}
  rangeKey=rk;
  if(!r){dragging=false;pending=false;lastSent=null;return}
  if(!dragging&&!pending&&Number.isFinite(z.actual)){slider.value=String(Math.max(r.min,Math.min(r.max,z.actual)));lastSent=null}
  slider.setAttribute('aria-valuetext',Number.isFinite(z.actual)?z.actual+'× gerçek zoom':'Kamera gerçek değeri bildirmiyor');
 }
 function submit(value){
  const z=getState(),r=z?.range;if(!r||!Number.isFinite(value))return;
  value=Math.max(r.min,Math.min(r.max,value));if(pending&&Math.abs(value-lastSent)<1e-7)return;
  const id=++serial;lastSent=value;pending=true;
  Promise.resolve(request(value)).catch(()=>false).finally(()=>{if(id!==serial)return;pending=false;paint()});
 }
 const end=()=>{dragging=false;submit(Number(slider.value));paint()};
 // Safari/Chromium native range drags follow the unrotated axis when the
 // entire virtual landscape studio is rotated 90deg. Interpret the physical
 // vertical gesture ourselves only in that mode; keep native horizontal and
 // keyboard interactions elsewhere.
 function rotatedRect(){const r=slider.getBoundingClientRect?.();return slider.closest?.('.broadcast-virtual-landscape')&&r&&r.height>r.width?r:null}
 function applyRotated(y){const rect=rotatedRect(),r=getState()?.range;if(!rect||!r||!Number.isFinite(y))return;const inset=Math.min(9,rect.height/8),ratio=Math.max(0,Math.min(1,(y-rect.top-inset)/Math.max(1,rect.height-2*inset)));slider.value=String(r.min+(r.max-r.min)*ratio);submit(Number(slider.value))}
 slider.addEventListener('pointerdown',e=>{dragging=true;if(rotatedRect()&&Number.isFinite(e.clientY)){e.preventDefault();rotatedPointer=e.pointerId;try{slider.setPointerCapture?.(e.pointerId)}catch{}applyRotated(e.clientY)}});
 slider.addEventListener('pointermove',e=>{if(rotatedPointer!==null&&e.pointerId===rotatedPointer){e.preventDefault();applyRotated(e.clientY)}});
 slider.addEventListener('pointerup',e=>{if(rotatedPointer!==null&&e.pointerId===rotatedPointer){e.preventDefault();applyRotated(e.clientY);rotatedPointer=null;try{slider.releasePointerCapture?.(e.pointerId)}catch{}}end()});
 slider.addEventListener('pointercancel',()=>{rotatedPointer=null;dragging=false;paint()});
 slider.addEventListener('lostpointercapture',()=>{rotatedPointer=null;dragging=false;paint()});
 slider.addEventListener('touchstart',e=>{dragging=true;if(rotatedRect()){e.preventDefault();if(rotatedPointer===null){const t=e.changedTouches?.[0];if(t){rotatedTouch=t.identifier;applyRotated(t.clientY)}}}},{passive:false});
 slider.addEventListener('touchmove',e=>{if(rotatedRect()){e.preventDefault();if(rotatedPointer===null&&rotatedTouch!==null){const t=Array.from(e.changedTouches||[]).find(t=>t.identifier===rotatedTouch);if(t)applyRotated(t.clientY)}}},{passive:false});
 slider.addEventListener('touchend',e=>{if(rotatedRect()){e.preventDefault();if(rotatedPointer!==null)return;const t=Array.from(e.changedTouches||[]).find(t=>t.identifier===rotatedTouch);if(t)applyRotated(t.clientY);rotatedTouch=null}end()},{passive:false});
 slider.addEventListener('touchcancel',()=>{rotatedTouch=null;dragging=false;paint()},{passive:true});
 slider.addEventListener('input',()=>submit(Number(slider.value)));
 slider.addEventListener('change',end);
 slider.addEventListener('wheel',e=>{const z=getState(),r=z?.range;if(!r)return;e.preventDefault();const delta=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;if(!delta)return;const base=Number(slider.value),step=r.step||Math.max(.1,(r.max-r.min)/40),value=Math.max(r.min,Math.min(r.max,base+(delta<0?1:-1)*step));slider.value=String(value);submit(Number(slider.value))},{passive:false});
 return {paint};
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
    const exact=()=>{const requested=zoomConstraints(track,target);requested.advanced=requested.advanced.filter(set=>!Object.prototype.hasOwnProperty.call(set,'zoom'));return track.applyConstraints({...requested,zoom:{exact:target}})};
    let triedExact=false;try{await track.applyConstraints(zoomConstraints(track,target))}catch(e){if(!isCurrent())return false;triedExact=true;await exact()}
    if(!isCurrent())return false;
    let actual=cameraZoomActual(track);const range=cameraZoomRange(track);
    const tolerance=Math.max(EPS,(range?.step||0)*0.1,Math.abs(target)*0.00001);
    if(!triedExact&&actual!==null&&Math.abs(actual-target)>tolerance&&isCurrent()){
     try{await exact();if(!isCurrent())return false;actual=cameraZoomActual(track)}catch{}
    }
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
 const buttons=CAST_ZOOM_PRESETS.map(p=>{const b=make(doc,'button','outline',fmt(p));b.type='button';b.disabled=true;b.addEventListener('click',()=>{void live.request(p)});presets.append(b);return b});
 let binding=null;const control=new CastCameraZoom(({range,actual,presets:allowed,busy,message})=>{
  root.setAttribute('aria-busy',String(busy));
  value.textContent='Gerçek zoom: '+fmt(actual);
  status.textContent=message+(range?' · Aralık '+fmt(range.min)+' – '+fmt(range.max):'');
  binding?.paint();
  for(let i=0;i<buttons.length;i++){const p=CAST_ZOOM_PRESETS[i],enabled=allowed.includes(p);buttons[i].disabled=!enabled;buttons[i].title=enabled?'Kamera destekliyor':'Kamera bu zoom değerini desteklemiyor';buttons[i].setAttribute('aria-pressed',String(actual!==null&&Math.abs(actual-p)<=EPS))}
 });
 const live=createLatestZoom(value=>control.request(value));binding=bindCastZoomSlider(slider,{getState:()=>({...control.state(),scope:control.generation}),request:value=>live.request(value)});
 root.append(title,value,slider,presets,status,info);
 control.emit();
 return {element:root,attach:stream=>{if(stream?.getVideoTracks?.()[0]!==control.track)live.cancel();return control.attach(stream)},detach:()=>{live.cancel();control.detach()},controller:control,requestLive:value=>live.request(value),get target(){return live.target}};
}
