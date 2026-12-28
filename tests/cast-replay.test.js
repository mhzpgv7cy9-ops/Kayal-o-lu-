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

import {EventReplayArchive,IMPORTANT_CAST_EVENTS} from '../public/cast-replay.js';
const realFrame=(at,size=128)=>({at,blob:new Blob([new Uint8Array(size)],{type:'image/jpeg'}),width:854,height:480});
test('important match actions preserve pre-event and post-event camera images for review',()=>{
 let at=30000;const archive=new EventReplayArchive({now:()=>at,wallNow:()=>1234});
 const prior=Array.from({length:301},(_,i)=>realFrame(i*100));
 assert.ok(IMPORTANT_CAST_EVENTS.has('goal')&&IMPORTANT_CAST_EVENTS.has('save')&&IMPORTANT_CAST_EVENTS.has('red'));
 for(const id of ['shotOff','offside','foul','save','throwIn','substitution'])assert.ok(IMPORTANT_CAST_EVENTS.has(id));
 assert.ok(archive.mark({label:'GOL',match:'Kayalıoğluspor – Rakip',minute:'22:13'},prior));
 assert.equal(archive.clips.length,0);
 for(;at<=45000;at+=100)archive.frame(realFrame(at));
 assert.equal(archive.pending.length,0);assert.equal(archive.clips.length,1);
 const clip=archive.clips[0];assert.equal(clip.label,'GOL');assert.equal(clip.frames[0].at,0);assert.equal(clip.eventMs,30000);assert.equal(clip.durationMs,45000);assert.ok(clip.frames.length<=451);assert.ok(clip.frames.at(-1).at>=44900);
 const restored=new EventReplayArchive();restored.restore([clip]);assert.equal(restored.clips[0].durationMs,45000);assert.equal(restored.remove(clip.id),true);assert.equal(restored.clips.length,0);
});
test('loss of live video truncates an incident honestly; no initial frames means no saved clip',()=>{
 let at=1000;const archive=new EventReplayArchive({now:()=>at,wallNow:()=>1234});
 assert.equal(archive.mark({label:'GOL'},[]),null);const prior=[0,200,400,600,800,1000].map(x=>realFrame(x));
 assert.ok(archive.mark({label:'GOL'},prior));at=1500;archive.frame(realFrame(at));at=2500;archive.frame(realFrame(at));
 assert.equal(archive.pending.length,0);assert.equal(archive.clips.length,1);assert.equal(archive.clips[0].durationMs,1600);assert.match(archive.message,/kaydedildi/);
});
test('incident archive bounds stored clips and validates restored frames',()=>{
 let at=1000;const archive=new EventReplayArchive({now:()=>at,wallNow:()=>at,maxCount:2,maxBytes:1500,clipBytes:800});
 for(let i=0;i<4;i++){at+=10000;archive.mark({label:'KART '+i},[at-1000,at-800,at-600,at-400,at-200,at].map(t=>realFrame(t,250)));archive.finishAll()}
 assert.ok(archive.clips.length<=2);assert.ok(archive.clips.reduce((n,c)=>n+c.bytes,0)<=1500);assert.ok(archive.clips.every(c=>c.bytes<=800));assert.equal(archive.clips[0].label,'KART 3');
 archive.restore([{id:'bad',createdAt:1,frames:[{at:0,blob:{size:100}}]}]);assert.ok(!archive.clips.some(c=>c.id==='bad'));
});
test('goal clips survive later unprioritized shots and cards until goal capacity itself fills',()=>{
 let at=1000;const archive=new EventReplayArchive({now:()=>at,wallNow:()=>at,maxCount:2});
 const mark=(label,priority=false)=>{at+=10000;archive.mark({label,priority},[at-1000,at-800,at-600,at-400,at-200,at].map(t=>realFrame(t)));archive.finishAll()};
 mark('GOL',true);for(let i=0;i<5;i++)mark('ŞUT '+i);assert.ok(archive.clips.some(c=>c.label==='GOL'));assert.ok(archive.clips.some(c=>c.label==='ŞUT 4'));
 mark('GOL 2',true);assert.ok(archive.clips.every(c=>c.priority));mark('GOL 3',true);assert.equal(archive.clips[0].label,'GOL 3');assert.equal(archive.clips[1].label,'GOL 2');
});

test('a pending event can be replayed immediately and still records the entire next 15 seconds',()=>{
 let at=30000;const archive=new EventReplayArchive({now:()=>at,wallNow:()=>1234});
 const id=archive.mark({label:'FAUL'},Array.from({length:301},(_,i)=>realFrame(i*100)));assert.ok(id);
 const first=archive.playable(id);assert.equal(first.durationMs,30100);assert.equal(first.eventMs,30000);
 for(at=30100;at<=45000;at+=100)archive.frame(realFrame(at));
 assert.equal(archive.playable(id).durationMs,45000);assert.equal(first.frames.length,301);assert.equal(archive.pending.length,0);
});
test('large event clip thins intermediate frames and preserves 30+15 second endpoints',()=>{
 let at=30000;const archive=new EventReplayArchive({now:()=>at,maxBytes:1000000,clipBytes:10000});
 const id=archive.mark({label:'ŞUT'},Array.from({length:301},(_,i)=>realFrame(i*100,500)));
 for(at=30100;at<=45000;at+=100)archive.frame(realFrame(at,500));
 const clip=archive.playable(id);assert.equal(clip.frames[0].at,0);assert.equal(clip.eventMs,30000);assert.equal(clip.durationMs,45000);assert.ok(clip.bytes<=10000);
});

import {INSTANT_REPLAY_MS,replayWindow} from '../public/cast-replay.js';
test('instant replay cuts the recent 15 seconds without shortening the 30-second event archive',()=>{
 const frames=Array.from({length:301},(_,i)=>realFrame(i*100));
 const slice=replayWindow(frames,30000);
 assert.equal(INSTANT_REPLAY_MS,15000);assert.equal(slice.length,150);assert.equal(slice[0].at,15100);assert.equal(slice.at(-1).at,30000);assert.equal(frames.length,301);
 assert.equal(replayWindow(frames.slice(0,10),900).length,10);
});
test('goal instant replay uses the goal timestamp rather than the latest live or post-goal frames',()=>{
 let at=30000;const archive=new EventReplayArchive({now:()=>at,wallNow:()=>at});
 const id=archive.mark({priority:true,label:'GOL'},Array.from({length:301},(_,i)=>realFrame(i*100)));
 assert.ok(id);
 const quick=()=>replayWindow(archive.playable(id).frames,archive.playable(id).eventMs);
 assert.equal(quick().length,150);assert.equal(quick().at(-1).at,30000);
 for(at=30100;at<=45000;at+=100)archive.frame(realFrame(at));
 assert.equal(quick().length,150);assert.equal(quick().at(-1).at,30000);assert.equal(archive.playable(id).durationMs,45000);
 archive.remove(id);assert.equal(archive.playable(id),null);
});
