import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const source=readFileSync(new URL('../public/splash.js',import.meta.url),'utf8');
const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
function simulate({search='',hash='',reduced=false,blocked=false,installed=false,network='',saveData=false}={}){
 const classes=new Set(),timers=[],events={},media={},splashEvents={},docEvents={};let time=0,played=0,paused=0;
 const splash={classList:{add:c=>classes.add(c)},addEventListener:(n,f)=>splashEvents[n]=f};
 const video={play:()=>{played++;return blocked?Promise.reject(Error('autoplay')):Promise.resolve()},pause:()=>paused++,addEventListener:(n,f)=>media[n]=f};
 const doc={getElementById:id=>id==='club-splash'?splash:video,addEventListener:(n,f)=>docEvents[n]=f,visibilityState:'visible'};
 const location={search,hash};const changes=[];const context={document:doc,window:{matchMedia:q=>({matches:q.includes('standalone')?installed:reduced}),addEventListener:(n,f)=>events[n]=f},navigator:{standalone:installed,connection:{effectiveType:network,saveData}},history:{replaceState:(_,__,url)=>{changes.push(url);location.hash=''}},performance:{now:()=>time},location,URLSearchParams,setTimeout:(f,t)=>timers.push({f,t})};
 runInNewContext(source,context);return {changes,classes,timers,events,media,video,splashEvents,docEvents,doc,played:()=>played,paused:()=>paused,finish:context.window.KSSplash.finish,advance:t=>{time=t}};
}
test('launch assets exist at exact iOS native dimensions and shell caches video and static poster',()=>{
 for(const m of html.matchAll(/apple-touch-startup-image" href="\/splash\/launch-(\d+)x(\d+)\.png"/g)){
  const image=readFileSync(new URL('../public/splash/launch-'+m[1]+'x'+m[2]+'.png',import.meta.url));
  assert.equal(image.readUInt32BE(16),Number(m[1]));assert.equal(image.readUInt32BE(20),Number(m[2]));
 }
 assert.equal([...html.matchAll(/rel="apple-touch-startup-image"/g)].length,10);
 assert.match(html,/id="club-splash" aria-hidden="true"/);assert.match(html,/id="club-intro-video" muted playsinline/);
 assert.match(sw,/\/splash\.css\?v=162/);assert.match(sw,/\/splash\.js\?v=182/);
 assert.match(sw,/\/splash\/tribun-intro\.mp4/);assert.match(sw,/\/splash\/tribun-poster\.jpg/);
});
test('normal opening plays muted inline and waits for started clip to complete',()=>{
 const x=simulate();assert.equal(x.played(),1);assert.equal(x.video.src,'/splash/tribun-intro.mp4');assert.equal(x.video.muted,true);
 x.media.playing();x.finish();assert(x.classes.has('has-video'));assert(!x.classes.has('is-ready'));
 x.media.ended();assert(x.classes.has('is-ready'));assert.equal(x.paused(),1);
});
test('slow loading or blocked autoplay never obstructs navigation',async()=>{
 const x=simulate();x.advance(250);x.finish();assert.equal(x.timers.at(-1).t,800);x.timers.at(-1).f();assert(x.classes.has('is-ready'));
 const b=simulate({blocked:true});b.finish();await new Promise(r=>setImmediate(r));b.timers.at(-1).f();assert(b.classes.has('is-ready'));
 const s=simulate();assert.equal(s.timers[0].t,3370);s.timers[0].f();assert(s.classes.has('is-ready'));
});
test('notification links, reduced motion, warm resume and tap skip avoid playing or replay',()=>{
 const d=simulate({search:'?notice=hello'});assert(d.classes.has('is-skipped'));assert.equal(d.played(),0);
 const r=simulate({reduced:true});r.finish();assert.equal(r.played(),0);assert(r.classes.has('is-ready'));
 const w=simulate();w.events.pageshow({persisted:true});assert(w.classes.has('is-skipped'));
 const tap=simulate();tap.splashEvents.click();assert(tap.classes.has('is-skipped'));
});
test('cached MP4 supports iOS byte ranges, suffixes and rejects invalid ranges',async()=>{
 const c={self:{addEventListener(){}},importScripts(){},caches:{match:async()=>new Response(Uint8Array.from([1,2,3,4,5]),{headers:{'Content-Type':'video/mp4'}})},Response,URL};
 runInNewContext(sw,c);
 const res=await c.introVideoResponse(new Request('https://example.test/splash/tribun-intro.mp4',{headers:{range:'bytes=0-1'}}));
 assert.equal(res.status,206);assert.equal(res.headers.get('content-range'),'bytes 0-1/5');assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[1,2]);
 const suffix=await c.introVideoResponse(new Request('https://example.test/splash/tribun-intro.mp4',{headers:{range:'bytes=-2'}}));assert.equal(suffix.status,206);assert.equal(suffix.headers.get('content-range'),'bytes 3-4/5');
 const invalid=await c.introVideoResponse(new Request('https://example.test/splash/tribun-intro.mp4',{headers:{range:'bytes=6-9'}}));assert.equal(invalid.status,416);
});

test('cold standalone ordinary routes go home, explicit notice/match/QR routes survive, slow network skips video',()=>{
 const admin=simulate({installed:true,hash:'#admin'});assert.deepEqual(admin.changes,['/']);
 const fan=simulate({installed:true,hash:'#matches'});assert.deepEqual(fan.changes,['/']);
 for(const hash of ['#notifications/hello','#matches/fixture-1','#polls/stamp/xyz','#room=test'])assert.equal(simulate({installed:true,hash}).changes.length,0);
 assert.equal(simulate({installed:false,hash:'#admin'}).changes.length,0);
 const slow=simulate({installed:true,network:'3g'});assert(slow.classes.has('is-skipped'));assert.equal(slow.played(),0);
});
