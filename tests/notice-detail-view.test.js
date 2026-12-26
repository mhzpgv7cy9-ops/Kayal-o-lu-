import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const fragment=app.slice(app.indexOf('function noticeRouteId()'),app.indexOf('function render(){'));
class El{
 constructor(tag,cls,...children){this.tag=tag;this.cls=cls;this.children=children.flat().filter(x=>x!==null);this.isConnected=true}
 replaceChildren(...c){this.children=c.flat()}
 get text(){return this.children.map(x=>x instanceof El?x.text:String(x)).join('\n')}
}
const id='a'.repeat(64);
const row=(page='news')=>({id,title:'Tam bildirim',body:'Birinci satır\nİkinci satır',created:Date.now(),page,matchId:'m1'});
async function view({hash='#notifications/'+id,remote=row(),local=[],fail=false,visibility='visible'}={}){
 let requests=[],marks=[],destinations=[];
 const location={hash};const ctx={document:{visibilityState:visibility},location,Date,URL,encodeURIComponent,page:'notifications',history:{pushState:(_,__,h)=>{location.hash=h}},notificationRoute(){},window:{scrollTo(){}},globalThis:{KSNoticeBadge:{snapshots:async()=>local}},E:(...x)=>new El(...x),button:(title,fn)=>Object.assign(new El('button','',title),{click:fn}),heading:(...x)=>new El('heading','',...x),go:p=>destinations.push(p),openMatch:m=>destinations.push('match:'+m),syncNoticeBadge:async a=>marks.push(a),AbortSignal,fetch:async url=>{requests.push(url);if(fail)throw Error('offline');return {ok:true,json:async()=>url.includes('history')?{rows:remote?[remote]:[]}:{row:remote}}}};
 runInNewContext(fragment,ctx);
 const [head,refresh,out]=ctx.notifications();
 await new Promise(resolve=>setImmediate(resolve));
 return {out,head,refresh,marks,requests,destinations,ctx};
}
test('direct notification route renders full text first; no news redirect, optional related link',async()=>{const v=await view();assert.match(v.head.text,/Bildirim detayı/);assert.match(v.out.text,/Tam bildirim\nBirinci satır\nİkinci satır/);assert.equal(v.requests[0],'/api/push?notice='+id);assert.deepEqual(v.destinations,[]);assert.equal(v.marks[0].type,'read');assert.equal(v.marks[0].id,id);v.out.children[0].children.at(-1).click();assert.deepEqual(v.destinations,['news'])});
test('same detail route displays locally received public push even when offline',async()=>{const v=await view({local:[row('matches')],fail:true});assert.match(v.out.text,/Birinci satır\nİkinci satır/);assert.equal(v.marks[0].id,id);v.out.children[0].children.at(-1).click();assert.deepEqual(v.destinations,['match:m1'])});
test('history cards open individual notice instead of target page',async()=>{const v=await view({hash:'#notifications'});assert.match(v.out.text,/Bildirimi oku/);v.out.children[0].children.at(-1).click();assert.equal(v.ctx.location.hash,'#notifications/'+id);assert.deepEqual(v.destinations,[])});

test('background notification history and detail do not clear unread count',async()=>{for(const hash of ['#notifications','#notifications/'+id]){const v=await view({hash,visibility:'hidden'});assert.match(v.out.text,/Tam bildirim/);assert.equal(v.marks.length,0)}});
