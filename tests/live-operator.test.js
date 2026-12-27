import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as rules from '../public/live-operator.js';
import {canonicalTeamKey} from '../public/team-crests.js';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const panelSource=source.slice(source.indexOf('let quickClockTimer,quickNotify'),source.indexOf('function firstPushWelcome()'));
test('phase rules avoid accidental start, duplicate half and premature end',()=>{
 assert(rules.permits({status:'scheduled'},'start'));
 assert(!rules.permits({status:'scheduled'},'goal'));
 assert(!rules.permits({status:'scheduled'},'end'));
 assert(rules.permits({status:'live',minute:'45+2'},'half'));
 assert(!rules.permits({status:'live',minute:'46',events:'46 • İkinci yarı başladı'},'half'));
 assert(rules.permits({status:'live',minute:'İY'},'second'));
 assert(!rules.permits({status:'finished'},'goal'));
 assert(rules.permits({status:'finished'},'correct'));
});
test('numeric and stoppage minutes, second-accurate clock and recorded cards',()=>{
 assert.equal(rules.minuteValue('45+2'),'45+2');assert.equal(rules.minuteValue('90+10'),'90+10');
 for(const x of ['','abc','151','73+2','45+31','-1'])assert.equal(rules.minuteValue(x),null);
 assert.equal(rules.clockText({base:45,at:1000,running:true},65000),'46:04');
 assert.equal(rules.clockText({base:45.5,at:1000,running:false},65000),'45:30');
 assert.deepEqual(rules.recordedCards({events:'12 • Sarı kart • Home • A\n15 • Kırmızı kart • Away • B\n20 • Sarı kart • Home • C'},'Home'),{yellow:2,red:0});
});
// Exercise real panel code through visible controls, with an isolated fake DOM/storage/API.
class El{
 constructor(tag,cls,...children){this.tagName=tag;this.className=cls;this.children=[];this.disabled=false;this.hidden=false;this.value='';this.checked=false;this.isConnected=true;this.attributes={};this.classList={toggle:()=>{}};this.append(...children)}
 append(...nodes){for(const n of nodes.flat())if(n!==null&&n!==undefined)this.children.push(n)}
 prepend(...nodes){this.children.unshift(...nodes.flat())}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 setAttribute(k,v){this.attributes[k]=v}
 get options(){return this.children.filter(x=>x instanceof El&&x.tagName==='option')}
 get textContent(){return this.children.map(x=>x instanceof El?x.textContent:String(x)).join('')}
 set textContent(x){this.children=[x]}
 querySelectorAll(tag){const result=[];for(const child of this.children){if(child instanceof El){if(child.tagName===tag)result.push(child);result.push(...child.querySelectorAll(tag))}}return result}
 scrollIntoView(){}
 async click(){if(!this.disabled&&this.onclick)return await this.onclick()}
}
function setup(){
 let panel,fixture={id:'fixture-test',home:'Kayalıoğluspor',away:'Gölmarmaraspor',date:'2026-12-31T14:00',status:'scheduled',homeScore:null,awayScore:null,minute:'',events:'',lineup:'9 Oyuncu A',substitutes:'12 Oyuncu B'};
 let data={matches:[fixture],players:[]},writes=[],pushes=[],messages=[];
 const E=(tag,cls,...children)=>new El(tag,cls,...children);
 const button=(label,fn,cls='')=>Object.assign(E('button',cls,label),{onclick:fn});
 const mem=new Map();
 const context={...rules,canonicalTeamKey,E,button,publicMatches:()=>data.matches,teamIdentity:t=>E('span','',t),dateText:x=>x,matchEvents:m=>E('div','',m.events||''),data,currentRoster:()=>data.players,initialSquad:[],quickMatchId:'fixture-test',quickBusy:false,statuses:{scheduled:'Yaklaşan',live:'CANLI',finished:'Maç sonu'},localStorage:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},setInterval:()=>1,clearInterval:()=>{},document:{activeElement:null},structuredClone,Date,prompt:()=>null,confirm:()=>true,toast:t=>messages.push(t),render:()=>{panel=context.quickLivePanel()},saveContent:async next=>{writes.push(structuredClone(next));data.matches=next.matches;context.render()},pushCall:async body=>{pushes.push(body);return {sent:1}}};
 runInNewContext(source.match(/const clonePlainContent=.*?;\n/)[0]+panelSource,context);context.render();
 const b=(name,index=0)=>{const el=panel.querySelectorAll('button').filter(e=>e.textContent===name)[index];assert(el,'Button '+name);return el};
 const input=label=>{const el=panel.querySelectorAll('input').find(e=>e.attributes['aria-label']===label);assert(el,label);return el};
 const checkbox=index=>panel.querySelectorAll('input').filter(e=>e.type==='checkbox')[index];
 return {b,input,checkbox,panel:()=>panel,writes,pushes,messages,match:()=>data.matches[0]};
}
test('test mode starts, stages a goal, publishes only to test state, then undoes and finishes',async()=>{
 const t=setup();assert(t.b('⚽ Gol').disabled);
 // Settings appears before hidden extra fields: first checkbox test, second notifications.
 let toggle=t.checkbox(0);toggle.checked=true;toggle.onchange();
 await t.b('▶ Başlat').click();assert.match(t.panel().textContent,/CANLI/);
 await t.b('⚽ Gol',1).click();t.input('Olay dakikası').value='12';t.input('Oyuncu adı').value='Rakip oyuncu';
 assert.match(t.panel().textContent,/0 : 0/);await t.b('Olayı yayınla').click();
 assert.match(t.panel().textContent,/0 : 1/);assert.match(t.panel().textContent,/12 • Gol • Gölmarmaraspor/);
 assert.equal(t.writes.length,0);assert.equal(t.pushes.length,0);
 await t.b('↶ Son işlemi geri al').click();assert.match(t.panel().textContent,/0 : 0/);
 await t.b('İlk yarı bitti').click();assert.match(t.panel().textContent,/DEVRE ARASI/);
 await t.b('▶ 2. yarı').click();assert(t.b('İlk yarı bitti').disabled);
 await t.b('■ Maç sonu').click();assert.match(t.panel().textContent,/MAÇ SONU/);
 assert.equal(t.match().status,'scheduled');assert.equal(t.writes.length,0);
});
test('publishing requires selection, invalid minutes do not write, notification toggle persists',async()=>{
 const t=setup();let notify=t.checkbox(1);notify.checked=false;notify.onchange();
 await t.b('▶ Başlat').click();assert.equal(t.writes.length,1);assert.equal(t.pushes.length,0);
 assert(t.b('Olayı yayınla').disabled);
 await t.b('⚽ Gol').click();t.input('Olay dakikası').value='not a minute';await t.b('Olayı yayınla').click();assert.equal(t.writes.length,1);
 t.input('Olay dakikası').value='45+2';t.input('Oyuncu adı').value='Oyuncu A';await t.b('Olayı yayınla').click();
 assert.equal(t.match().homeScore,1);assert.match(t.match().events,/45\+2 • Gol • Kayalıoğluspor • Oyuncu A/);assert.equal(t.pushes.length,0);assert.equal(t.checkbox(1).checked,false);
 notify=t.checkbox(1);notify.checked=true;notify.onchange();await t.b('🟨 Sarı kart',1).click();t.input('Olay dakikası').value='47';await t.b('Olayı yayınla').click();
 assert.equal(t.pushes.length,1);assert.match(t.pushes[0].body,/47 • Sarı kart • Gölmarmaraspor/);
 assert.equal(t.pushes[0].matchId,'fixture-test');
});
