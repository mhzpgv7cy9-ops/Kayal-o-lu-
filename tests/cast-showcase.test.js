import test from 'node:test';
import assert from 'node:assert/strict';
import {showcaseSlot,showcasePlaylist} from '../public/cast-showcase.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
import {magazinePages} from '../public/cast-magazine.js';
import {castNewsState} from '../public/cast-news.js';
import {sanitizeCastState} from '../lib/cast-room.js';
import {mergeCastChanges} from '../public/cast-hybrid.js';
const now=Date.parse('2026-12-29T17:00:00Z'),match={home:'Kayalıoğluspor',away:'Rakip',homeScore:1,awayScore:0,status:'live',minute:'45:00'},images=[{name:'Turbonet',image:'/media/turbo.png'},{name:'HerGross',image:'/media/hergross.png'}],videos=[{id:'club',name:'Kulüp',url:'blob:club',clubContent:true},{id:'ad',name:'Reklamveren',url:'blob:ad'}];
function fake(){const calls=[],ctx={save(){},restore(){},scale(){},translate(){},fillRect(...x){calls.push(['rect',this.fillStyle,...x])},fillText(...x){calls.push(['text',...x])},drawImage(...x){calls.push(['image',...x])},beginPath(){},rect(){},clip(){},measureText(s){return {width:s.length*12}}};return {calls,canvas:{width:1280,height:720,getContext:()=>ctx}}}
test('30 second playlist alternates verified club videos and sponsors, repeats without pauses, keeps advertiser films rehearsal-only',()=>{
 const live=showcasePlaylist(images,videos),preview=showcasePlaylist(images,videos,{rehearsal:true});
 assert.deepEqual(live.map(r=>r.name),['Turbonet','Kulüp','HerGross']);assert.deepEqual(preview.map(r=>r.name),['Turbonet','Kulüp','HerGross','Reklamveren']);
 for(let i=0;i<9;i++){assert.equal(showcaseSlot(live,now,now+i*30000).row,live[i%3]);assert.equal(showcaseSlot(live,now,now+i*30000+29999).row,live[i%3]);}
 assert.equal(showcaseSlot([],now,now),null);
});
test('media stays in the bounded TV panel, fixtures, news and clock remain; kickoff removes it immediately',()=>{
 const media={videoWidth:1920,videoHeight:1080,readyState:2},video={videoWidth:1280,videoHeight:720,readyState:2};
 for(const [phase,running] of [['ready',false],['first',true],['half',false],['second',true],['end',false]]){
  const f=fake();drawBroadcastFrame(f.canvas,{video,showcase:{kind:'video',name:'Kulüp',media},match,clockRunning:running,clockPhase:phase,magazinePagesData:magazinePages(),magazineStartedAt:now,newsNow:now,test:false,newsTicker:castNewsState(['Haber'],now)});
  const draw=f.calls.find(x=>x[0]==='image'&&x[1]===media);
  assert.equal(!!draw,!running);if(draw){assert.ok(draw[2]>=56&&draw[2]+draw[4]<=844);assert.ok(draw[3]>=162&&draw[3]+draw[5]<=550);assert.ok(f.calls.some(c=>c[1]==='PUAN DURUMU'))}
  assert.ok(f.calls.some(c=>c[1]==='Haber'));assert.ok(f.calls.some(c=>c[1]==='21:00')||f.calls.some(c=>c[1]==='20:00'));
 }
});
test('local rehearsal is visibly marked and never composited in a non-test frame; sponsor visibility still independently gates the panel',()=>{
 const media={width:540,height:282},video={videoWidth:1280,videoHeight:720,readyState:2};
 for(const [testMode,visible,expected] of [[true,true,true],[false,true,false],[true,false,false]]){const f=fake();drawBroadcastFrame(f.canvas,{video,showcase:{kind:'image',name:'Turbonet',media,rehearsal:true},clockRunning:false,clockPhase:'half',match,magazineSponsors:visible,newsNow:now,magazineStartedAt:now,test:testMode});assert.equal(f.calls.some(c=>c[0]==='image'&&c[1]===media),expected);assert.equal(f.calls.some(c=>c[1]==='REKLAM PROVASI · YAYIN YOK'),expected)}
});
test('shared control accepts only safe persistent club images, no video URLs; independent graphic changes merge',()=>{
 const base=sanitizeCastState({},now),local={...base,showcaseEnabled:true,showcaseImages:images,showcaseStartedAt:now},remote={...base,magazineSponsors:false,magazineCaption:'CANLI'};
 const combined=sanitizeCastState(mergeCastChanges(base,local,remote,now),now);assert.equal(combined.showcaseEnabled,true);assert.deepEqual(combined.showcaseImages,images);assert.equal(combined.magazineSponsors,false);assert.equal(combined.magazineCaption,'CANLI');
 assert.throws(()=>sanitizeCastState({showcaseImages:[{name:'video',image:'blob:video'}]},now));assert.throws(()=>sanitizeCastState({showcaseImages:[{name:'video',image:'https://other.example/ad.mp4'}]},now));assert.throws(()=>sanitizeCastState({showcaseImages:[{name:'video',image:'/media/ad.mp4'}]},now));
});
