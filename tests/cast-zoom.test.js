import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraZoomRange,cameraZoomPresets,cameraZoomActual,zoomTarget,CastCameraZoom} from '../public/cast-zoom.js';
function mockTrack({min=1,max=5,step=.1,actual=1,ignore=false,readback=true,error=false,gate=null}={}){
 let current=actual,active=0,maxActive=0;
 const listeners=new Map(),calls=[];
 const track={kind:'video',readyState:'live',calls,
  getCapabilities(){return {zoom:{min,max,step}}},
  getSettings(){return readback?{zoom:current}:{}},
  getConstraints(){return {width:{ideal:1920},height:{ideal:1080},frameRate:{max:30},facingMode:'environment',zoom:2,advanced:[{pan:3,zoom:2}]}},
  async applyConstraints(c){calls.push(c);active++;maxActive=Math.max(active,maxActive);
   try{if(gate)await gate();if(error)throw Error('constraint');if(!ignore)current=c.advanced.at(-1).zoom;}finally{active--}},
  addEventListener(name,fn){listeners.set(name,fn)},removeEventListener(name,fn){if(listeners.get(name)===fn)listeners.delete(name)},
  end(){this.readyState='ended';listeners.get('ended')?.()},
  get maxActive(){return maxActive}
 };return track;
}
const stream=track=>({getVideoTracks:()=>track?[track]:[]});
test('capability bounds, exact supported presets, actionable step and unsupported range',()=>{
 assert.equal(cameraZoomRange(null),null);
 assert.equal(cameraZoomRange({kind:'video',readyState:'live',getCapabilities:()=>({}),applyConstraints(){}}),null);
 assert.equal(cameraZoomRange(mockTrack({min:2,max:2})),null);
 assert.deepEqual(cameraZoomRange(mockTrack({min:.5,max:40,step:.1})),{min:.5,max:20,step:.1,base:.5});
 const r=cameraZoomRange(mockTrack({min:1,max:4,step:.3}));
 assert.deepEqual(cameraZoomPresets(r),[1]);
 assert.equal(zoomTarget(2,r),1.9);
 assert.equal(zoomTarget(.5,r),null);assert.equal(zoomTarget(20,r),null);
 assert.deepEqual(cameraZoomPresets(cameraZoomRange(mockTrack({min:.5,max:20,step:.1}))),[.5,1,2,3,5,10,20]);
});
test('real camera constraints and readback, unsupported presets never applied',async()=>{
 const track=mockTrack(),control=new CastCameraZoom();
 control.attach(stream(track));
 assert.equal(await control.request(.5),false);assert.equal(track.calls.length,0);
 assert.equal(await control.request(3),true);assert.equal(cameraZoomActual(track),3);assert.equal(control.state().actual,3);
 assert.deepEqual(track.calls[0],{width:{ideal:1920},height:{ideal:1080},frameRate:{max:30},facingMode:'environment',advanced:[{pan:3},{zoom:3}]});
 assert.equal(await control.request(20),false);assert.equal(track.calls.length,1);
});
test('ignored or rejected constraints never pretend to apply requested value',async()=>{
 for(const props of [{ignore:true},{error:true},{readback:false}]){
  const track=mockTrack(props),control=new CastCameraZoom();control.attach(stream(track));
  assert.equal(await control.request(3),false);assert.equal(control.state().actual,props.readback===false?null:1);
  assert.match(control.state().message,/uygulamadı|kabul etmedi|doğrulanamadı/);assert.equal(control.state().busy,false)
 }
});
test('requests serialize and changes completing on old track do not affect new stream',async()=>{
 const releases=[];const slow=mockTrack({gate:()=>new Promise(r=>releases.push(r))});const control=new CastCameraZoom();
 control.attach(stream(slow));const p1=control.request(2),p2=control.request(3);
 await new Promise(r=>setImmediate(r));assert.equal(slow.calls.length,1);
 releases.shift()();await p1;await new Promise(r=>setImmediate(r));assert.equal(slow.calls.length,2);assert.equal(slow.maxActive,1);
 const fresh=mockTrack({actual:1});control.attach(stream(fresh));assert.equal(await control.request(4),true);
 releases.shift()();assert.equal(await p2,false);assert.equal(control.state().actual,4);
 fresh.end();assert.equal(control.state().range,null);assert.equal(control.state().hasCamera,false)
});

test('live zoom coalesces rapid drag inputs, keeps latest endpoint, and cancels stale track intent',async()=>{
 const {createLatestZoom}=await import('../public/cast-zoom.js');
 const calls=[],release=[];const q=createLatestZoom(v=>{calls.push(v);return new Promise(r=>release.push(r))},{interval:0});
 const p1=q.request(1.5),p2=q.request(2),p3=q.request(4.8);
 await new Promise(r=>setImmediate(r));assert.deepEqual(calls,[1.5]);assert.equal(await p2,false);
 release.shift()(true);assert.equal(await p1,true);await new Promise(r=>setImmediate(r));assert.deepEqual(calls,[1.5,4.8]);assert.equal(q.target,4.8);
 release.shift()(true);assert.equal(await p3,true);await new Promise(r=>setImmediate(r));assert.equal(q.target,null);
 const old=q.request(2.5);await new Promise(r=>setImmediate(r));q.cancel();assert.equal(await old,false);const fresh=q.request(5);await new Promise(r=>setImmediate(r));assert.equal(calls.at(-1),5);
 release.shift()(true);release.shift()(true);assert.equal(await fresh,true);
});
test('range drag and wheel apply continuously without resetting thumb while the camera is busy',async()=>{
 const {bindCastZoomSlider,createLatestZoom}=await import('../public/cast-zoom.js');
 class Slider extends EventTarget{constructor(){super();this.value='1';this.attrs={};}setAttribute(k,v){this.attrs[k]=v}}
 let actual=1,scope=1;const slider=new Slider(),calls=[],release=[];
 const queue=createLatestZoom(v=>{calls.push(v);return new Promise(r=>release.push(()=>{actual=v;r(true)}))},{interval:0});
 const binding=bindCastZoomSlider(slider,{getState:()=>({scope,range:{min:1,max:5,step:.1},actual,busy:queue.busy}),request:v=>queue.request(v)});
 binding.paint();assert.equal(slider.disabled,false);
 slider.dispatchEvent(new Event('pointerdown'));slider.value='2';slider.dispatchEvent(new Event('input'));await new Promise(r=>setImmediate(r));assert.deepEqual(calls,[2]);
 slider.value='3';slider.dispatchEvent(new Event('input'));slider.value='4.7';slider.dispatchEvent(new Event('input'));
 binding.paint();assert.equal(slider.value,'4.7');assert.equal(slider.disabled,false);
 slider.dispatchEvent(new Event('pointerup'));release.shift()();await new Promise(r=>setImmediate(r));assert.deepEqual(calls,[2,4.7]);binding.paint();assert.equal(slider.value,'4.7');
 release.shift()();await new Promise(r=>setImmediate(r));assert.equal(actual,4.7);
 const ev=new Event('wheel',{cancelable:true});Object.defineProperties(ev,{deltaY:{value:-1},deltaX:{value:0}});slider.dispatchEvent(ev);assert.equal(ev.defaultPrevented,true);await new Promise(r=>setImmediate(r));assert.ok(Math.abs(calls.at(-1)-4.8)<1e-7);
 release.shift()();await new Promise(r=>setImmediate(r));assert.ok(Math.abs(actual-4.8)<1e-7);
});
test('driver ignoring advanced zoom can use exact constraint fallback without changing capture dimensions',async()=>{
 const t=mockTrack({ignore:true});let actual=1;const calls=[];
 t.getSettings=()=>({zoom:actual});t.applyConstraints=async c=>{calls.push(c);if(c.zoom?.exact)actual=c.zoom.exact};
 const z=new CastCameraZoom();z.attach(stream(t));assert.equal(await z.request(3),true);
 assert.equal(calls.length,2);assert.equal(calls[1].zoom.exact,3);assert.deepEqual(calls[1].width,{ideal:1920});assert.equal(z.state().actual,3);
});

test('virtual landscape slider maps screen vertical touch/pointer movement to rotated zoom range',async()=>{
 const {bindCastZoomSlider}=await import('../public/cast-zoom.js');
 class Slider extends EventTarget{constructor(){super();this.value='1'}setAttribute(){}closest(){return {}}getBoundingClientRect(){return {width:30,height:150,top:50}}setPointerCapture(){}releasePointerCapture(){}}
 const sl=new Slider(),calls=[];let actual=1;const b=bindCastZoomSlider(sl,{getState:()=>({range:{min:1,max:5,step:.1},scope:1,actual}),request:async v=>{calls.push(v);actual=v;return true}});
 b.paint();
 function gesture(type,y){const e=new Event(type,{cancelable:true});Object.defineProperties(e,{pointerId:{value:3},clientY:{value:y}});sl.dispatchEvent(e);assert.equal(e.defaultPrevented,true)}
 gesture('pointerdown',65);gesture('pointermove',120);gesture('pointermove',175);gesture('pointerup',193);await new Promise(r=>setImmediate(r));
 assert.ok(calls[0]<2);assert.ok(calls.some(n=>n>=2.5&&n<3.5));assert.ok(actual>4.8);assert.equal(sl.disabled,false)
});
