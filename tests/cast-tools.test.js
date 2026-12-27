import test from 'node:test';import assert from 'node:assert/strict';
import {castOverlayURL,youtubeVideoID,makeLocalClip,clipMime} from '../public/cast-tools.js';
import {selectCastMatch} from '../public/cast-overlay.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
test('Cast URL maps a selected match without app credentials or user data',()=>{
 const m={id:'fixture-2026-11',home:'Karabulutspor',away:'Kayalıoğluspor',date:'2027-01-10T13:00',homeScore:null,awayScore:null,secret:'not included'};
 const u=new URL(castOverlayURL('https://kayaliogluspor.vercel.app',m));
 assert.equal(u.pathname,'/cast-overlay.html');assert.equal(u.searchParams.get('match'),m.id);assert.equal(u.searchParams.get('home'),m.home);assert.equal(u.searchParams.get('date'),'2027-01-10');assert.ok(!u.href.includes('secret'));assert.equal(castOverlayURL('https://kayaliogluspor.vercel.app',{id:'../../bad'}),'');
 assert.equal(selectCastMatch([m],{},u.searchParams).id,m.id);
 assert.equal(selectCastMatch([],{},u.searchParams),null);
 assert.equal(selectCastMatch([],{official:{fixtureRows:[{...m,id:'askf-fixture-2026-11',status:'scheduled'}]}},u.searchParams).home,m.home)
});
test('public overlay never replaces manual score with stale feed',()=>{
 const m={id:'fixture-2026-11',home:'Karabulutspor',away:'Kayalıoğluspor',date:'2027-01-10T13:00',status:'live',homeScore:0,awayScore:2,manual:'yes'};
 const p=new URL(castOverlayURL('https://kayaliogluspor.vercel.app',m)).searchParams;
 const x=selectCastMatch([m],{rows:[{...m,homeScore:1,awayScore:0}]},p);assert.equal(x.awayScore,2)
});
test('YouTube accepts link formats but never arbitrary scheme/host',()=>{
 for(const x of ['fyFSvqkbQ6o','https://youtu.be/fyFSvqkbQ6o?si=test','https://www.youtube.com/live/fyFSvqkbQ6o','https://www.youtube.com/watch?v=fyFSvqkbQ6o'])assert.equal(youtubeVideoID(x),'fyFSvqkbQ6o');
 for(const x of ['https://youtube.com.evil.test/watch?v=fyFSvqkbQ6o','https://evil.test@youtube.com/watch?v=fyFSvqkbQ6o','http://youtube.com/watch?v=fyFSvqkbQ6o','javascript:alert(1)'])assert.equal(youtubeVideoID(x),'')
});
test('local clip stops only canvas capture track; does not stop active microphone',()=>{
 let record,stoppedVideo=0,stoppedAudio=0;const audio={readyState:'live',stop(){stoppedAudio++}},video={stop(){stoppedVideo++}};
 const stream={getVideoTracks:()=>[video],addTrack:t=>assert.equal(t,audio)};
 class Recorder{static isTypeSupported(t){return t==='video/mp4'}constructor(s,options){assert.equal(options.mimeType,'video/mp4');this.mimeType='video/mp4';this.state='inactive';record=this}start(){this.state='recording'}stop(){this.state='inactive';this.ondataavailable({data:new Blob(['clip'])});this.onstop()}}
 let output;const clip=makeLocalClip({captureStream:n=>(assert.equal(n,30),stream)},[audio],b=>output=b,e=>assert.fail(e),{Recorder});
 assert.equal(clipMime(Recorder),'video/mp4');assert.equal(record.state,'recording');clip.stop();assert.equal(stoppedVideo,1);assert.equal(stoppedAudio,0);assert.equal(output.type,'video/mp4');assert.equal(output.size,4);
 assert.throws(()=>makeLocalClip({},[],()=>{},()=>{},{Recorder}),/desteklenmiyor/)
});
test('broadcast graphics display real event and lower third in local camera mode',()=>{
 const outputs=[];const ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v){outputs.push(v)},drawImage(){}};
 drawBroadcastFrame({width:1920,height:1080,getContext:()=>ctx},{scene:'camera',video:{readyState:2,videoWidth:1920,videoHeight:1080},eventBanner:'SARI KART • Kayalıoğluspor',lowerThird:'Deniz Kerem Kaçar'});
 assert.ok(outputs.includes('SARI KART • Kayalıoğluspor'));assert.ok(outputs.includes('Deniz Kerem Kaçar'));assert.ok(outputs.includes('DENEME • YAYIN YOK'));
});
