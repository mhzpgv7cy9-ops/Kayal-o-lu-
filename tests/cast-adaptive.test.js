import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCastProfile,measureCastUpload,initialCastVideoBitrate,safeCastVideoCeiling,castLiveQualityCeiling,createAdaptiveBitrate} from '../public/cast-adaptive.js';
import {dashProfile,encodeBase64} from '../public/cast-live-encoder.js';
test('auto chooses 720p60 over 1080p30 for fast football motion at suitable upload; respects actual hardware',()=>{
 const fast={width:1920,height:1080,frameRate:60},slow={...fast,frameRate:30};
 assert.equal(chooseCastProfile(14,fast),'1080p60');assert.equal(chooseCastProfile(8,fast),'720p60');assert.equal(chooseCastProfile(13,slow),'1080p30');assert.equal(chooseCastProfile(6,slow),'1080p30');assert.equal(chooseCastProfile(3,fast),'720p30');
 assert.equal(chooseCastProfile(20,{width:1280,height:720,frameRate:30}),'720p30');assert.equal(chooseCastProfile(null,fast),'720p30');
 assert.equal(dashProfile('1080p30').frameRate,30);assert.equal(dashProfile('720p60').frameRate,60);
});
test('bounded same-app upload measure checks actual bytes and returns safe fallback on failure',async()=>{
 let now=0;const result=await measureCastUpload(async(action,{base64})=>{assert.equal(action,'dashProbe');assert.equal(Buffer.from(base64,'base64').length,384*1024);now=300;return {bytes:384*1024}},{encode:encodeBase64,clock:()=>now});assert.ok(result>10&&result<11);
 assert.equal(await measureCastUpload(async()=>{throw Error('offline')},{encode:encodeBase64}),null);
});
test('adaptive bitrate responds to congestion, preserves minimum, and recovers only after sustained headroom',()=>{
 let t=20000;const changes=[],c=createAdaptiveBitrate({initial:3000000,now:()=>t,onChange:x=>changes.push(x)});
 c.sample({elapsedMs:4500,bytes:500000});assert.equal(c.bitrate,3000000);c.sample({elapsedMs:4500,bytes:500000});assert.ok(c.bitrate<3000000);
 const reduced=c.bitrate;t+=12000;for(let i=0;i<7;i++){t+=2000;c.sample({elapsedMs:400,bytes:250000})}assert.equal(c.bitrate,reduced);
 t+=2000;c.sample({elapsedMs:400,bytes:250000});assert.ok(c.bitrate>reduced);
 for(let i=0;i<20;i++)c.warning();assert.equal(c.bitrate,500000);assert.ok(changes.length>2);
});

test('a slow preflight may start below the ceiling, then recover without exceeding profile',()=>{
 let t=0;const c=createAdaptiveBitrate({initial:650000,maximum:1200000,now:()=>t});
 for(let i=0;i<50;i++){t+=2000;c.sample({elapsedMs:400,bytes:200000})}
 assert.ok(c.bitrate>650000);assert.ok(c.bitrate<=1200000);
});

test('high-rate Full HD requires actual upload headroom; larger probe is explicitly bounded',async()=>{
 const source={width:1920,height:1080,frameRate:30};
 assert.equal(chooseCastProfile(5,source),'720p30');assert.equal(chooseCastProfile(13,source),'1080p30');
 assert.equal(initialCastVideoBitrate(13,6800000),6800000);assert.ok(initialCastVideoBitrate(6,6800000)<3300000);
 let t=0;const mbps=await measureCastUpload(async(action,payload)=>{assert.equal(action,'dashProbe');assert.equal(payload.quality,true);assert.equal(Buffer.from(payload.base64,'base64').length,1024*1024);t=400;return {bytes:1024*1024}},{bytes:1024*1024,encode:encodeBase64,clock:()=>t});
 assert.ok(mbps>20);assert.equal(await measureCastUpload(async()=>{throw Error('oversize')},{bytes:1024*1024+1,encode:encodeBase64}),null);
});

test('stable start can raise quality ceiling in a strong connection, then lower it immediately without format changes',()=>{
 let t=20000;const profile=dashProfile('1080p30'),events=[];
 assert.equal(safeCastVideoCeiling(profile),2800000);assert.equal(castLiveQualityCeiling('auto',profile,40),6800000);assert.equal(castLiveQualityCeiling('auto',profile,6),2800000);
 const d=createAdaptiveBitrate({initial:2800000,maximum:6800000,initialCeiling:2800000,now:()=>t,onChange:x=>events.push(x)});
 assert.equal(d.setCeiling(castLiveQualityCeiling('smooth',profile)),true);assert.equal(d.bitrate,1200000);
 assert.equal(d.setCeiling(castLiveQualityCeiling('high',profile)),true);assert.equal(d.ceiling,6800000);assert.equal(d.bitrate,1200000);
 for(let i=0;i<8;i++){t+=2000;d.sample({elapsedMs:400,bytes:250000})}assert.ok(d.bitrate>1200000);
 const high=d.bitrate;t+=5000;d.sampleEncoder({fps:8,target:30});t+=5000;d.sampleEncoder({fps:9,target:30});assert.ok(d.bitrate<high);
 t+=5000;const prev=d.bitrate;d.pressure('YouTube video starved');assert.ok(d.bitrate<prev);
 assert.ok(events.length>=4);
});
