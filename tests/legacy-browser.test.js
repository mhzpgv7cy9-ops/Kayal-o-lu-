import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const code=readFileSync(new URL('../public/legacy-browser.js',import.meta.url),'utf8');
test('older Safari without AbortSignal.timeout continues network requests with a real abort signal',async()=>{
 class Signal{}
 class Controller{constructor(){this.signal=new Signal();this.signal.aborted=false}abort(){this.signal.aborted=true}}
 const ctx=vm.createContext({AbortSignal:Signal,AbortController:Controller,setTimeout});
 vm.runInContext(code,ctx);const signal=Signal.timeout(10);assert.equal(signal.aborted,false);
 await new Promise(r=>setTimeout(r,30));assert.equal(signal.aborted,true);
});
test('native functions remain untouched and secure UUID fallback has proper UUIDv4 format',()=>{
 const native=()=>123,crypto={getRandomValues:a=>webcrypto.getRandomValues(a)};
 const ctx=vm.createContext({AbortSignal:{timeout:native},crypto,setTimeout});
 vm.runInContext('delete Object.hasOwn;delete Array.prototype.at;',ctx);vm.runInContext(code,ctx);
 assert.equal(ctx.AbortSignal.timeout,native);const ids=new Set(Array.from({length:20},()=>crypto.randomUUID()));assert.equal(ids.size,20);
 for(const id of ids)assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.equal(vm.runInContext('[1,2].at(-1)',ctx),2);assert.equal(vm.runInContext("Object.hasOwn({x:1},'x')",ctx),true)
});
test('legacy helpers are loaded before entry scripts and by the worker',()=>{
 for(const name of ['index.html','cast-overlay.html']) {
  const html=readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
  assert.ok(html.indexOf('/legacy-browser.js?')<html.indexOf('</head>'));
 }
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');assert.match(sw,/importScripts\('\/legacy-browser\.js\?v=\d+/);assert.match(sw,/SHELL=\['\/legacy-browser\.js\?v=\d+/)
});
test('all app JavaScript including the academy filter is parseable on Safari 15: no lookbehind syntax',()=>{
 const fs=readFileSync(new URL('../public/academy.js',import.meta.url),'utf8');
 assert.doesNotMatch(fs,/\(\?<([=!])/);
 const home=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(home,/href="\/camera\.html"/);assert.match(home,/aria-label="Kayalıoğluspor ana sayfası"/);
 const camera=readFileSync(new URL('../public/camera.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/camera-station.js',import.meta.url),'utf8');
 assert.match(camera,/camera-station\.js\?v=\d+/);assert.doesNotMatch(camera,/app\.js|splash\.js/);
 assert.match(js,/request\('session'\)/);assert.match(js,/request\('login',\{password:input.value\}\)/);
 assert.match(js,/cameraOnly:true/);
});
test('service worker imports only classic scripts, not the ESM YouTube client',()=>{
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 assert.match(sw,/^importScripts\('\/legacy-browser\.js\?v=\d+','\/notice-badge\.js\?v=\d+'\);/);
 assert.match(sw,/SHELL=.*?'\/camera\.html'/);
});
