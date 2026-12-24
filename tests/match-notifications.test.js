import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
async function click(data,existing=false) {
  const listeners={};let opened,posted,closed=false,pending;
  const origin='https://example.test';
  const self={location:{origin},addEventListener:(k,v)=>listeners[k]=v,clients:{matchAll:async()=>existing?[{url:origin+'/#home',focus:async()=>{},postMessage:m=>posted=m}]:[],openWindow:async u=>opened=u}};
  runInNewContext(code,{self,URL,importScripts:()=>{},KSNoticeBadge:{update:async()=>0,native:async()=>{}}});
  listeners.notificationclick({notification:{data,close:()=>closed=true},waitUntil:p=>pending=p});
  await pending;return {opened,posted,closed};
}
test('cold launch goes directly to exact match; not notification list',async()=>{const r=await click({page:'matches',matchId:'fixture-123',noticeId:'abc'});assert.equal(r.opened,'https://example.test/#matches/fixture-123');assert(r.closed)});
test('open app receives exact match routing message',async()=>{const r=await click({page:'matches',matchId:'fixture-123'},true);assert.equal(r.posted.type,'OPEN_MATCHES');assert.equal(r.posted.hash,'#matches/fixture-123')});
test('admin/order routing stays in notification history, not public match',async()=>{const r=await click({page:'admin',noticeId:'abc'});assert.equal(r.opened,'https://example.test/?notice=abc#notifications/abc')});
test('invalid match id cannot navigate into another page',async()=>{const r=await click({page:'matches',matchId:'../admin'});assert.equal(r.opened,'https://example.test/#matches')});
