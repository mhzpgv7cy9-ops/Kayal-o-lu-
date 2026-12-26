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
 runInNewContext(sw,{self,URL,setTimeout,clearTimeout,crypto:{randomUUID:()=> 'tap-token'},importScripts:()=>{},KSNoticeBadge});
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
 assert.match(app,/notice-badge\.js\?v=131/);
 assert.match(sw,/notice-badge\.js\?v=131/);
 assert.match(app,/type:'readThrough',at:readAt/);
});

test('durable notice intent has ten minute expiry and compare-and-ack; no private body or title is stored',()=>{
 const h=helper(),now=Date.now(),one={id:'a',token:'tap1',at:now,title:'Not for storage',body:'Private'},two={id:'b',token:'tap2',at:now+1};
 let p=h.reduceOpen(null,{type:'save',intent:one},now);assert.equal(JSON.stringify(p),JSON.stringify({id:'a',token:'tap1',at:now}));
 p=h.reduceOpen(p,{type:'save',intent:two},now+1);p=h.reduceOpen(p,{type:'ack',token:'tap1'},now+2);assert.equal(p.id,'b');
 p=h.reduceOpen(p,{type:'save',intent:one},now+3);assert.equal(p.id,'b');assert.equal(h.reduceOpen(p,{type:'ack',token:'tap2'},now+4),null);
 assert.equal(h.reduceOpen(two,{},now+11*60000),null);assert.equal(h.normalizeOpen({id:'../admin',token:'x',at:now},now),null);
});
test('existing foreground/resumed app opens exact notification when the SW message was missed; ack and duplicates do not reopen',async()=>{
 const text=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),code=text.slice(text.indexOf("let handledNoticeToken="),text.indexOf("navigator.serviceWorker?.addEventListener('message',e=>{if(['OPEN_MATCHES'"));
 let pending={id:'notice-1',token:'tap-1',at:Date.now()},vis='hidden',renders=0,acks=[],location={hash:'#news'};
 const ctx={location,page:'news',document:{get visibilityState(){return vis}},globalThis:{KSNoticeBadge:{pendingOpen:async a=>{if(a?.type==='ack'){acks.push(a.token);if(pending?.token===a.token)pending=null;return null}return pending}}},history:{pushState:(_,__,h)=>location.hash=h},$(){return {classList:{remove(){}},setAttribute(){}}},notificationRoute(){ctx.page='notifications';renders++},window:{scrollTo(){}},clearTimeout,setTimeout};
 runInNewContext(code,ctx);await ctx.drainNoticeOpen();assert.equal(renders,0);assert.equal(acks.length,0);
 vis='visible';await ctx.drainNoticeOpen();assert.equal(location.hash,'#notifications/notice-1');assert.equal(renders,1);assert.deepEqual(acks,['tap-1']);
 location.hash='#home';ctx.page='home';ctx.applyNoticeOpen('#notifications/notice-1',{token:'tap-1'});assert.equal(location.hash,'#home');
 pending={id:'notice-2',token:'tap-2',at:Date.now()+1};await ctx.drainNoticeOpen();assert.equal(location.hash,'#notifications/notice-2');assert.equal(renders,2);
 assert.match(text,/window.addEventListener\('focus',recoverNoticeOnWake\)/);assert.match(text,/visibilitychange',\(\)=>\{if\(document.visibilityState==='visible'\)\{recoverNoticeOnWake/);
});

test('hidden notification view cannot mark received notices read or overwrite the native badge',async()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const code=app.slice(app.indexOf('async function syncNoticeBadge('),app.indexOf('function nav()'));
 let visibility='hidden',updates=[],native=[],paints=0;
 const ctx={document:{get visibilityState(){return visibility}},globalThis:{KSNoticeBadge:{update:async a=>{updates.push(a);return 2},native:async n=>native.push(n)}},unreadNotices:0,paintNoticeBadge:()=>paints++};
 runInNewContext(code,ctx);await ctx.syncNoticeBadge({type:'readThrough',at:Date.now()});await ctx.syncNoticeBadge();
 assert.equal(updates.length,0);assert.equal(native.length,0);
 visibility='visible';await ctx.syncNoticeBadge();assert.equal(paints,1);assert.deepEqual(native,[2]);
 assert.match(app,/if\(document.visibilityState==='visible'&&page==='notifications'&&!noticeRouteId\(\)\)/);
});
test('concurrent background pushes leave the latest unread count on the app icon',async()=>{
 const h=helper(),listeners={},native=[],shown=[];let rows=[],pending=[];
 const self={location:{origin:'https://example.test'},addEventListener:(k,v)=>listeners[k]=v,registration:{showNotification:async t=>shown.push(t)},clients:{matchAll:async()=>[]}};
 runInNewContext(sw,{self,URL,setTimeout,clearTimeout,crypto:{randomUUID:()=> 'token'},importScripts:()=>{},KSNoticeBadge:{update:async a=>{rows=h.reduce(rows,a);return h.count(rows)},native:async n=>{if(n===1)await new Promise(r=>setTimeout(r,30));native.push(n)},snapshots:async()=>{}}});
 for(const id of ['one','two','three'])listeners.push({data:{json:()=>({noticeId:id,page:'news',title:id})},waitUntil:p=>pending.push(p)});
 await Promise.all(pending);assert.deepEqual(native,[1,2,3]);assert.equal(shown.length,3);
});
