import test from 'node:test';
import assert from 'node:assert/strict';
import {getInstallStats,recordInstall,prefix,RECORD,istanbulDay} from '../lib/install-stats.js';
import {createInstallTracker,installationPlatform} from '../public/install-stats.js';
import handler from '../api/push.js';
const now=Date.parse('2026-12-26T21:05:00Z'),id='b9490685-0990-4e9e-a8cc-95b118d7dfb9';
function db(){
 const sets=new Map(),state=new Map([['ks:push:subs',5]]);
 return {sets,state,redis:async(op,...args)=>{
  if(op==='EVAL'){assert.equal(args[0],RECORD);assert.equal(args[1],5);for(const key of args.slice(2,5)){if(!sets.has(key))sets.set(key,new Set());sets.get(key).add(args[7])}if(!state.has(args[5]))state.set(args[5],args[8]);return 1}
  if(op==='PFCOUNT')return sets.get(args[0])?.size||0;
  if(op==='GET'||op==='HLEN')return state.get(args[0])??null;
  throw Error(op);
 }};
}
test('deduplicates repeated installations, groups platforms, counts today in Turkish time',async()=>{
 const d=db();assert.equal(istanbulDay(now),'2026-12-27');
 await recordInstall(d.redis,{installationId:id,platform:'ios'},now);
 await recordInstall(d.redis,{installationId:id,platform:'ios'},now);
 await recordInstall(d.redis,{installationId:'c9490685-0990-4e9e-a8cc-95b118d7dfb9',platform:'android'},now);
 const stats=await getInstallStats(d.redis,now);
 assert.equal(stats.total,2);assert.equal(stats.activeToday,2);assert.deepEqual(stats.platforms,{ios:1,android:1,other:0});assert.equal(stats.pushSubscriptions,5);assert.equal(stats.firstDay,'2026-12-27');
 assert(!JSON.stringify([...d.sets.values()].map(s=>[...s])).includes(id));
});
test('validates payload, rejects unknown platforms and invalid identifiers',async()=>{
 const d=db();
 for(const input of [{installationId:[id],platform:'ios'},{installationId:'user@example.org',platform:'ios'},{installationId:id,platform:'linux'},{installationId:id}])assert.equal((await recordInstall(d.redis,input,now)).status,400);
 assert.equal(d.sets.size,0);
});
test('installed app must opt in; one write per local day, no credentials or personal metadata',async()=>{
 let installed=false,visible='visible',time=now;const m=new Map(),requests=[];
 const storage={getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)};
 const tracker=createInstallTracker({win:{matchMedia:q=>({matches:q.includes('standalone')&&installed})},doc:{get visibilityState(){return visible}},nav:{userAgent:'iPhone',onLine:true},storage,cryptoObject:{randomUUID:()=>id},now:()=>time,fetcher:async(u,o)=>{requests.push({u,o});return {ok:true}}});
 assert.equal(await tracker.record(),false);installed=true;assert.equal(await tracker.record(),false);
 tracker.choose(true);await new Promise(r=>setImmediate(r));assert.equal(requests.length,1);assert.equal(requests[0].o.credentials,'omit');assert.deepEqual(JSON.parse(requests[0].o.body),{action:'recordInstall',installationId:id,platform:'ios'});
 assert.equal(await tracker.record(),false);time+=86400000;visible='hidden';assert.equal(await tracker.record(),false);visible='visible';assert.equal(await tracker.record(),true);
 tracker.choose(false);time+=86400000;assert.equal(await tracker.record(),false);assert.equal(requests.length,2);
});
test('iPad desktop-mode and other platforms classify correctly',()=>{
 assert.equal(installationPlatform({userAgent:'Macintosh',maxTouchPoints:5}), 'ios');assert.equal(installationPlatform({userAgent:'Android',maxTouchPoints:2}),'android');assert.equal(installationPlatform({userAgent:'Windows',maxTouchPoints:0}),'other');
});
test('statistics blocked without authenticated administrator and cross-origin writes rejected',async()=>{
 async function req(req){const res={setHeader(){},status(c){this.code=c;return this},json(v){this.body=v;return this}};await handler(req,res);return res}
 const r=await req({method:'GET',query:{installStats:'1'},headers:{host:'ks.test'}});assert.equal(r.code,401);
 const p=await req({method:'POST',query:{},headers:{host:'ks.test',origin:'https://evil.example'},body:{action:'recordInstall',installationId:id,platform:'ios'}});assert.equal(p.code,403);
});
