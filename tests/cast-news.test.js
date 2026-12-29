import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCastNews,castNewsState,castNewsOffset,drawCastNews} from '../public/cast-news.js';
import {sanitizeCastState} from '../lib/cast-room.js';
import {mergeCastChanges} from '../public/cast-hybrid.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
const now=100000;
test('news input retains Turkish letters, splits each line, enforces length and plain text',()=>{
 assert.deepEqual(parseCastNews('  İlk haber  \n\r\nİkinci haber\n'),['İlk haber','İkinci haber']);
 for(const invalid of ['<script>','a'.repeat(181),Array(9).fill('Haber').join('\n')])assert.throws(()=>parseCastNews(invalid));
});
test('room news is validated and stops cleanly; old room snapshots remain compatible',()=>{
 assert.deepEqual(sanitizeCastState({},now).newsTicker,{items:[],startedAt:0});
 const input=castNewsState(['Birinci haber','İkinci haber'],now+500);
 assert.deepEqual(sanitizeCastState({newsTicker:input},now).newsTicker,{items:input.items,startedAt:now});
 assert.throws(()=>sanitizeCastState({newsTicker:{items:['<html>'],startedAt:1}},now));
 assert.deepEqual(sanitizeCastState({newsTicker:castNewsState([])},now).newsTicker,{items:[],startedAt:0});
});
test('hybrid ticker changes sync independently of simultaneous goals and other fields',()=>{
 const base=sanitizeCastState({},now),local={...base,newsTicker:castNewsState(['Haber'],now)},remote={...base,lowerThird:'Spiker',programVolume:55};
 const merged=mergeCastChanges(base,local,remote,now+200);assert.deepEqual(merged.newsTicker,local.newsTicker);assert.equal(merged.lowerThird,'Spiker');assert.equal(merged.programVolume,55);
 assert.deepEqual(mergeCastChanges(base,remote,local,now+100).newsTicker,local.newsTicker);
});
function fakeCanvas(){
 const calls=[];const ctx={save(){},restore(){},scale(){},fillRect(...v){calls.push(['rect',...v])},beginPath(){},rect(){},clip(){calls.push(['clip'])},measureText(s){return{width:s.length*12}},fillText(s,x,y){calls.push(['text',s,x,y])},drawImage(...v){calls.push(['image',...v])}};
 return {calls,ctx,canvas:{width:1280,height:720,getContext:()=>ctx}};
}
test('crawl moves continuously and each item is followed by the real TV logo',()=>{
 const state=castNewsState(['Birinci haber','İkinci haber'],now),logo={width:90,height:70},a=fakeCanvas(),b=fakeCanvas();
 assert.equal(castNewsOffset(now,1000,now+1000),92);assert.equal(castNewsOffset(now,1000,now-5),0);
 assert.equal(drawCastNews(a.ctx,state,logo,now),true);
 assert.ok(a.calls.some(x=>x[0]==='clip'));
 const content=a.calls.filter(x=>x[0]==='image'||x[0]==='text').filter(x=>x[1]!=='HABER');
 assert.deepEqual(content.slice(0,4).map(x=>x[0]),['text','image','text','image']);
 assert.equal(content[1][1],logo);assert.equal(content[3][1],logo);
 drawCastNews(b.ctx,state,logo,now+500);
 assert.equal(a.calls.find(x=>x[1]==='Birinci haber')[2]-b.calls.find(x=>x[1]==='Birinci haber')[2],46);
});
test('program canvas includes crawl with sponsor and leaves replay untouched',()=>{
 const a=fakeCanvas(),logo={width:90,height:70},video={readyState:2,videoWidth:1280,videoHeight:720},state=castNewsState(['Maç haberi'],now);
 drawBroadcastFrame(a.canvas,{video,logo,sponsor:logo,newsTicker:state,newsNow:now,test:false,showLogo:true});
 assert.ok(a.calls.some(x=>x[1]==='Maç haberi'));assert.ok(a.calls.some(x=>x[0]==='image'&&x[1]===logo));
 const b=fakeCanvas();drawBroadcastFrame(b.canvas,{logo,newsTicker:state,replayFrame:{width:1280,height:720},test:false});
 assert.ok(!b.calls.some(x=>x[1]==='Maç haberi'));
});
