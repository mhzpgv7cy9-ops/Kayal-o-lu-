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
