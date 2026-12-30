import test from 'node:test';
import assert from 'node:assert/strict';
import {createTvQueue,loadTvAsset} from '../public/tv-continuous.js';
import {webcrypto,createHash} from 'node:crypto';
test('TV advances only on ended; newly downloaded news waits for next transition and is not repeated',()=>{
 let t=Date.UTC(2026,11,30,0,59,59);const q=createTvQueue({now:()=>t});q.reset();
 const first=q.current();t+=24*60*60*1000;assert.equal(q.current(),first);
 assert.equal(q.insert({id:'new',url:'blob:new',title:'Bülten'}),true);assert.equal(q.current(),first);
 assert.equal(q.advance().id,'new');assert.equal(q.insert({id:'new',url:'blob:new'}),false);
 assert.ok(q.advance().url.startsWith('/media/'));
});
test('hourly asset validates digest and never uses arbitrary source URL',async()=>{
 const data=new Uint8Array([1,2,3]),sha256=createHash('sha256').update(data).digest('hex');let called=0;
 const mock=async(url)=>{called++;assert.ok(url.startsWith('https://raw.githubusercontent.com/'));return {ok:true,headers:new Headers(),arrayBuffer:async()=>data.buffer}};
 const item={kind:'programme',sha256,title:'Bülten',seconds:5,url:'https://invalid.example/'};
 const out=await loadTvAsset(item,{fetcher:mock,cryptoApi:webcrypto});assert.equal(out.id,sha256);URL.revokeObjectURL(out.url);
 assert.equal(await loadTvAsset({...item,sha256:'0'.repeat(64)},{fetcher:mock,cryptoApi:webcrypto}),null);assert.equal(called,2);
});
test('long silent public-domain film streams only from the official Wikimedia media host',async()=>{
 const item={kind:'feature',license:'Public Domain',silent:true,sha256:'1'.repeat(64),url:'https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2d/chamonix.webm/chamonix.webm.360p.vp9.webm',title:'Chamonix',creator:'Jean de Rovera',seconds:2236};
 const out=await loadTvAsset(item);assert.equal(out.direct,true);assert.equal(out.duration,2236);assert.match(out.title,/KAMU MALI/);
 assert.equal(await loadTvAsset({...item,url:'https://example.com/chamonix.webm'}),null);assert.equal(await loadTvAsset({...item,silent:false}),null);
});
test('three lanes keep current and pending programme intact when standby archive is used',async()=>{
 const {createTvStandby,createTvStallGuard}=await import('../public/tv-continuous.js');
 const q=createTvQueue();q.reset();const first=q.current();q.insert({id:'new',url:'blob:new',title:'Bülten'});const archive=q.nextArchive();
 let count=0;const standby=createTvStandby({fetcher:async()=>({ok:true,headers:new Headers(),blob:async()=>new Blob(['video'])}),URLApi:{createObjectURL:()=>{count++;return 'blob:standby'},revokeObjectURL(){}}});
 await standby.prime(archive);assert.equal(q.current(),first);assert.equal(q.pendingCount(),1);
 const spare=standby.take(q.fallback());assert.equal(spare.url,'blob:standby');assert.equal(count,1);assert.equal(q.advance().id,'new');
 let t=0;const guard=createTvStallGuard({now:()=>t});assert.equal(guard.check('a',0,true),false);t=7900;assert.equal(guard.check('a',0,true),false);t=8100;assert.equal(guard.check('a',0,true),true);assert.equal(guard.check('a',0,true),false);assert.equal(guard.check('b',0,false),false);
});
test('long feature joins only after whole verified bytes arrive',async()=>{
 const {stageTvFeature}=await import('../public/tv-continuous.js');const data=new Uint8Array([9,8,7]);const sha256=createHash('sha256').update(data).digest('hex');
 const item={kind:'feature',license:'Public Domain',silent:true,sha256,url:'https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2d/chamonix.webm/chamonix.webm.360p.vp9.webm',title:'Chamonix',creator:'Jean de Rovera',seconds:2236,bytes:data.length};
 const fetcher=async()=>new Response(data);const out=await stageTvFeature(item,{fetcher,cryptoApi:webcrypto,onWait:async()=>{}});assert.equal(out.direct,false);assert.match(out.url,/^blob:/);URL.revokeObjectURL(out.url);assert.equal(await stageTvFeature({...item,sha256:'0'.repeat(64)},{fetcher,cryptoApi:webcrypto,onWait:async()=>{}}),null)
});
