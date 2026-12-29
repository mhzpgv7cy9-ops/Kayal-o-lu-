import test from 'node:test';import assert from 'node:assert/strict';
import {CAST_BULLETIN_URL,bulletinAllowed,createCastBulletin} from '../public/cast-bulletin.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
import {sanitizeCastState} from '../lib/cast-room.js';
import {mergeCastChanges} from '../public/cast-hybrid.js';
const now=Date.parse('2026-12-29T18:00:00Z');
function fake(){const calls=[],ctx={save(){},restore(){},scale(){},translate(){},fillRect(...x){calls.push(['rect',this.fillStyle,...x])},fillText(...x){calls.push(['text',...x])},drawImage(...x){calls.push(['image',...x])},beginPath(){},rect(){},clip(){},measureText(s){return {width:s.length*12}}};return {calls,canvas:{width:1280,height:720,getContext:()=>ctx}}}
test('news only appears in paused TV panel; hide, kickoff, replay or advert means off',()=>{const seed={startedAt:now,panel:true};assert.equal(bulletinAllowed(seed),true);for(const diff of [{running:true},{panel:false},{replaying:true},{advertising:true},{startedAt:0}])assert.equal(bulletinAllowed({...seed,...diff}),false);assert.equal(CAST_BULLETIN_URL,'/media/cast-news-bulletin.mp4')});
test('news fills bounded left area independent of sponsor toggles and preserves sidebar and clock',()=>{const media={videoWidth:1280,videoHeight:720,readyState:2},sponsor={width:200,height:200};for(const [phase,running,visible] of [['ready',false,true],['half',false,true],['end',false,true],['first',true,false]]){const f=fake();drawBroadcastFrame(f.canvas,{clockRunning:running,clockPhase:phase,bulletin:{media},sponsor,showSponsor:false,magazineSponsors:false,newsNow:now,test:false});const frame=f.calls.find(c=>c[0]==='image'&&c[1]===media);assert.equal(!!frame,visible);if(frame){assert.ok(frame[2]>=56&&frame[2]+frame[4]<=844);assert.ok(frame[3]>=162&&frame[3]+frame[5]<=550);assert.ok(f.calls.some(c=>c[1]==='LİG BİLGİLERİ'));assert.ok(f.calls.some(c=>c[1]==='TSİ'))}}});
test('room shares only bulletin kind and time, never arbitrary URLs, and merges independent controls',()=>{const base=sanitizeCastState({},now);assert.equal(base.bulletinStartedAt,0);const local={...base,bulletinKind:'bundled',bulletinStartedAt:now},remote={...base,magazineSponsors:false};const merged=sanitizeCastState(mergeCastChanges(base,local,remote,now),now);assert.equal(merged.bulletinStartedAt,now);assert.equal(merged.magazineSponsors,false);assert.equal(sanitizeCastState({...local,running:true},now).bulletinStartedAt,0);assert.equal(sanitizeCastState({...local,bulletinURL:'https://bad.invalid/x.mp4'},now).bulletinURL,undefined);assert.throws(()=>sanitizeCastState({...base,bulletinKind:'https://bad.invalid/video.mp4'},now))});
test('bulletin audio is isolated: explicit gesture, active track only while playing, monitor off until selected, stop restores fallback',async()=>{
 const track={readyState:'live',stop(){this.readyState='ended'}},gain={gain:{value:1},connect(){}},source={connect(){},disconnect(){}};
 class Video extends EventTarget{constructor(){super();this.paused=true;this.readyState=2;this.videoWidth=640}setAttribute(){}removeAttribute(){}load(){}pause(){this.paused=true}async play(){this.paused=false}}
 class AC{constructor(){this.state='suspended';this.destination={}}createMediaStreamDestination(){return {stream:{getAudioTracks:()=>[track]}}}createMediaElementSource(){return source}createGain(){return gain}async resume(){this.state='running'}async close(){this.state='closed'}}
 let ended=0;const p=createCastBulletin({createElement:()=>new Video(),defaultView:{AudioContext:AC}},{onEnd:()=>ended++});
 assert.equal(p.track(),null);await p.begin(CAST_BULLETIN_URL,'not-armed');assert.equal(ended,1);p.reset();
 await p.begin(CAST_BULLETIN_URL,'started',{fromGesture:true});assert.equal(p.armed,true);assert.equal(p.track(),track);assert.equal(gain.gain.value,0);
 p.monitor(true);await Promise.resolve();assert.equal(p.nativeAudio.paused,false);assert.equal(p.nativeAudio.muted,false);assert.equal(gain.gain.value,0);p.monitor(false);assert.equal(p.nativeAudio.paused,true);assert.equal(p.nativeAudio.muted,true);assert.equal(gain.gain.value,0);
 p.reset();assert.equal(p.track(),null);assert.equal(track.readyState,'live');p.dispose();assert.equal(track.readyState,'ended');
});

test('uploaded video native monitor starts on user tap, syncs position, stops on wait/start of broadcast without touching program track',async()=>{
 const track={readyState:'live',stop(){this.readyState='ended'}},gain={gain:{value:1},connect(){}};
 class Media extends EventTarget{constructor(kind){super();this.kind=kind;this.paused=true;this.readyState=2;this.videoWidth=640;this.currentTime=0;this.playCount=0}setAttribute(){}removeAttribute(){this.src=''}load(){}pause(){this.paused=true}async play(){this.playCount++;this.paused=false}}
 class AC{constructor(){this.state='suspended';this.destination={}}createMediaStreamDestination(){return {stream:{getAudioTracks:()=>[track]}}}createMediaElementSource(){return {connect(){},disconnect(){}}}createGain(){return gain}async resume(){this.state='running'}async close(){this.state='closed'}}
 const p=createCastBulletin({createElement:k=>new Media(k),defaultView:{AudioContext:AC}});
 await p.begin('blob:local-news','clip',{fromGesture:true,listen:true});await Promise.resolve();
 assert.equal(p.nativeAudio.kind,'audio');assert.equal(p.nativeAudio.src,'blob:local-news');assert.equal(p.nativeAudio.muted,false);assert.equal(p.nativeAudio.playCount,1);assert.equal(p.track(),track);
 p.video.currentTime=14.5;p.nativeAudio.currentTime=13.8;p.video.dispatchEvent(new Event('timeupdate'));assert.equal(p.nativeAudio.currentTime,14.5);
 p.video.readyState=1;p.video.dispatchEvent(new Event('waiting'));assert.equal(p.nativeAudio.paused,true);
 p.monitor(true);assert.equal(p.nativeAudio.paused,true);
 p.video.readyState=2;p.video.dispatchEvent(new Event('playing'));await Promise.resolve();assert.equal(p.nativeAudio.paused,false);
 p.monitor(false);assert.equal(p.nativeAudio.muted,true);assert.equal(p.nativeAudio.paused,true);assert.equal(p.track(),track);
 p.reset();assert.equal(p.nativeAudio.src,'');assert.equal(track.readyState,'live');p.dispose();
});
test('native preview failure falls back to gain and explicit tap retries while encoder audio stays isolated',async()=>{
 const track={readyState:'live',stop(){}},gain={gain:{value:1},connect(){}};let fail=true;
 class Media extends EventTarget{constructor(kind){super();this.kind=kind;this.paused=true;this.readyState=2;this.videoWidth=640}setAttribute(){}removeAttribute(){}load(){}pause(){this.paused=true}async play(){if(this.kind==='audio'&&fail)throw Error('Autoplay denied');this.paused=false}}
 class AC{constructor(){this.state='running';this.destination={}}createMediaStreamDestination(){return {stream:{getAudioTracks:()=>[track]}}}createMediaElementSource(){return {connect(){},disconnect(){}}}createGain(){return gain}async resume(){}async close(){}}
 const p=createCastBulletin({createElement:k=>new Media(k),defaultView:{AudioContext:AC}});
 await p.begin(CAST_BULLETIN_URL,'clip',{fromGesture:true,listen:true});await Promise.resolve();assert.equal(gain.gain.value,1);assert.equal(p.nativeAudio.muted,true);assert.equal(p.track(),track);
 fail=false;p.monitor(true,{fromGesture:true});await Promise.resolve();assert.equal(gain.gain.value,0);assert.equal(p.nativeAudio.muted,false);assert.equal(p.track(),track);
 p.monitor(false);assert.equal(p.nativeAudio.paused,true);p.dispose();
});
