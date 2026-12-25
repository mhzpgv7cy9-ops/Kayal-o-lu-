import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
async function click(data,{existing=false,navigate=false,title='',body=''}={}) {
 const listeners={};let opened,posted,closed=false,pending,navigated,focused=false,stored=[],queued=[],messages=[];
 const origin='https://example.test';
 const client={url:origin+'/#home',focus:async()=>{focused=true},postMessage:m=>{posted=m;messages.push(m)}};
 if(navigate)client.navigate=async u=>{navigated=u;return client};
 const self={location:{origin},addEventListener:(k,v)=>listeners[k]=v,clients:{matchAll:async()=>existing?[client]:[],openWindow:async u=>opened=u}};
 runInNewContext(code,{self,URL,crypto:{randomUUID:()=> 'abc-legacy'},setTimeout,clearTimeout,importScripts:()=>{},KSNoticeBadge:{update:async()=>0,native:async()=>{},snapshots:async r=>stored.push(r),pendingOpen:async a=>{queued.push(a);return a.intent}}});
 listeners.notificationclick({notification:{data,title,body,close:()=>closed=true},waitUntil:p=>pending=p});
 await pending;return {opened,posted,closed,navigated,focused,stored,queued,messages};
}
test('cold launch for every public type displays the exact notification first',async()=>{for(const page of ['matches','news','tv','home']){const r=await click({page,matchId:'fixture-123',noticeId:'abc'});assert.equal(r.opened,'https://example.test/?notice=abc#notifications/abc');assert(r.closed)}});
test('existing iPhone PWA navigates directly to the notification URL',async()=>{const r=await click({page:'matches',noticeId:'abc'},{existing:true,navigate:true});assert.equal(r.navigated,'https://example.test/?notice=abc#notifications/abc');assert(r.focused);assert.equal(r.posted?.type,'OPEN_NOTIFICATION');assert.equal(r.queued[0].intent.id,'abc');assert(r.messages.filter(m=>m.type==='OPEN_NOTIFICATION').length>=2)});
test('message fallback routes open app to exact notification',async()=>{const r=await click({page:'news',noticeId:'abc'},{existing:true});assert.equal(r.posted.type,'OPEN_NOTIFICATION');assert.equal(r.posted.hash,'#notifications/abc')});
test('admin notification routes by ID but never persists its private contents',async()=>{const r=await click({page:'admin',noticeId:'abc'},{title:'Sipariş',body:'private'});assert.equal(r.opened,'https://example.test/?notice=abc#notifications/abc');assert.equal(r.stored.length,0);assert.equal(r.queued[0].intent.id,'abc');assert.doesNotMatch(JSON.stringify(r.queued),/private|Sipariş/)});
test('legacy public OS notification without ID retains actual title and full body locally',async()=>{const r=await click({page:'news'},{title:'Duyuru',body:'Tam metin\nİkinci satır'});assert.equal(r.opened,'https://example.test/?notice=local-abc-legacy#notifications/local-abc-legacy');assert.equal(r.stored[0].body,'Tam metin\nİkinci satır');assert.equal(r.stored[0].title,'Duyuru')});
test('invalid ID cannot navigate to arbitrary route',async()=>{const r=await click({page:'matches',matchId:'../admin',noticeId:'../admin'});assert.equal(r.opened,'https://example.test/?notice=latest#notifications')});
