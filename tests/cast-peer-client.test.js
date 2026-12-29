import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCastPeer,createCastMultiPeer,castCameraBitrate} from '../public/cast-peer.js';
class FakeTrack extends EventTarget {
 constructor(kind='video'){super();this.kind=kind;this.readyState='live';this.stopCalled=false}
 stop(){this.stopCalled=true;this.readyState='ended';this.dispatchEvent(new Event('ended'))}
}
class FakeStream {
 constructor(tracks=[]){this.tracks=tracks}
 getVideoTracks(){return this.tracks.filter(t=>t.kind==='video')}
 getAudioTracks(){return this.tracks.filter(t=>t.kind==='audio')}
}
class FakePeer extends EventTarget {
 static connections=[];
 constructor(config){super();this.config=config;this.connectionState='new';this.iceConnectionState='new';this.iceGatheringState='complete';this.tracks=[];this.transceivers=[];FakePeer.connections.push(this)}
 addTransceiver(track,opts){this.tracks.push(track);this.transceivers.push({direction:opts.direction,sender:{track:typeof track==='string'?null:track,replaceTrack:async function(next){this.track=next}}});return this.transceivers.at(-1)}
 createOffer(){return {type:'offer',sdp:'v=0\r\na=candidate:mock\r\na=sendonly\r\n'}}
 createAnswer(){return {type:'answer',sdp:'v=0\r\na=candidate:mock\r\na=recvonly\r\n'}}
 getTransceivers(){return this.transceivers}
 async setLocalDescription(d){this.localDescription=d;if(d.type==='answer')this.connected()}
 async setRemoteDescription(d){
  this.remoteDescription=d;
  if(d.type==='offer'){this.transceivers.push({direction:'recvonly'});this.ontrack?.({track:new FakeTrack()})}
  else this.connected();
 }
 connected(){this.connectionState='connected';this.iceConnectionState='connected';this.onconnectionstatechange?.()}
 close(){this.connectionState='closed'}
}
const room='1'.repeat(32);
const eventually=async(fn)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Condition was not reached')};
test('explicit camera start sends only video and director receives; peer stop leaves source tracks intact',async()=>{
 const calls=[],states=[[],[]],streams=[];let offer=null,answer=null,active='',seen=0;
 function api(role){return async(action,body)=>{
  calls.push({role,action,body});
  assert.equal(body.room,room);
  if(action==='castPeerOffer'){assert.equal(role,'camera');active=body.peer;offer=body.sdp;return {peer:active}}
  if(action==='castPeerDirector'){assert.equal(role,'director');seen=Date.now();return {peer:active,offer:body.knownPeer===active?'':offer||''}}
  if(action==='castPeerAnswer'){assert.equal(role,'director');answer=body.sdp;return {peer:active}}
  if(action==='castPeerCamera'){assert.equal(role,'camera');return {peer:active,answer:body.hasAnswer?'':answer||'',directorSeen:seen}}
  if(action==='castPeerLeave'||action==='castPeerClose'){active='';offer=null;answer=null;return {ok:true}}
  throw Error('Unexpected signal')
 }}
 const mk=(role,i)=>createCastPeer({api:api(role),PeerConnection:FakePeer,MediaStreamClass:FakeStream,pollMs:10,iceServers:[],onStatus:(m,k)=>states[i].push(k),onStream:s=>streams.push(s)});
 const dir=mk('director',0),cam=mk('camera',1);
 const v=new FakeTrack('video'),audio=new FakeTrack('audio'),stream=new FakeStream([v,audio]);
 try{
  assert.equal(calls.length,0);
  assert.equal(await dir.startDirector(room),true);
  assert.equal(await cam.startCamera(room,stream),true);
  await eventually(()=>states[0].includes('connected')&&states[1].includes('connected'));
  assert.equal(FakePeer.connections.find(p=>p.tracks.length).tracks.length,1);
  assert.equal(FakePeer.connections.find(p=>p.tracks.length).tracks[0],v);
  assert.equal(streams.find(Boolean).getVideoTracks().length,1);
  assert.equal(streams.find(Boolean).getAudioTracks().length,0);
  await cam.stop();
  assert.equal(v.stopCalled,false);assert.equal(audio.stopCalled,false);
  assert.equal(calls.at(-1).action,'castPeerLeave');
  await dir.stop();
  assert.equal(streams.at(-1),null);
 }finally{await cam.stop();await dir.stop()}
});
test('rejects missing camera and invalid room before signal; API errors fail visibly',async()=>{
 const states=[],calls=[];
 const client=createCastPeer({api:async(action,body)=>{calls.push(action);const e=Error('Yetkisiz bağlantı');e.status=403;throw e},PeerConnection:FakePeer,MediaStreamClass:FakeStream,iceServers:[],pollMs:10,onStatus:(m,k)=>states.push([m,k])});
 assert.equal(await client.startCamera(room,new FakeStream()),false);assert.equal(calls.length,0);
 assert.equal(await client.startDirector('invalid'),false);assert.equal(calls.length,0);
 assert.equal(await client.startCamera(room,new FakeStream([new FakeTrack()])),false);
 assert.equal(states.at(-1)[1],'failed');assert.equal(client.active,false);assert.ok(calls.includes('castPeerOffer'));
 await client.stop();
});

test('multi director receives separate camera slots and stops them independently',async()=>{
 const records=new Map(),incoming=new Map(),connected=new Set(),calls=[];
 const api=async(action,body)=>{
  const slot=body.slot;assert.ok(slot>=1&&slot<=4);calls.push([slot,action]);const record=records.get(slot);
  if(action==='castPeerOffer'){records.set(slot,{peer:body.peer,offer:body.sdp,answer:''});return {peer:body.peer}}
  if(action==='castPeerDirector'){return {peer:record?.peer||'',offer:record&&body.knownPeer!==record.peer?record.offer:''}}
  if(action==='castPeerAnswer'){assert.equal(record.peer,body.peer);record.answer=body.sdp;return {ok:true}}
  if(action==='castPeerCamera'){return {peer:record.peer,answer:body.hasAnswer?'':record.answer,directorSeen:Date.now()}}
  if(action==='castPeerClose'||action==='castPeerLeave'){if(record?.peer===body.peer)records.delete(slot);return {ok:true}}
  throw Error('Unexpected signal');
 };
 const options={api,PeerConnection:FakePeer,MediaStreamClass:FakeStream,pollMs:10,idlePollMs:10,iceServers:[]};
 const director=createCastMultiPeer({...options,onStream:(stream,slot)=>incoming.set(slot,stream),onStatus:(m,k,slot)=>{if(k==='connected')connected.add(slot)}});
 const cam1=createCastMultiPeer(options),cam3=createCastMultiPeer(options),v1=new FakeTrack(),v3=new FakeTrack();
 try{
  assert.equal(await director.startDirector(room),true);
  assert.equal(await cam1.startCamera(room,new FakeStream([v1]),1),true);
  assert.equal(await cam3.startCamera(room,new FakeStream([v3]),3),true);
  await eventually(()=>connected.has(1)&&connected.has(3)&&incoming.get(1)&&incoming.get(3));
  assert.notEqual(incoming.get(1),incoming.get(3));
  assert.equal(records.size,2);
  await cam1.stop();assert.equal(records.has(1),false);assert.equal(records.has(3),true);assert.equal(v1.stopCalled,false);assert.equal(v3.stopCalled,false);
  await director.stop();assert.equal(incoming.get(1),null);assert.equal(incoming.get(3),null);
 }finally{await cam1.stop();await cam3.stop();await director.stop()}
});


// Paired fake RTC data channel tests the actual client command/ack path without a network.
class FakeDataChannel {
 constructor(label){this.label=label;this.readyState='connecting';this.peer=null}
 send(text){if(this.readyState!=='open'||this.peer?.readyState!=='open')throw Error('closed');const receiver=this.peer;queueMicrotask(()=>receiver.onmessage?.({data:text}))}
 close(){this.readyState='closed'}
 open(){this.readyState='open';this.onopen?.()}
}
class ControlPeer extends FakePeer {
 static sender=null;
 createDataChannel(label){this.control=new FakeDataChannel(label);ControlPeer.sender=this;return this.control}
 async setRemoteDescription(d){
  await super.setRemoteDescription(d);
  if(d.type==='offer'&&ControlPeer.sender?.control){
   const sender=ControlPeer.sender,local=sender.control,remote=new FakeDataChannel(local.label);local.peer=remote;remote.peer=local;
   this.ondatachannel?.({channel:remote});remote.open();local.open();
   if(sender.tracks.some(t=>t==='audio'||t.kind==='audio'))this.ontrack?.({track:new FakeTrack('audio')});
  }
 }
}
test('remote bounded commands acknowledge actual camera state; consent revocation refuses next command; audio opt-in only',async()=>{
 let active='',offer='',answer='',seen=0;
 const api=async(action,body)=>{
  if(action==='castPeerOffer'){active=body.peer;offer=body.sdp;return {peer:active}}
  if(action==='castPeerDirector'){seen=Date.now();return {peer:active,offer:body.knownPeer===active?'':offer}}
  if(action==='castPeerAnswer'){answer=body.sdp;return {ok:true}}
  if(action==='castPeerCamera')return {peer:active,answer:body.hasAnswer?'':answer,directorSeen:seen};
  if(action==='castPeerLeave'||action==='castPeerClose'){active='';return {ok:true}}
  throw Error('Unknown action')
 };
 let state={remote:true,audio:true,video:true,mic:false,facing:'environment',zoom:1,min:.5,max:10};const observed=[],commands=[],streams=[];
 const opts={api,PeerConnection:ControlPeer,MediaStreamClass:FakeStream,iceServers:[],pollMs:10};
 const director=createCastPeer({...opts,onDeviceState:(s,a)=>observed.push({s,a}),onStream:s=>streams.push(s)});
 const camera=createCastPeer({...opts,getDeviceState:()=>state,onCommand:async c=>{commands.push(c);if(c.type==='zoom'){state={...state,zoom:c.value};return true}if(c.type==='mic'){state={...state,mic:c.value};return true}return false}});
 const source=new FakeStream([new FakeTrack('video'),new FakeTrack('audio')]);
 try{
  await director.startDirector(room);await camera.startCamera(room,source,{remote:true,audio:true});
  await eventually(()=>observed.some(v=>v.s?.remote)&&streams.some(s=>s?.getAudioTracks().length===1));
  assert.equal(ControlPeer.sender.tracks.length,2);
  assert.equal(director.command({type:'zoom',value:21}),false);
  assert.equal(director.command({type:'unknown',value:true}),false);
  assert.equal(director.command({type:'zoom',value:3}),true);
  await eventually(()=>observed.some(v=>v.a?.ok&&v.s?.zoom===3));
  assert.deepEqual(commands,[{type:'zoom',value:3}]);
  assert.equal(director.command({type:'mic',value:true}),true);
  await eventually(()=>observed.some(v=>v.a?.ok&&v.s?.mic===true));
  state={...state,remote:false};camera.pushState();
  await eventually(()=>observed.at(-1)?.s?.remote===false);
  assert.equal(director.command({type:'zoom',value:4}),true);
  await eventually(()=>observed.some(v=>v.a?.ok===false&&v.s?.remote===false));
  assert.equal(state.zoom,3);assert.equal(commands.length,2);
  await camera.stop();assert.equal(source.getAudioTracks()[0].stopCalled,false);
 }finally{await camera.stop();await director.stop()}
});

test('configured TURN credentials passed to peer only after pairing and explicit camera start, default fallback remains',async()=>{const credentials=[{urls:['turns:turn.cloudflare.com:443?transport=tcp'],username:'ephemeral',credential:'ephemeral-secret'}];let issued=0;const api=async(action,b)=>action==='castPeerOffer'?{peer:b.peer}:action==='castPeerCamera'?{peer:b.peer,answer:'',directorSeen:0}:{ok:true};const pc=createCastPeer({api,PeerConnection:FakePeer,MediaStreamClass:FakeStream,slot:2,pollMs:100,getIceServers:async v=>{issued++;assert.deepEqual(v,{room,slot:2,role:'camera'});return {enabled:true,iceServers:credentials}}});assert.equal(issued,0);await pc.startCamera(room,new FakeStream([new FakeTrack()]));assert.equal(issued,1);assert.deepEqual(FakePeer.connections.at(-1).config.iceServers,credentials);await pc.stop();const fallback=createCastPeer({api,PeerConnection:FakePeer,MediaStreamClass:FakeStream,pollMs:100,iceServers:[{urls:'stun:stun.l.google.com:19302'}],getIceServers:async()=>{throw Error('not configured')}});await fallback.startCamera(room,new FakeStream([new FakeTrack()]));assert.deepEqual(FakePeer.connections.at(-1).config.iceServers,[{urls:'stun:stun.l.google.com:19302'}]);await fallback.stop()});

 test('video transfer bitrate follows actual negotiated hardware resolution and FPS',()=>{const t=(width,height,frameRate)=>({getSettings:()=>({width,height,frameRate})});assert.equal(castCameraBitrate(t(1920,1080,60)),5000000);assert.equal(castCameraBitrate(t(1920,1080,30)),3000000);assert.equal(castCameraBitrate(t(1280,720,30)),1500000);assert.equal(castCameraBitrate(t(640,480,30)),800000);});

test('older browser can negotiate standard video when sendEncodings is rejected',async()=>{
 class LegacyPeer extends FakePeer {
  addTransceiver(track,opts){if(opts.sendEncodings)throw new TypeError('Unsupported encoding options');return super.addTransceiver(track,opts)}
 }
 let offered=false;const track=new FakeTrack(),client=createCastPeer({PeerConnection:LegacyPeer,MediaStreamClass:FakeStream,api:async(action,body)=>{if(action==='castPeerOffer'){offered=true;return {peer:body.peer}}if(action==='castPeerCamera')return {peer:body.peer,answer:SDPAnswer};return {ok:true}},iceServers:[],pollMs:10});
 const SDPAnswer='v=0\r\na=candidate:mock\r\na=recvonly\r\n';
 try{assert.equal(await client.startCamera(room,new FakeStream([track])),true);assert.equal(offered,true);assert.equal(track.stopCalled,false)}finally{await client.stop()}
});

test('hybrid monitor uses only slot one and replays via consenting phone; bidirectional room notices carry no state',async()=>{
 let active='',offer='',answer='',seen=0;const calls=[],received=[],acks=[],notices=[];
 const api=async(action,body)=>{calls.push([action,body.slot]);if(action==='castPeerOffer'){active=body.peer;offer=body.sdp;return {peer:active}}if(action==='castPeerDirector'){seen=Date.now();return {peer:active,offer:body.knownPeer===active?'':offer}}if(action==='castPeerAnswer'){answer=body.sdp;return {ok:true}}if(action==='castPeerCamera')return {peer:active,answer:body.hasAnswer?'':answer,directorSeen:seen};if(['castPeerLeave','castPeerClose'].includes(action)){active='';return {ok:true}}throw Error('Unknown action')};
 const opts={api,PeerConnection:ControlPeer,MediaStreamClass:FakeStream,iceServers:[],pollMs:10,idlePollMs:10};
 let st={program:true,programLive:true,remote:true,audio:true,video:true,mic:true,replayReady:true,goalReady:true,replaying:false};
 const pc=createCastMultiPeer({...opts,onDeviceState:(s,a)=>acks.push({s,a}),onRoomChanged:slot=>notices.push('pc'+slot)});
 const phone=createCastMultiPeer({...opts,getDeviceState:()=>st,onRoomChanged:slot=>notices.push('phone'+slot),onCommand:async c=>{received.push(c);st={...st,replaying:c.value!=='live'};return true}});
 const source=new FakeStream([new FakeTrack('video'),new FakeTrack('audio')]);
 try{
  await pc.startDirector(room,1);await phone.startCamera(room,source,1,{remote:true,audio:true,reserveAudio:true,previewOnly:true});
  await eventually(()=>acks.some(a=>a.s?.programLive&&a.s?.goalReady));
  assert.equal(ControlPeer.sender.tracks.length,2);assert.ok(calls.every(([,slot])=>slot===1));
  const microphone=source.getAudioTracks()[0],newMic=new FakeTrack('audio');const sender=ControlPeer.sender;assert.equal(sender.transceivers[1].sender.track,microphone);assert.equal(await phone.replaceAudio(1,newMic),true);assert.equal(sender.transceivers[1].sender.track,newMic);assert.equal(await phone.replaceAudio(1,null),true);assert.equal(microphone.stopCalled,false);assert.equal(newMic.stopCalled,false);assert.equal(ControlPeer.sender,sender);
  assert.equal(pc.command(1,{type:'program',value:'goalReplay'}),true);
  await eventually(()=>acks.some(a=>a.a?.ok&&a.s?.replaying));
  assert.deepEqual(received,[{type:'program',value:'goalReplay'}]);
  assert.equal(await pc.commandWithAck(1,{type:'program',value:'qualitySmooth'}),true);
  assert.deepEqual(received.at(-1),{type:'program',value:'qualitySmooth'});
  assert.equal(pc.command(1,{type:'program',value:'unknown'}),false);
  pc.notifyRoom(1);phone.notifyRoom(1);
  await eventually(()=>notices.includes('pc1')&&notices.includes('phone1'));
  st={...st,remote:false};phone.pushState(1);await eventually(()=>acks.at(-1)?.s?.remote===false);
  pc.command(1,{type:'program',value:'live'});await eventually(()=>acks.some(a=>a.a?.ok===false));assert.equal(received.length,2);
 }finally{await phone.stop();await pc.stop()}
});

test('remote zoom serializes by acknowledgement; no obsolete intents are sent to camera',async()=>{
 const {createLatestZoom}=await import('../public/cast-zoom.js');
 let active='',offer='',answer='';const commands=[],releases=[];
 const api=async(action,body)=>{if(action==='castPeerOffer'){active=body.peer;offer=body.sdp;return {peer:active}}if(action==='castPeerDirector')return {peer:active,offer:body.knownPeer===active?'':offer};if(action==='castPeerAnswer'){answer=body.sdp;return {ok:true}}if(action==='castPeerCamera')return {peer:active,answer:body.hasAnswer?'':answer,directorSeen:Date.now()};if(['castPeerLeave','castPeerClose'].includes(action)){active='';return {ok:true}}throw Error('Unknown action')};
 const opts={api,PeerConnection:ControlPeer,MediaStreamClass:FakeStream,iceServers:[],pollMs:10};let st={remote:true,video:true,zoom:1,min:1,max:5,zoomStep:.1};let latest;
 const pc=createCastPeer({...opts,onDeviceState:s=>latest=s});
 const phone=createCastPeer({...opts,getDeviceState:()=>st,onCommand:c=>{commands.push(c.value);return new Promise(r=>releases.push(()=>{st={...st,zoom:c.value};r(true)}))}});
 const queue=createLatestZoom(value=>pc.commandWithAck({type:'zoom',value}),{interval:0});
 try{await pc.startDirector(room);await phone.startCamera(room,new FakeStream([new FakeTrack('video')]),{remote:true});await eventually(()=>latest?.remote);assert.equal(latest.zoomStep,.1);
 const a=queue.request(2);await eventually(()=>commands.length===1);const b=queue.request(3),c=queue.request(4.9);assert.equal(await b,false);assert.deepEqual(commands,[2]);
 releases.shift()();assert.equal(await a,true);await eventually(()=>commands.length===2);assert.deepEqual(commands,[2,4.9]);releases.shift()();assert.equal(await c,true);assert.equal(latest.zoom,4.9);
 const d=queue.request(1.5);await eventually(()=>commands.length===3);await pc.stop();assert.equal(await d,false);
 }finally{queue.cancel();await phone.stop();await pc.stop()}
});

test('hybrid video-only fallback reserves audio sender and later recovery leaves video and room untouched',async()=>{
 const calls=[],api=async(action,body)=>{calls.push(action);if(action==='castPeerOffer')return {peer:body.peer};if(action==='castPeerCamera')return {peer:body.peer,answer:'',directorSeen:0};return {ok:true}};
 const p=createCastPeer({api,PeerConnection:FakePeer,MediaStreamClass:FakeStream,iceServers:[],pollMs:100});
 const source=new FakeTrack(),mic=new FakeTrack('audio');
 try{
  assert.equal(await p.startCamera(room,new FakeStream([source]),{audio:true,reserveAudio:true,previewOnly:true}),true);
  const rtc=FakePeer.connections.at(-1);assert.deepEqual(rtc.tracks,[source,'audio']);assert.equal(rtc.transceivers[1].sender.track,null);
  assert.equal(await p.replaceAudio(mic),true);assert.equal(rtc.transceivers[1].sender.track,mic);
  assert.equal(await p.replaceAudio(null),true);assert.equal(rtc.transceivers[1].sender.track,null);
  assert.equal(calls.filter(x=>x==='castPeerOffer').length,1);assert.equal(source.stopCalled,false);assert.equal(mic.stopCalled,false);
 }finally{await p.stop();assert.equal(source.stopCalled,false);assert.equal(mic.stopCalled,false)}
});
