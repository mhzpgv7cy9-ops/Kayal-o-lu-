import test from 'node:test';
import assert from 'node:assert/strict';
import {RollingReplayFrames,REPLAY_WINDOW_MS,REPLAY_RING_BYTES,createCastReplay} from '../public/cast-replay.js';
const frame=(at,size=100)=>({at,blob:{size},width:854,height:480});
test('rolling buffer holds preceding 30 seconds only, bounded by age, frame count and bytes',()=>{
 const ring=new RollingReplayFrames();
 for(let i=0;i<=350;i++)ring.append(frame(i*100));
 assert.equal(ring.duration(),REPLAY_WINDOW_MS);assert.equal(ring.frames[0].at,5000);assert.equal(ring.frames.at(-1).at,35000);
 assert.ok(ring.frames.length<=301);assert.ok(ring.bytes<=REPLAY_RING_BYTES);
 const snapshot=ring.snapshot(35000);ring.append(frame(35100));assert.equal(snapshot.at(-1).at,35000);
});
test('memory cap honestly shortens retained footage and oversize frames are rejected',()=>{
 const ring=new RollingReplayFrames({maxBytes:450});
 for(let i=0;i<30;i++)ring.append(frame(i*100));
 assert.equal(ring.bytes,400);assert.equal(ring.frames.length,4);assert.equal(ring.duration(),400);
 assert.equal(ring.append(frame(3000,451)),false);assert.equal(ring.bytes,400);
 assert.equal(ring.append(frame(2900)),false);
});
test('lost timing interval clears history, not a false 30s continuous replay',()=>{
 const ring=new RollingReplayFrames();
 ring.append(frame(0));ring.append(frame(100));ring.append(frame(200));ring.append(frame(1000));
 assert.equal(ring.frames.length,1);assert.equal(ring.duration(),0);
 ring.append(frame(1100));assert.equal(ring.duration(),200);
 ring.trim(32001);assert.equal(ring.frames.length,0);assert.equal(ring.bytes,0);
});
test('unattached controller cannot start a fake replay; attach and detach do not open media',async()=>{
 let calls=0;
 const doc={createElement(name){assert.equal(name,'canvas');return {width:0,height:0,getContext:()=>({drawImage(){calls++}}),toBlob(cb){cb({size:1})}}}};
 const replay=createCastReplay({doc});
 assert.equal(replay.status().mode,'idle');assert.equal(await replay.play(),false);
 replay.attach({width:0,height:0});assert.equal(replay.status().mode,'buffering');assert.equal(await replay.captureNow(),false);
 assert.equal(calls,0);replay.detach();assert.equal(replay.status().durationMs,0);assert.equal(replay.status().active,false);
 assert.throws(()=>replay.attach(replay.canvas),/yeniden kaydedilemez/);
});
