import test from 'node:test';
import assert from 'node:assert/strict';
import {CAST_GROUPS,mergeCastLeagueSnapshot} from '../lib/cast-leagues.js';
import {defaultMagazineData,magazinePages,magazinePage,presentationMode,scoreSize,scoreOpacity,drawMagazine,turkeyClock} from '../public/cast-magazine.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
import {sanitizeCastState} from '../lib/cast-room.js';
import {mergeCastChanges} from '../public/cast-hybrid.js';
import {castNewsState} from '../public/cast-news.js';
const now=Date.parse('2026-12-29T15:00:00Z'),match={home:'Kayalıoğluspor',away:'Karabulutspor',homeScore:2,awayScore:1,status:'live',minute:'12:00'};
function fake(){const calls=[],ctx={save(){},restore(){},scale(...x){calls.push(['scale',...x])},translate(...x){calls.push(['translate',...x])},fillRect(...x){calls.push(['rect',...x])},fillText(...x){calls.push(['text',...x])},drawImage(...x){calls.push(['image',...x])},beginPath(){},rect(){},clip(){},measureText(s){return {width:s.length*12}}};return {ctx,calls,canvas:{width:1280,height:720,getContext:()=>ctx}}}
test('official snapshot includes all nine ASKF senior groups, and every type turns at 10 seconds',()=>{assert.equal(defaultMagazineData.groups.length,9);assert.deepEqual(defaultMagazineData.groups.map(g=>g.id),CAST_GROUPS.map(g=>g.id));const pages=magazinePages();assert.ok(pages.length>=27);assert.deepEqual(new Set(pages.map(p=>p.kind)),new Set(['PUAN DURUMU','MAÇ SONUÇLARI','HAFTALIK FİKSTÜR']));assert.equal(magazinePage(pages,now,now+9999),pages[0]);assert.equal(magazinePage(pages,now,now+10000),pages[1]);assert.equal(magazinePage(pages,now,now+pages.length*10000),pages[0]);assert.equal(turkeyClock(now),'18:00')});
test('clock is sole match score gate, magazine hidden when running and toggle independent',()=>{for(const phase of ['ready','half','end']){assert.deepEqual(presentationMode({running:false,phase,scene:'camera'}),{panel:true,score:false,phase});assert.equal(presentationMode({running:false,phase,scene:'camera',magazine:false}).panel,false);assert.equal(presentationMode({running:true,phase,scene:'camera'}).score,true);assert.equal(presentationMode({running:true,phase,scene:'camera'}).panel,false)}assert.equal(presentationMode({running:false,phase:'first',scene:'camera'}).score,false);assert.equal(presentationMode({running:false,phase:'ready',scene:'lineup'}).panel,false)});
test('panel contains full sponsor, keeps phase score and TSİ, opens correct ASKF page',()=>{const f=fake(),sponsor={width:900,height:300},video={videoWidth:1280,videoHeight:720,readyState:2};drawMagazine(f.ctx,{match,video,sponsor,phase:'half',page:magazinePages()[0],now,startedAt:now});const a=f.calls.find(x=>x[0]==='image'&&x[1]===sponsor);assert.ok(a);assert.equal(a[4]/a[5],3);assert.ok(a[2]>=0&&a[2]+a[4]<=900);assert.ok(f.calls.some(x=>x[1]==='DEVRE ARASI'));assert.ok(f.calls.some(x=>String(x[1]).includes('2 : 1')));assert.ok(f.calls.some(x=>x[1]==='18:00'))});
test('program preserves persistent independent crawl through kickoff and pause; no sponsor in play',()=>{const logo={width:90,height:70},sponsor={width:300,height:100},video={videoWidth:1280,videoHeight:720,readyState:2},newsTicker=castNewsState(['Haber metni'],now);for(const [phase,running] of [['ready',false],['first',true],['half',false],['second',true],['end',false]]){const f=fake();drawBroadcastFrame(f.canvas,{video,logo,sponsor,match,clockRunning:running,clockPhase:phase,magazinePagesData:magazinePages(),magazineStartedAt:now,newsTicker,newsNow:now,test:false,scoreScale:140});assert.ok(f.calls.some(c=>c[1]==='Haber metni'));assert.ok(f.calls.some(c=>c[1]==='18:00'));assert.equal(f.calls.some(c=>c[1]==='12:00'),running);assert.equal(f.calls.some(c=>c[0]==='image'&&c[1]===sponsor),!running)}});
test('score size, transparency and magazine changes preserve independent state and future clock skew',()=>{const base=sanitizeCastState({},now),local={...base,scoreScale:125,scoreAlpha:55},remote={...base,magazineEnabled:false,newsTicker:castNewsState(['Haber'],now)};const m=mergeCastChanges(base,local,remote,now);assert.equal(m.scoreScale,125);assert.equal(m.scoreAlpha,55);assert.equal(m.magazineEnabled,false);assert.deepEqual(m.newsTicker,remote.newsTicker);assert.equal(sanitizeCastState({magazineStartedAt:now+1000},now).magazineStartedAt,now);assert.equal(scoreSize(200),140);assert.equal(scoreOpacity(10),45);assert.throws(()=>sanitizeCastState({scoreScale:300},now))});
test('full chronological room program without a news ticker or explicit panel shows no premature score',()=>{const f=fake();drawBroadcastFrame(f.canvas,{match,clockRunning:false,clockPhase:'ready',magazineEnabled:false,test:false});assert.ok(!f.calls.some(x=>x[1]==='12:00'));assert.ok(!f.calls.some(x=>x[1]==='2  :  1'))});
test('manual phase selection sets the correct caption before clock starts',()=>{assert.equal(presentationMode({running:false,phase:'ready',scene:'half'}).phase,'half');assert.equal(presentationMode({running:false,phase:'half',scene:'end'}).phase,'end');assert.equal(presentationMode({running:true,phase:'ready',scene:'half'}).panel,false)});

test('partial and failed live ASKF refresh retains all group records and marks freshness honestly',()=>{const g=defaultMagazineData.groups[0],next=mergeCastLeagueSnapshot(defaultMagazineData,{checkedAt:new Date(now).toISOString(),groups:[g]});assert.equal(next.groups.length,9);assert.equal(next.freshCount,1);assert.equal(next.checkedAt,defaultMagazineData.checkedAt);assert.equal(mergeCastLeagueSnapshot(next,{groups:[]}).freshCount,0)});

test('TV sponsor toggle preserves camera, all league info, time, and news independently',()=>{
 const video={videoWidth:1280,videoHeight:720,readyState:2},sponsor={width:900,height:300},logo={width:90,height:70},newsTicker=castNewsState(['Kayan haber'],now);
 for(const phase of ['ready','half','end']){
  const options={video,sponsor,logo,match,clockRunning:false,clockPhase:phase,magazinePagesData:magazinePages(),magazineStartedAt:now,newsTicker,newsNow:now,test:false};
  for(const visible of [true,false,true]){
   const f=fake();drawBroadcastFrame(f.canvas,{...options,magazineSponsors:visible});
   assert.equal(f.calls.some(c=>c[0]==='image'&&c[1]===sponsor),visible);
   assert.ok(f.calls.some(c=>c[0]==='image'&&c[1]===video));
   assert.ok(f.calls.some(c=>c[1]==='PUAN DURUMU'));
   assert.ok(f.calls.some(c=>c[1]==='18:00'));
   assert.ok(f.calls.some(c=>c[1]==='Kayan haber'));
   assert.equal(f.calls.some(c=>c[1]==='YAYIN SPONSORUMUZ'),visible);
  }
 }
});
test('TV sponsor preference synchronizes independently of sponsor archive and panel state',()=>{
 const base=sanitizeCastState({},now);assert.equal(base.magazineSponsors,true);
 const local={...base,magazineSponsors:false};
 const remote={...base,magazineEnabled:false,newsTicker:castNewsState(['Haber'],now),sponsorName:'Sponsor'};
 const next=mergeCastChanges(base,local,remote,now);
 assert.equal(sanitizeCastState(next,now).magazineSponsors,false);
 assert.equal(next.magazineEnabled,false);
 assert.equal(next.showSponsor,true);
 assert.equal(next.sponsorName,'Sponsor');
 assert.deepEqual(next.newsTicker,remote.newsTicker);
});

test('editable preview captions and title keep actual halftime/final scores, restore automatic text',()=>{
 for(const phase of ['ready','half','end']){
  const f=fake();
  drawBroadcastFrame(f.canvas,{match,clockRunning:false,clockPhase:phase,magazineCaption:'CANLI YAYIN',magazineTitle:'ÖZEL PROGRAM',newsNow:now,magazineStartedAt:now,test:false});
  assert.ok(f.calls.some(c=>c[1]===(phase==='ready'?'CANLI YAYIN':phase==='half'?'DEVRE ARASI':'MAÇ SONU')));
  assert.ok(f.calls.some(c=>String(c[1]).startsWith('ÖZEL PROGRAM')&&(phase==='ready'||String(c[1]).includes('2 : 1'))));
 }
 const f=fake();drawBroadcastFrame(f.canvas,{match,clockRunning:false,clockPhase:'ready',test:false});
 assert.ok(f.calls.some(c=>c[1]==='BİRAZDAN'));assert.ok(f.calls.some(c=>c[1]==='Kayalıoğluspor – Karabulutspor'));
 const base=sanitizeCastState({},now),next=mergeCastChanges(base,{...base,magazineCaption:'CANLI YAYIN',magazineTitle:'ÖZEL PROGRAM'},{...base,magazineSponsors:false},now);
 assert.equal(sanitizeCastState(next,now).magazineCaption,'CANLI YAYIN');assert.equal(next.magazineTitle,'ÖZEL PROGRAM');assert.equal(next.magazineSponsors,false);
 assert.throws(()=>sanitizeCastState({magazineTitle:'<script>'},now));
});

test('Turbonet preserves its original purple while HerGross and other sponsor panels retain their previous background',()=>{
 const sponsor={width:540,height:282},video={videoWidth:1280,videoHeight:720,readyState:2};
 for(const [name,purple] of [['Turbonet',true],['TURBO NET',true],['HerGross',false],['Other',false]]){
  let color;
  const f=fake();f.ctx.fillRect=function(x,y,w,h){if(x===32&&y===114&&w===836&&h===453)color=this.fillStyle};
  drawBroadcastFrame(f.canvas,{video,sponsor,sponsorName:name,match,clockRunning:false,clockPhase:'ready',magazinePagesData:magazinePages(),magazineStartedAt:now,newsNow:now,test:false});
  assert.equal(color,purple?'#390761':'#f7f5ef');assert.ok(f.calls.some(c=>c[0]==='image'&&c[1]===sponsor));
 }
});
test('TV-only analytics band rotates verified standings scores and fixtures while preserving the independent crawl and clock',async()=>{
 const {magazineStats}=await import('../public/cast-magazine.js'),pages=magazinePages(),cards=magazineStats(pages);
 assert.ok(cards.some(c=>c.name==='3  KAYALIOĞLU'&&c.metric==='18 P'&&c.detail==='8 O  /  +8 AV'));
 assert.ok(cards.some(c=>c.tag==='SONUÇ'&&c.metric==='4 - 5'));assert.ok(cards.some(c=>c.tag==='FİKSTÜR'&&c.metric==='10.01 13:00'));
 const media={videoWidth:484,videoHeight:360,readyState:2},logo={width:256,height:256},opts={bulletin:{media,name:'KAYALIOĞLUSPOR TV · Chamonix 1924'},logo,tvStats:true,match,clockRunning:false,clockPhase:'ready',magazineCaption:'KAYALIOĞLUSPOR TV',magazineTitle:'HABER',magazinePagesData:pages,magazineStartedAt:now,newsTicker:castNewsState(['Kayan haber'],now),test:false};
 for(const t of [now,now+6000,now+12000]){
  const f=fake();drawBroadcastFrame(f.canvas,{...opts,newsNow:t});
  assert.ok(f.calls.some(x=>x[1]==='SPOR VERİLERİ'));assert.ok(f.calls.some(x=>x[1]==='Chamonix 1924'));assert.ok(f.calls.some(x=>x[1]==='GÜNDEM'));
  assert.ok(!f.calls.some(x=>x[1]==='KAYALIOĞLUSPOR TV'||x[1]==='HABER'));
  const mark=f.calls.find(x=>x[0]==='image'&&x[1]===logo);assert.ok(mark[4]>=58&&mark[5]>=58);
  assert.ok(f.calls.some(x=>x[1]==='18:00'));assert.ok(f.calls.some(x=>x[0]==='image'&&x[1]===media));
  if(t===now)assert.ok(f.calls.some(x=>x[1]==='22 P'));if(t===now+6000)assert.ok(f.calls.some(x=>x[1]==='18 P'));
 }
 const live=fake();drawBroadcastFrame(live.canvas,{...opts,clockRunning:true,clockPhase:'first',newsNow:now});assert.ok(!live.calls.some(x=>x[1]==='SPOR VERİLERİ'));assert.ok(live.calls.some(x=>x[1]==='12:00'));
 const waiting=fake();drawBroadcastFrame(waiting.canvas,{...opts,bulletin:null,tvStats:true,newsNow:now});assert.ok(waiting.calls.some(x=>x[1]==='SPOR VERİLERİ'));
});

test('programme transition shows centered translucent official logo, not camera wait text; live camera, sponsor, crawl and match stay independent',()=>{
 const logo={width:256,height:256},pages=magazinePages(),base={logo,match,clockRunning:false,clockPhase:'ready',magazinePagesData:pages,magazineStartedAt:now,newsNow:now,newsTicker:castNewsState(['Kayan haber'],now),test:false};
 const f=fake(),original=f.ctx.drawImage;let alpha=null;f.ctx.drawImage=function(...args){if(args[0]===logo&&args[3]===280)alpha=this.globalAlpha;original(...args)};
 drawBroadcastFrame(f.canvas,{...base,tvStats:true,bulletin:null});
 assert.ok(!f.calls.some(x=>x[1]==='KAMERA BEKLENİYOR'));const mark=f.calls.find(x=>x[0]==='image'&&x[1]===logo&&x[4]===280);
 assert.deepEqual(mark.slice(2),[310,172,280,280]);assert.equal(alpha,.72);
 for(const text of ['SPOR VERİLERİ','GÜNDEM','Kayan haber','18:00','PUAN DURUMU'])assert.ok(f.calls.some(x=>x[1]===text),text);
 const actual=fake();drawBroadcastFrame(actual.canvas,base);assert.ok(actual.calls.some(x=>x[1]==='KAMERA BEKLENİYOR'));
 const hidden=fake();drawBroadcastFrame(hidden.canvas,{...base,tvStats:true,showLogo:false});assert.ok(!hidden.calls.some(x=>x[0]==='image'&&x[1]===logo&&x[4]===280));
 const live=fake(),camera={readyState:2,videoWidth:1280,videoHeight:720};drawBroadcastFrame(live.canvas,{...base,tvStats:true,video:camera});assert.ok(live.calls.some(x=>x[0]==='image'&&x[1]===camera));assert.ok(!live.calls.some(x=>x[0]==='image'&&x[1]===logo&&x[4]===280));
 const sponsor={width:300,height:100},advert=fake();drawBroadcastFrame(advert.canvas,{...base,tvStats:true,sponsor});assert.ok(advert.calls.some(x=>x[0]==='image'&&x[1]===sponsor));assert.ok(!advert.calls.some(x=>x[0]==='image'&&x[1]===logo&&x[4]===280));
});
