import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const source=readFileSync(new URL('../public/splash.js',import.meta.url),'utf8');
const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
function simulate({search='',hash='',reduced=false}={}){
 const classes=new Set(),timers=[],events={};let time=0;
 const context={document:{getElementById:()=>({classList:{add:c=>classes.add(c)}})},window:{matchMedia:()=>({matches:reduced}),addEventListener:(n,f)=>events[n]=f},performance:{now:()=>time},location:{search,hash},URLSearchParams,setTimeout:(f,t)=>timers.push({f,t})};
 runInNewContext(source,context);return {classes,timers,events,finish:context.window.KSSplash.finish,advance:t=>{time=t}};
}
test('launch assets exist at exact iOS native dimensions and shell caches animated assets',()=>{
 for(const m of html.matchAll(/apple-touch-startup-image" href="\/splash\/launch-(\d+)x(\d+)\.png"/g)){
  const image=readFileSync(new URL('../public/splash/launch-'+m[1]+'x'+m[2]+'.png',import.meta.url));
  assert.equal(image.readUInt32BE(16),Number(m[1])); assert.equal(image.readUInt32BE(20),Number(m[2]));
 }
 assert.equal([...html.matchAll(/rel="apple-touch-startup-image"/g)].length,10);
 assert.match(html,/id="club-splash" aria-hidden="true"/);
 assert.match(sw,/\/splash\.css\?v=138/);assert.match(sw,/\/splash\.js\?v=138/);
});
test('normal opening animates briefly; slow loading never blocks indefinitely',()=>{
 const x=simulate();x.finish();assert.equal(x.timers[1].t,630);x.timers[1].f();assert(x.classes.has('is-ready'));
 const slow=simulate();slow.advance(1900);slow.timers[0].f();assert.equal(slow.timers[1].t,0);
});
test('notification links skip intro, reduced motion and warm resumes do not wait',()=>{
 const x=simulate({search:'?notice=hello'});assert(x.classes.has('is-skipped'));
 const r=simulate({reduced:true});r.finish();assert.equal(r.timers[1].t,0);
 const warm=simulate();warm.events.pageshow({persisted:true});assert(warm.classes.has('is-skipped'));
});
