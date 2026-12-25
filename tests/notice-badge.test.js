import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../public/notice-badge.js',import.meta.url),'utf8');
const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
function helper(){const ctx={Date};runInNewContext(source,ctx);return ctx.KSNoticeBadge}
test('only new unique receipts count, even after read',()=>{
 const h=helper(),now=Date.now();
 let rows=h.reduce([],{type:'receive',id:'one'},now);
 rows=h.reduce(rows,{type:'receive',id:'one'},now);
 rows=h.reduce(rows,{type:'receive',id:'two'},now+1);
 assert.equal(h.count(rows),2);
 rows=h.reduce(rows,{type:'read',id:'one'},now+2);
 rows=h.reduce(rows,{type:'receive',id:'one'},now+3);
 assert.equal(h.count(rows),1);
});
test('opening history clears the snapshot, never a later push; expires old receipts',()=>{
 const h=helper(),now=Date.now();
 let rows=h.reduce([],{type:'receive',id:'old'},now-31*86400000);
 rows=h.reduce(rows,{type:'receive',id:'seen'},now);
 rows=h.reduce(rows,{type:'receive',id:'new'},now+100);
 rows=h.reduce(rows,{type:'readThrough',at:now+1},now+101);
 assert.equal(h.count(rows),1);assert.equal(rows.length,2);assert.equal(rows.find(r=>!r.read).id,'new');
});
test('native API feature detection supports set and clear, even if platform unavailable',async()=>{
 const h=helper(),values=[];
 const nav={setAppBadge:async n=>values.push(n),clearAppBadge:async()=>values.push(0)};
 await h.native(3,nav);await h.native(0,nav);await h.native(1,{});await h.native(2,{setAppBadge:async()=>{throw Error('disabled')}});
 assert.deepEqual(values,[3,0]);
});
test('background push increments device badge while always displaying notification; private admin orders excluded',async()=>{
 const h=helper(),listeners={},shown=[],counts=[],messages=[];let rows=[],pending;
 const self={location:{origin:'https://example.test'},addEventListener:(k,v)=>listeners[k]=v,registration:{showNotification:async(t,v)=>shown.push({t,v})},clients:{matchAll:async()=>[{url:'https://example.test/',focus:async()=>{},postMessage:m=>messages.push(m)}]}};
 const KSNoticeBadge={update:async a=>{rows=h.reduce(rows,a);return h.count(rows)},native:async n=>counts.push(n)};
 runInNewContext(sw,{self,URL,importScripts:()=>{},KSNoticeBadge});
 async function push(id,page){listeners.push({data:{json:()=>({noticeId:id,page,title:'test'})},waitUntil:p=>pending=p});await pending}
 await push('1','matches');await push('2','news');await push('2','news');await push('private','admin');
 assert.equal(shown.length,4);assert.deepEqual(counts,[1,2,2]);
 listeners.notificationclick({notification:{data:{noticeId:'1',page:'matches',matchId:'m1'},close(){}},waitUntil:p=>pending=p});await pending;
 assert.equal(counts.at(-1),1);assert(messages.some(m=>m.type==='NOTICE_BADGE_CHANGED'));assert.equal(messages.at(-1).hash,'#notifications/1');
});
test('app shell has accessible bell and same cache version as service worker',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(html,/id="notice-bell"[^>]+aria-label="Bildirimler"/);
 assert.match(html,/id="notice-count" hidden/);
 assert.match(app,/notice-badge\.js\?v=112/);
 assert.match(sw,/notice-badge\.js\?v=112/);
 assert.match(app,/type:'readThrough',at:readAt/);
});
