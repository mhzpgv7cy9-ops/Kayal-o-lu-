import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAST_TRANSPORT_LIMIT,sourceGeometry,probeCast4KCodecs,probeCast4KCamera,benchmarkCastVideo} from '../public/cast-device.js';
test('4K capture and 60 FPS flags use actual settings, not maximum claims',()=>{
 assert.equal(sourceGeometry({width:1920,height:1080,frameRate:60}).full4K,false);
 assert.deepEqual(sourceGeometry({width:2160,height:3840,frameRate:59.94}),{width:2160,height:3840,fps:59.94,full4K:true,sixty:true});
 assert.equal(CAST_TRANSPORT_LIMIT.maxTotalKbps,CAST_TRANSPORT_LIMIT.maxMediaBytes*8/CAST_TRANSPORT_LIMIT.segmentSeconds/1000);
});
test('4K camera probe restores the original track and zoom on success without acquiring another camera',async()=>{
 let settings={width:1920,height:1080,frameRate:30,zoom:2};const calls=[];
 const track={readyState:'live',getSettings:()=>settings,getConstraints:()=>({width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30},advanced:[{zoom:2}],deviceId:{exact:'local'}}),async applyConstraints(c){calls.push(c);settings={width:c.width.ideal,height:c.height.ideal,frameRate:c.frameRate.ideal,zoom:2}}};
 const result=await probeCast4KCamera({track,video:{},sleep:async()=>{},measure:async()=>59.7,onActual:async()=>({fps:58})});
 assert.equal(result.full4K,true);assert.equal(result.sixty,true);assert.equal(result.measuredFps,59.7);assert.equal(result.restored,true);
 assert.equal(calls[0].deviceId.exact,'local');assert.deepEqual(calls[1].advanced,[{zoom:2}]);assert.equal(settings.width,1920);assert.equal(settings.frameRate,30);
});
test('camera that refuses 4K restores the previous settings; probe never fabricates support',async()=>{
 let count=0;
 const track={readyState:'live',getSettings:()=>({width:1920,height:1080,frameRate:30}),getConstraints:()=>({width:{ideal:1920}}),async applyConstraints(){if(++count===1)throw Object.assign(Error('not supported'),{name:'OverconstrainedError'})}};
 const result=await probeCast4KCamera({track,sleep:async()=>{}});assert.equal(result.status,'unsupported');assert.equal(result.full4K,false);assert.equal(result.restored,true);assert.equal(count,2);
});
test('codec support inspection is bounded and distinguishes hardware preference from unsupported',async()=>{
 const Encoder={isConfigSupported:async c=>({supported:c.codec==='avc1.640034',config:c})};
 const actual=await probeCast4KCodecs({Encoder});assert.equal(actual.find(c=>c.name==='H.264').supported,true);assert.equal(actual.find(c=>c.name==='H.264').hardwareHint,true);assert.equal(actual.find(c=>c.name==='VP8').supported,false);
});
test('native throughput probe measures delivered packets, stops encoder and rejects slow measured device',async()=>{
 let clock=0,closes=0;
 class Encoder{static async isConfigSupported(config){return {supported:true,config}}
 constructor({output}){this.output=output;this.encodeQueueSize=0}
 configure(c){this.cfg=c}
 encode(){this.output({})}
 async flush(){}
 close(){closes++}}
 class Frame{close(){}}
 const profile={width:1920,height:1080,frameRate:60,bitrate:5000000},source={width:1920,height:1080};
 const opts={profile,getSource:()=>source,Encoder,Frame,clock:()=>clock};
 const good=await benchmarkCastVideo({...opts,sleep:async()=>{clock+=12}});assert.equal(good.status,'measured');assert.equal(good.suitable,true);
 const bad=await benchmarkCastVideo({...opts,sleep:async()=>{clock+=50}});assert.equal(bad.status,'measured');assert.equal(bad.suitable,false);assert.equal(closes,2);
});
test('automatic publishing benchmarks before dashPrepare; 4K diagnostic cannot start or alter a live stream',()=>{
 const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const c=get('public/cast-live-control.js'),s=get('public/broadcast-studio.js');
 assert.ok(c.indexOf('const tested=await benchmarkCastVideo')<c.indexOf("request('dashPrepare'"));
 assert.match(c,/tested.status==='measured'&&!tested.suitable/);assert.match(c,/await prepareProgramSource\(profile\)/);
 assert.match(s,/if\(yt\?\.isPublishing\?\.\(\)\|\|hybridDesk\(\)\|\|captureOnly\(\)\)/);
 assert.match(s,/isProgramReady:\(\)=>active&&!deviceTestBusy/);
 assert.match(get('public/sw.js'),/cast-device\.js\?v=210/);
});
