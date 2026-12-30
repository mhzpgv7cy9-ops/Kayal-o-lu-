import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DASH_FORMAT,dashProfile,encodeBase64,joinBytes,createCastUploadQueue} from '../public/cast-live-encoder.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
test('DASH client encodes bounded binary segments without corrupting bytes',()=>{
 const data=Uint8Array.from({length:1048576},(_,i)=>i%256);
 assert.deepEqual(Buffer.from(encodeBase64(data),'base64'),Buffer.from(data));
 assert.deepEqual(joinBytes(data.subarray(0,13),data.subarray(13)),data);
 assert.deepEqual(DASH_FORMAT,{container:'webm',width:1280,height:720,frameRate:30,codecs:'vp8,opus'});
});
test('program output contains live graphics without false rehearsal watermark',()=>{
 const outputs=[];const ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v){outputs.push(v)},drawImage(){}};
 drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{test:false,match:{home:'Kayalıoğluspor',away:'Karabulutspor',homeScore:1,awayScore:0,status:'live',minute:'20:00'}});
 assert.ok(outputs.includes('1  :  0'));assert.ok(!outputs.includes('DENEME • YAYIN YOK'));
});
test('direct broadcast is restricted to club channel and explicit private-default action',()=>{
 const control=readFileSync(new URL('../public/cast-live-control.js',import.meta.url),'utf8'),studio=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(control,/UC5hDAWoPiNP-qc9fmiwo7CA/);assert.match(control,/option\(privacy,'private'/);assert.match(control,/isProgramReady\?\.\(\)/);assert.match(control,/state\.canStart&&segments>0/);assert.match(control,/state\.lifecycleStatus==='live'/);
 assert.match(studio,/getProgramCanvas:\(\)=>\{renderProgramFrame/);assert.match(studio,/getProgramAudioTrack:/);assert.match(studio,/test:!\['buffering','starting','live'\]/);
});

test('slow or failed uploads are parallel, bounded and skip old media without ending the broadcast',async()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));let active=0,peak=0,warnings=0,fatal=0,accepted=[];
 const queue=createCastUploadQueue({parallel:3,limit:4,send:async item=>{active++;peak=Math.max(peak,active);await wait(12);active--;if(item.number===2)throw Object.assign(Error('slow'),{status:502});return {upstreamStatus:200}},onSegment:it=>accepted.push(it.number),onWarning:()=>warnings++,onFatal:()=>fatal++});
 for(let i=1;i<=20;i++)queue.push({number:i,bytes:Uint8Array.of(i)});
 await wait(100);assert.equal(peak,3);assert.ok(queue.state.dropped>0);assert.ok(accepted.includes(20));assert.ok(warnings>0);assert.equal(fatal,0);await queue.close()
});
test('fatal authorization failure closes the bounded queue once',async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));let fatal=0;const q=createCastUploadQueue({send:async()=>{throw Object.assign(Error('expired'),{status:410,permanent:true})},onFatal:()=>fatal++});q.push({number:1,bytes:Uint8Array.of(1)});await wait(30);assert.equal(fatal,1);await q.close()});

test('Full HD mode selects real 1920×1080 at 60 FPS and keeps stable 720p mode available',()=>{const high=dashProfile('1080p60');assert.equal(high.width,1920);assert.equal(high.height,1080);assert.equal(high.frameRate,60);assert.equal(high.bitrate,6800000);assert.equal(dashProfile('720p30').frameRate,30);assert.equal(dashProfile('constructor').height,720)});

test('remote/stale YouTube session is never stopped by automatic page disposal',()=>{
 const control=readFileSync(new URL('../public/cast-live-control.js',import.meta.url),'utf8');
 assert.match(control,/localPublisher=true;segments=0/);
 assert.match(control,/if\(localPublisher&&active\(\)\)void finish\(\)/);
 assert.match(control,/isLocalPublisher:\(\)=>localPublisher&&active\(\)/);
});
test('joining director during direct publishing preserves existing camera, encoder and audio',()=>{
 const studio=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(studio,/if\(stream&&!keepPublisher&&!hybrid\)closeCamera\(\);hybridRoom=hybrid;publishingCamera=keepPublisher\|\|hybrid/);
 assert.match(studio,/role==='camera'&&!publishingCamera/);
 assert.match(studio,/previewOnly:true/);
 assert.match(studio,/if\(role==='camera'&&!publishingCamera\)closeCamera\(\);const keepLocal=role==='camera'&&publishingCamera,keepMatch=hybridRoom\|\|keepLocal\?currentMatch\(\):null;.*publishingCamera=false/);
 assert.match(studio,/now-lastCleanDraw>=95/);
});

test('program audio keeps a stable source while muting and resumes its actual gain',async()=>{
 const {openCastAudio}=await import('../public/cast-live-encoder.js');
 const old=globalThis.MediaStream;let created=0,disconnected=0,values=[],closed=false;
 globalThis.MediaStream=class {constructor(tracks){this.tracks=tracks}};
 const n=()=>({connect(){},disconnect(){},start(){},stop(){},offset:{value:0}});
 class AudioContext{
  state='running';currentTime=0;
  resume(){return Promise.resolve()}
  createMediaStreamDestination(){return {...n(),stream:{getTracks:()=>[{stop(){}}]}}}
  createConstantSource(){return n()}
  createGain(){return {...n(),gain:{value:1,setTargetAtTime(v){values.push(v)}}}}
  createAnalyser(){return {...n(),fftSize:1024,getFloatTimeDomainData(a){a.fill(.1)}}}
  createMediaStreamSource(stream){created++;assert.ok(stream.tracks[0]);return {...n(),disconnect(){disconnected++}}}
  async close(){closed=true}
 }
 try{
  const audio=openCastAudio({defaultView:{AudioContext}});await audio.ready();
  const mic={kind:'audio',readyState:'live',enabled:true,muted:false};
  audio.select(mic);audio.setGain(.8);assert.equal(values.at(-1),.8);
  mic.enabled=false;audio.select(mic);audio.setGain(.8);assert.equal(values.at(-1),0);assert.equal(created,1);
  mic.enabled=true;audio.select(mic);audio.setGain(.8);assert.equal(values.at(-1),.8);assert.equal(created,1);
  mic.muted=true;audio.select(mic);audio.setGain(1);assert.equal(values.at(-1),0);
  mic.muted=false;audio.select(mic);audio.setGain(1);assert.equal(values.at(-1),1);
  assert.ok(audio.level()>.09);audio.select(null);audio.setGain(1);assert.equal(values.at(-1),0);assert.equal(disconnected,1);
  await audio.close();assert.ok(closed)
 }finally{globalThis.MediaStream=old}
});

test('raw program sound never creates filters; a failed optional voice graph leaves source on direct master bus',async()=>{
 const {openCastAudio}=await import('../public/cast-live-encoder.js');const old=globalThis.MediaStream;
 globalThis.MediaStream=class{constructor(tracks){this.tracks=tracks}};
 let filterCalls=0,connections=[],gainCount=0,master;
 const node=()=>({connect(){},disconnect(){},start(){},stop(){},offset:{value:0}});
 class AudioContext{
  state='running';currentTime=0;
  resume(){return Promise.resolve()}
  createMediaStreamDestination(){return {...node(),stream:{getTracks:()=>[{stop(){}}]}}}
  createConstantSource(){return node()}
  createGain(){const n={...node(),gain:{value:1,setTargetAtTime(){}}};if(++gainCount===1)master=n;return n}
  createAnalyser(){return {...node(),fftSize:1024,getFloatTimeDomainData(a){a.fill(.1)}}}
  createBiquadFilter(){filterCalls++;throw Error('Hardware graph not supported')}
  createDynamicsCompressor(){return node()}
  createMediaStreamSource(){return {...node(),connect(target){connections.push(target)}}}
  async close(){}
 }
 try{
  const audio=openCastAudio({defaultView:{AudioContext}});await audio.ready();
  audio.select({kind:'audio',readyState:'live',enabled:true,muted:false});
  audio.setVoice({tone:'natural',isolation:'off'});assert.equal(filterCalls,0);assert.deepEqual(connections,[master]);
  audio.setVoice({tone:'spiker',isolation:'strong'});assert.equal(filterCalls,1);assert.equal(audio.voiceBypassed,true);assert.deepEqual(connections,[master]);
  audio.setVoice({tone:'spiker',isolation:'strong'});assert.equal(filterCalls,1);
  audio.setVoice({tone:'natural',isolation:'off'});assert.equal(audio.voiceBypassed,false);assert.equal(audio.level()>.09,true);
  await audio.close()
 }finally{globalThis.MediaStream=old}
});

test('audio encoding prefers 128 kbps CBR and falls back only when the device cannot encode it',async()=>{
 const {chooseCastAudioEncoding,createCastAudioBitrateMeter}=await import('../public/cast-live-encoder.js');
 const prior=globalThis.AudioEncoder;
 class Quality{constructor(options){this.options=options}}
 const attempts=[];const media={Quality,canEncodeAudio:async(codec,options)=>{assert.equal(codec,'opus');assert.equal(options.numberOfChannels,2);assert.equal(options.sampleRate,48000);attempts.push(options.quality.options);return true}};
 try{
  globalThis.AudioEncoder={isConfigSupported:async config=>({supported:true,config})};
  assert.deepEqual(await chooseCastAudioEncoding(media),{bitrate:128000,mode:'constant'});
  assert.deepEqual(attempts,[{bitrate:128000,bitrateMode:'constant'}]);
  assert.deepEqual(await chooseCastAudioEncoding(media),{bitrate:128000,mode:'constant'});
  assert.equal(attempts.length,1);
  globalThis.AudioEncoder={isConfigSupported:async()=>({supported:false})};
  assert.deepEqual(await chooseCastAudioEncoding({...media}),{bitrate:160000,mode:'variable'});
  assert.deepEqual(await chooseCastAudioEncoding({Quality,canEncodeAudio:async(_c,o)=>o.quality.options.bitrate===96000}),{bitrate:96000,mode:'variable'});
  const meter=createCastAudioBitrateMeter();for(let i=0;i<101;i++)meter.packet({byteLength:320,duration:.02});assert.equal(meter.kbps,128);
 }finally{if(prior===undefined)delete globalThis.AudioEncoder;else globalThis.AudioEncoder=prior}
});

test('Full HD video offers supported 6.8 Mbps capacity with safe variable encoding and old bitrate fallback',async()=>{
 const {chooseCastVideoEncoding}=await import('../public/cast-live-encoder.js');const prior=globalThis.VideoEncoder;
 class Quality{constructor(options){this.options=options}}
 const media={Quality,canEncodeVideo:async()=>true};
 try{
  globalThis.VideoEncoder={isConfigSupported:async config=>({supported:true,config})};
  assert.deepEqual(await chooseCastVideoEncoding(media,dashProfile('1080p30')),{bitrate:6800000,mode:'variable'});
  assert.deepEqual(await chooseCastVideoEncoding(media,dashProfile('1080p60')),{bitrate:6800000,mode:'variable'});
  globalThis.VideoEncoder={isConfigSupported:async config=>({supported:config.bitrate<=2800000,config:{...config,bitrateMode:undefined}})};
  assert.deepEqual(await chooseCastVideoEncoding({...media},dashProfile('1080p30')),{bitrate:2800000,mode:'variable'});
 }finally{if(prior===undefined)delete globalThis.VideoEncoder;else globalThis.VideoEncoder=prior}
});

test('live quality changes are in-session and paired monitor uses an independent low-resolution canvas',()=>{
 const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(get('public/cast-live-control.js'),/encoder.setVideoCeiling\(ceiling\)/);
 assert.match(get('public/cast-live-control.js'),/liveQuality.disabled=!encoder\?\.canAdjust/);
 assert.match(get('public/cast-live-control.js'),/encoder\?\.relievePressure/);
 assert.match(get('public/broadcast-studio.js'),/programPreviewCanvas.captureStream\(12\)/);
 assert.match(get('public/broadcast-studio.js'),/programPreviewCanvas.width=640;programPreviewCanvas.height=360/);
 assert.match(get('public/cast-peer.js'),/qualityAuto.*qualitySmooth.*qualityBalanced.*qualityHigh/);
 assert.match(get('public/broadcast-studio.js'),/peerPreview.commandWithAck\(1,command\)/);
});

test('TV-only 720p30 attempts constant 2.5 Mbps without changing the match profile, with safe fallback',async()=>{
 const {chooseCastVideoEncoding,CAST_TV_PROFILE}=await import('../public/cast-live-encoder.js');const {safeCastVideoCeiling,initialCastVideoBitrate}=await import('../public/cast-adaptive.js');const prior=globalThis.VideoEncoder;
 class Quality{constructor(options){this.options=options}}
 const media={Quality,canEncodeVideo:async()=>true};
 try{
  globalThis.VideoEncoder={isConfigSupported:async config=>({supported:true,config})};
  assert.deepEqual(await chooseCastVideoEncoding(media,CAST_TV_PROFILE),{bitrate:2500000,mode:'constant'});
  assert.equal(safeCastVideoCeiling(CAST_TV_PROFILE),2500000);assert.equal(initialCastVideoBitrate(10,2500000),2500000);assert.ok(initialCastVideoBitrate(2,2500000)<1200000);
  assert.deepEqual(await chooseCastVideoEncoding(media,dashProfile('720p30')),{bitrate:1200000,mode:'variable'});
  globalThis.VideoEncoder={isConfigSupported:async config=>({supported:config.bitrate<=1200000&&config.bitrateMode!=='constant',config})};
  assert.deepEqual(await chooseCastVideoEncoding({...media},CAST_TV_PROFILE),{bitrate:1200000,mode:'variable'});
 }finally{if(prior===undefined)delete globalThis.VideoEncoder;else globalThis.VideoEncoder=prior}
 const src=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(src,/programNeedsAwake\(\).*bulletinStartedAt.*livePhase/);
 assert.match(src,/bulletinStartedAt=Date.now\(\);void keepAwake\(\)/);
 assert.match(src,/livePhase=p;if\(p!=='idle'&&p!=='stopping'\)void keepAwake/);
});
