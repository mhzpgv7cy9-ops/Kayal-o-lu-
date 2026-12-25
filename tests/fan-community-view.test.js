import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseStamp,stampLink,selectCommunityMatch,communityPanel} from '../public/fan-community.js';
import {stampQrMatrix} from '../public/stamp-qr.js';
class El{
 constructor(tag,cls,...children){this.tag=tag;this.cls=cls;this.children=children.flat().filter(c=>c!=null);this.attrs={};this.handlers={};this.isConnected=true;this.value='';this.textContent=''}
 append(...x){this.children.push(...x.flat().filter(c=>c!=null))}
 replaceChildren(...x){this.children=[];this.append(...x)}
 addEventListener(event,cb){this.handlers[event]=cb}
 setAttribute(k,v){this.attrs[k]=v}
 get text(){return this.textContent+' '+this.children.map(c=>c instanceof El?c.text:String(c)).join(' ')}
 find(fn){if(fn(this))return this;for(const c of this.children)if(c instanceof El){const f=c.find(fn);if(f)return f}}
}
const E=(...x)=>new El(...x),button=(label,fn,cls='')=>{const b=E('button',cls,label);b.handlers.click=fn;return b},wait=()=>new Promise(r=>setTimeout(r,0));
const next={id:'fixture-2026-11',home:'Karabulutspor',away:'Kayalıoğluspor',date:'2099-01-10T13:00',status:'scheduled',events:''},past={id:'fixture-2026-9',home:'Kayalıoğluspor',away:'Gölmarmaraspor',date:'2026-12-19T14:00',status:'finished',homeScore:4,awayScore:0};
test('QR stamp route is constrained, link sends no personal data and matrix matches independent reference',()=>{
 const url=stampLink('https://kayaliogluspor.vercel.app',next.id,'ABC23456');assert.equal(url,'https://kayaliogluspor.vercel.app/#polls/stamp/fixture-2026-11/ABC23456');
 assert.deepEqual(parseStamp(new URL(url).hash),{match:next.id,code:'ABC23456'});assert.equal(parseStamp('#polls/stamp/x/<script>'),null);assert.throws(()=>stampLink('http://example.test','x','ABC23456'));
 const reference=stampQrMatrix('https://kayaliogluspor.vercel.app/#polls/stamp/fixture-2026-11/ABC123456789');assert.equal(reference.length,37);assert.equal(createHash('sha256').update(reference.flat().join('')).digest('hex'),'a92cf240cca496a3c2696e7f97bef335f7659b7b52fcf88b2468fefb43766dba');assert.throws(()=>stampQrMatrix('x'.repeat(107)));
});
test('current live match preferred over future/finished, then future',()=>{assert.equal(selectCommunityMatch([past,next]).id,next.id);assert.equal(selectCommunityMatch([past,next,{...past,id:'live',status:'live'}]).id,'live')});
test('community screen renders score league, pulse, comments and redeem flow with consent',async()=>{
 const posts=[];let clear=0;const payload={match:next,pulse:{total:3,counts:{win:2,draw:1,loss:0},open:true},stamps:[],comments:[{alias:'Taraftar 1',text:'Güzel maç',created:'2026-12-24'}],leaderboard:[{rank:1,alias:'Taraftar 42',points:3,exact:1,correct:0}],leaderboardEnabled:false};
 const root=communityPanel({E,button,go:()=>{},matches:[next,past],member:{id:'member',fullName:'DO NOT DISPLAY'},read:async()=>payload,request:async body=>{posts.push(body);return {ok:true}},pendingStamp:{match:next.id,code:'ABC23456'},clearStamp:()=>{clear++},matchEvents:()=>E('p','','Maç olayları'),onOpenMatch:()=>{}});await wait();
 assert.match(root.text,/Hatıra pasaportum/);assert.match(root.text,/Taraftar tahmin ligi/);assert.match(root.text,/Maçın nabzı/);assert.match(root.text,/Taraftar 42/);assert.doesNotMatch(root.text,/DO NOT DISPLAY/);
 await root.find(x=>x.tag==='button'&&x.text.includes('Hatıra damgamı al')).handlers.click();assert.deepEqual(posts[0],{action:'stampRedeem',match:next.id,code:'ABC23456'});assert.equal(clear,1);await wait();
 const form=root.find(x=>x.cls==='community-comment-form');const area=form.find(x=>x.tag==='textarea'),consent=form.find(x=>x.tag==='input'&&x.type==='checkbox');area.value='Haydi takım';consent.checked=false;form.handlers.submit({preventDefault(){}});assert.equal(posts.length,1);consent.checked=true;form.handlers.submit({preventDefault(){}});await wait();assert.deepEqual(posts[1],{action:'commentSubmit',match:next.id,text:'Haydi takım',consent:true});
});
test('guest sees login action, no submission form and public comments only',async()=>{let goto='';const root=communityPanel({E,button,go:x=>goto=x,matches:[next],member:null,read:async()=>({match:next,comments:[],pulse:{open:true},stamps:[]}),request:async()=>assert.fail('guest must log in'),matchEvents:()=>E('p','','Olay yok'),onOpenMatch:()=>{}});await wait();assert.equal(root.find(x=>x.cls==='community-comment-form'),undefined);root.find(x=>x.tag==='button'&&x.text.includes('Oy ver')).handlers.click();assert.equal(goto,'membership')});
test('app opens QR deep link, preserves pending code across member login and integrates admin',()=>{const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');assert.match(app,/const stamp=parseStamp\(location.hash\)/);assert.match(app,/ks-pending-stamp/);assert.match(app,/notificationRoute\(\);syncNoticeBadge\(\)/);assert.match(app,/editGroup==='community'/);assert.match(app,/adminCommunityPanel\(/);assert.match(app,/communityPanel\(/)});
