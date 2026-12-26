import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {broadcastScore,localCameraConstraints,stopMedia,drawBroadcastFrame} from '../public/broadcast-studio.js';
test('score only reflects actual match; null is not a fabricated zero',()=>{assert.equal(broadcastScore({home:'Karabulut',away:'Kayalıoğlu',status:'scheduled',homeScore:null,awayScore:null}).score,'–  :  –');assert.equal(broadcastScore({home:'A',away:'B',status:'live',homeScore:1,awayScore:0,minute:'75'}).score,'1  :  0');assert.equal(broadcastScore({status:'finished'}).time,'MAÇ SONU')});
test('camera requested only with device-appropriate 720p/1080p and tracks stop',()=>{assert.equal(localCameraConstraints().video.width.ideal,1280);assert.equal(localCameraConstraints('1080').video.width.ideal,1920);let stopped=0;stopMedia({getTracks:()=>[{stop(){stopped++}},{stop(){stopped++}}]});assert.equal(stopped,2)});
test('video canvas draws score and test indicator; no fake stream or invented lineup',()=>{const outputs=[];const ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v){outputs.push(v)},drawImage(){}};drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{scene:'lineup',match:{home:'A',away:'B',status:'scheduled'}});assert.ok(outputs.includes('DENEME • YAYIN YOK'));assert.ok(outputs.includes('Onaylı ilk 11 henüz girilmedi'));assert.ok(outputs.includes('–  :  –'))});
test('UI is admin gated and local camera; shell caches studio, microphone permission same origin only',()=>{const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');assert.match(get('public/app.js'),/if\(editGroup==='broadcast'\).*broadcastStudioView/);assert.match(get('public/sw.js'),/broadcast-studio\.js\?v=144/);assert.match(get('vercel.json'),/microphone=\(self\)/);assert.doesNotMatch(get('public/broadcast-studio.js'),/MediaRecorder|RTMPConnection|fetch\(/)});
test('landscape opens full-screen and manual exit persists until next rotation',async()=>{
 const {studioLayout}=await import('../public/broadcast-studio.js');
 let state={landscape:false,full:false,controls:false};
 state=studioLayout(state,{type:'orientation',landscape:true});assert.deepEqual(state,{landscape:true,full:true,controls:false});
 state=studioLayout(state,{type:'controls'});assert.equal(state.controls,true);
 state=studioLayout(state,{type:'toggle'});assert.equal(state.full,false);assert.equal(state.controls,false);
 state=studioLayout(state,{type:'orientation',landscape:true});assert.equal(state.full,false);
 state=studioLayout(state,{type:'orientation',landscape:false});assert.equal(state.full,false);
 state=studioLayout(state,{type:'orientation',landscape:true});assert.equal(state.full,true);
});
test('full screen is device viewport, not a rotated portrait preview',()=>{
 const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const css=get('public/broadcast-studio.css'),js=get('public/broadcast-studio.js');
 assert.match(css,/broadcast-studio\.broadcast-fullscreen\{position:fixed;inset:0/);
 assert.match(css,/height:100dvh/);assert.match(css,/object-fit:contain/);
 assert.match(css,/env\(safe-area-inset-right/);assert.match(js,/orientation: landscape/);
 assert.match(js,/Tam ekrandan çık/);assert.match(js,/broadcast-fullscreen-active/);
});
