import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import handler,{scripts,istanbulDay,periodDays} from '../api/sponsor.js';
import {createSponsorTracker,sponsorAnalyticsView} from '../public/sponsor-centre.js';
const SITE='kayaliogluspor.test',ORIGIN='https://'+SITE;
const hash=s=>createHash('sha256').update(s).digest('hex');
const session='a'.repeat(64),sessionKey='kayaliogluspor:session:'+hash(session);
const content='kayaliogluspor:content:v1';
const rows=[{id:'sponsor-1',name:'Sponsor Bir',website:'https://example.org/store'},{id:'sponsor-2',name:'Sponsor İki',website:''}];
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function mockRedis(){
 const strings=new Map(),hashes=new Map(),expires=new Map();let commands=[];
 const valid=k=>{if(expires.has(k)&&expires.get(k)<=Date.now()){strings.delete(k);hashes.delete(k);expires.delete(k)}return true};
 const get=k=>{valid(k);return strings.get(k)??null};
 const put=(k,v,ttl)=>{strings.set(k,String(v));if(ttl)expires.set(k,Date.now()+Number(ttl)*1000);else expires.delete(k)};
 const hget=k=>{valid(k);return hashes.get(k)||new Map()};
 const expire=(k,ttl)=>expires.set(k,Date.now()+Number(ttl)*1000);
 function record(keys,a){
  const [club,nonce,rate,day,started,globalMinute,globalDay]=keys,[id,event,now,maxMinute,maxDay,dedupLife,minuteLife,dayLife,globalMinuteMax,globalDayMax]=a;
  const found=JSON.parse(get(club)||'{}').sponsors?.filter(s=>s.id===id)||[];
  if(found.length!==1||event==='click'&&!/^https:\/\/[^\s]+$/.test(found[0].website||''))return -1;
  if(get(nonce)!==null)return 2;
  const field=id+':'+event,map=hget(day);
  if(Number(map.get(field)||0)>=Number(maxDay)||Number(get(rate)||0)>=Number(maxMinute)||Number(get(globalMinute)||0)>=Number(globalMinuteMax)||Number(get(globalDay)||0)>=Number(globalDayMax))return 0;
  put(nonce,'1',dedupLife);
  const n=Number(get(rate)||0)+1;if(n===1)put(rate,n,minuteLife);else strings.set(rate,String(n));
  for(const [k,life] of [[globalMinute,minuteLife],[globalDay,dedupLife]]){const n=Number(get(k)||0)+1;if(n===1)put(k,n,life);else strings.set(k,String(n));}
  map.set(field,Number(map.get(field)||0)+1);hashes.set(day,map);expire(day,dayLife);
  if(get(started)===null)put(started,now);expire(started,dayLife);return 1;
 }
 function stats(keys){
  const [admin,club,started,...days]=keys;if(!get(admin))return '';
  const source=JSON.parse(get(club)||'{}').sponsors||[],out=[];
  for(const s of source){if(out.some(r=>r.id===s.id))continue;out.push({id:s.id,name:s.name,impressions:0,clicks:0})}
  for(const day of days)for(const [field,n] of hget(day)){const [id,event]=field.split(':');const r=out.find(x=>x.id===id);if(r&&event==='impression')r.impressions+=n;if(r&&event==='click')r.clicks+=n}
  return JSON.stringify({rows:out,trackingStartedAt:get(started)});
 }
 async function fetcher(url,o){
  assert.equal(url,'https://redis.example.invalid');assert.equal(o.method,'POST');
  const [cmd,code,num,...rest]=JSON.parse(o.body);assert.equal(cmd,'EVAL');
  const keys=rest.slice(0,num),args=rest.slice(num);commands.push({code,keys,args});
  const result=code===scripts.record?record(keys,args):code===scripts.stats?stats(keys):null;
  assert.notEqual(result,null);return {ok:true,json:async()=>({result})};
 }
 return {fetcher,commands,strings,hashes,expires,get,put,hget};
}
function request({method='POST',body={},query={},cookie='',origin=ORIGIN,ctype='application/json',site='same-origin'}={}){
 const req={method,body,query,headers:{cookie,origin,host:SITE,'sec-fetch-site':site,'content-type':ctype,'x-real-ip':'203.0.113.9','user-agent':'private-test-browser','referer':'https://test.example/private-token'}};
 const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(body){this.body=body;return this}};
 return handler(req,res).then(()=>res);
}
const event=(n,event='impression',sponsorId='sponsor-1',extra={})=>request({body:{sponsorId,event,eventId:uid(n),...extra}});
const get=(days='30',cookie='ks_session='+session)=>request({method:'GET',query:{days},cookie});
async function harness(fn){
 const mock=mockRedis(),realFetch=global.fetch,realNow=Date.now,env={...process.env};
 process.env.UPSTASH_REDIS_REST_URL='https://redis.example.invalid';process.env.UPSTASH_REDIS_REST_TOKEN='mock-token';
 global.fetch=mock.fetcher;let now=Date.parse('2026-12-25T20:59:00Z');Date.now=()=>now;
 mock.put(content,JSON.stringify({sponsors:rows}));mock.put(sessionKey,'1');
 try{await fn(mock,v=>now=v)}finally{global.fetch=realFetch;Date.now=realNow;for(const k of ['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'])if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k]}
}
test('Istanbul calendar periods use server time, including midnight rollover',()=>{
 assert.equal(istanbulDay(Date.parse('2026-12-25T20:59:59Z')),'2026-12-25');
 assert.equal(istanbulDay(Date.parse('2026-12-25T21:00:00Z')),'2026-12-26');
 assert.deepEqual(periodDays(3,Date.parse('2027-01-01T00:00:00Z')),['2026-12-30','2026-12-31','2027-01-01']);
});
test('anonymous aggregate counters, retry dedup, valid sponsor/website, admin authorization, no PII',async()=>harness(async(mock,change)=>{
 assert.equal((await get('30','')).code,401);
 assert.equal((await get('30','ks_session='+'b'.repeat(64))).code,401);
 assert.equal((await get('7')).body.trackingStartedAt,null);
 let r=await event(1);assert.equal(r.code,200);assert.equal(r.body.duplicate,false);
 r=await event(1);assert.equal(r.code,200);assert.equal(r.body.duplicate,true);
 assert.equal((await event(2)).code,200);
 assert.equal((await event(3,'click')).code,200);
 assert.equal((await event(3,'click')).body.duplicate,true);
 assert.equal((await event(4,'click','sponsor-2')).code,404);
 assert.equal((await event(5,'impression','unknown')).code,404);
 assert.equal((await event(6,'impression','sponsor-1',{memberId:'private'})).code,400);
 assert.equal((await request({body:{sponsorId:'sponsor-1',event:'impression',eventId:uid(7)},origin:'https://cross.example'})).code,403);
 assert.equal((await request({body:{sponsorId:'sponsor-1',event:'impression',eventId:uid(7)},ctype:'text/plain'})).code,400);
 assert.equal((await get('365')).code,400);
 change(Date.parse('2026-12-25T21:00:00Z'));
 assert.equal((await event(8)).code,200);
 r=await get('7');assert.equal(r.code,200);assert.equal(r.body.from,'2026-12-20');assert.equal(r.body.to,'2026-12-26');assert.equal(r.body.retentionDays,90);
 assert.equal(r.body.trackingStartedAt,'2026-12-25T20:59:00.000Z');
 assert.deepEqual(r.body.rows,[{id:'sponsor-1',name:'Sponsor Bir',impressions:3,clicks:1},{id:'sponsor-2',name:'Sponsor İki',impressions:0,clicks:0}]);
 const measurementCommands=mock.commands.filter(c=>c.code===scripts.record);
 const serialized=JSON.stringify(measurementCommands);
 for(const forbidden of ['203.0.113.9','private-test-browser','private-token',sessionKey,uid(1)])assert.ok(!serialized.includes(forbidden));
 const persisted=[...mock.strings.entries(),...mock.hashes.entries()].filter(([k])=>k.startsWith('ks:sponsor:'));
 assert.ok(persisted.every(([k])=>mock.expires.has(k)));
 assert.ok(persisted.every(([k,v])=>!String(k).includes('203.0.113.9')&&!String(v).includes('private-test-browser')));
}));
test('rate cap permits 400 shared-IP viewers, protects counters beyond cap, and ignores removed sponsors',async()=>harness(async(mock)=>{
 for(let i=1;i<=400;i++)assert.equal((await event(i)).code,200);
 let r=await get('7');assert.equal(r.body.rows[0].impressions,400);
 const minute='ks:sponsor:rate:sponsor-1:impression:'+Math.floor(Date.now()/60000);
 mock.put(minute,'1000',120);
 assert.equal((await event(401)).code,429);
 r=await get('7');assert.equal(r.body.rows[0].impressions,400);
 mock.put('ks:sponsor:global-day:'+istanbulDay(), '30000',172800);
 assert.equal((await event(405,'impression','sponsor-2')).code,429);
 mock.put(content,JSON.stringify({sponsors:[rows[1]]}));
 assert.equal((await event(402)).code,404);
 r=await get('7');assert.deepEqual(r.body.rows,[{id:'sponsor-2',name:'Sponsor İki',impressions:0,clicks:0}]);
 mock.put(content,JSON.stringify({sponsors:[rows[0],rows[0]]}));
 assert.equal((await event(403)).code,404);
}));
test('90-day expiry does not fabricate historical counts',async()=>harness(async(mock,change)=>{
 assert.equal((await event(1)).code,200);
 change(Date.now()+91*86400000);
 const r=await get('90');assert.equal(r.body.trackingStartedAt,null);assert.equal(r.body.rows[0].impressions,0);
}));
function clientHarness({storage,now=Date.parse('2026-12-25T14:00:00Z'),failFirst=false}={}){
 let clock=now,next=0,serial=0,observed,failed=false;
 const timers=new Map(),requests=[],s=storage||new Map(),listeners={};
 const document={visibilityState:'visible',body:null,addEventListener:(k,v)=>listeners[k]=v,removeEventListener:k=>delete listeners[k]};
 class Observer{constructor(cb,opts){this.cb=cb;this.opts=opts;observed=this}observe(){}unobserve(){}}
 class Card{constructor(website){this.isConnected=true;this.listeners={};this.link={href:website};this.link.closest=()=>this.link;}addEventListener(k,v){this.listeners[k]=v}contains(link){return link===this.link}}
 const timer=(fn,ms)=>{timers.set(++next,{fn,at:clock+ms});return next};
 const tracker=createSponsorTracker({document,IntersectionObserver:Observer,MutationObserver:null,storage:{getItem:k=>s.get(k)||null,setItem:(k,v)=>s.set(k,v)},crypto:{randomUUID:()=>uid(++serial)},now:()=>clock,setTimeout:timer,clearTimeout:id=>timers.delete(id),fetcher:async(url,o)=>{requests.push({url,...o,body:JSON.parse(o.body)});if(failFirst&&!failed){failed=true;throw Error('offline')}return {ok:true}}});
 const sponsor={id:'sponsor-1',website:'https://example.org/store'};
 const mk=()=>tracker.instrument(new Card(sponsor.website),sponsor);
 const see=(card,ratio)=>observed.cb([{target:card,isIntersecting:ratio>0,intersectionRatio:ratio}]);
 const step=async ms=>{clock+=ms;for(const [k,v] of timers)if(v.at<=clock){timers.delete(k);v.fn()}await Promise.resolve();await Promise.resolve();};
 const hide=()=>{document.visibilityState='hidden';listeners.visibilitychange?.()};
 const show=()=>{document.visibilityState='visible';listeners.visibilitychange?.()};
 const click=(card,{trusted=true,target=card.link,type='click',button=0,prevented=false}={})=>card.listeners[type]({type,target,isTrusted:trusted,button,defaultPrevented:prevented});
 return {tracker,mk,see,step,hide,show,click,requests,storage:s,clock:()=>clock};
}
test('real foreground visibility >=50% for 1s, dedup per tab/day across rerenders, no identifiers',async()=>{
 const h=clientHarness(),a=h.mk();
 h.see(a,.49);await h.step(1100);assert.equal(h.requests.length,0);
 h.see(a,.5);await h.step(900);h.hide();await h.step(500);assert.equal(h.requests.length,0);
 h.show();await h.step(1000);assert.equal(h.requests.length,1);
 const req=h.requests[0];assert.equal(req.url,'/api/sponsor');assert.equal(req.credentials,'omit');assert.equal(req.referrerPolicy,'no-referrer');assert.equal(req.keepalive,true);
 assert.deepEqual(Object.keys(req.body).sort(),['event','eventId','sponsorId']);assert.equal(req.body.event,'impression');
 const b=h.mk();h.see(b,.9);await h.step(1200);assert.equal(h.requests.length,1);
 // Across a document reload with the same tab sessionStorage, still no duplicate.
 const newDocument=clientHarness({storage:h.storage,now:h.clock()}),c=newDocument.mk();
 newDocument.see(c,.9);await newDocument.step(1000);assert.equal(newDocument.requests.length,0);
 // Next Istanbul day permits one new impression after a fresh visibility cycle.
 await h.step(24*3600000);h.hide();h.show();await h.step(1000);assert.equal(h.requests.filter(r=>r.body.event==='impression').length,2);
});
test('failed visibility POST retries same individual nonce only on later view; only trusted sponsor link activation counted',async()=>{
 const h=clientHarness({failFirst:true}),a=h.mk();
 h.see(a,.9);await h.step(1000);assert.equal(h.requests.length,1);
 h.see(a,0);h.see(a,.9);await h.step(1000);assert.equal(h.requests.length,2);
 assert.equal(h.requests[0].body.eventId,h.requests[1].body.eventId);
 h.click(a,{trusted:false});h.click(a,{prevented:true});h.click(a,{target:{closest:()=>({href:'https://other.example/'})}});
 assert.equal(h.requests.length,2);
 h.click(a);h.click(a,{type:'auxclick',button:1});
 assert.equal(h.requests.length,4);assert.equal(h.requests[2].body.event,'click');assert.equal(h.requests[3].body.event,'click');
 assert.notEqual(h.requests[2].body.eventId,h.requests[3].body.eventId);
 assert.notEqual(h.requests[0].body.eventId,h.requests[2].body.eventId);
});
class El{constructor(tag,cls,...items){this.tag=tag;this.className=cls;this.children=items.flat();this.listeners={};this.value=tag==='select'?'30':''}append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x.flat()}setAttribute(k,v){this[k]=v}addEventListener(k,v){this.listeners[k]=v}}
function flatten(node){return node instanceof El?[node,...node.children.flatMap(flatten)]:[String(node)]}
test('admin view loads actual period on explicit refresh and labels measurements, not unique visitors or sales',async()=>{
 const calls=[],E=(...a)=>new El(...a),button=(label,fn)=>Object.assign(new El('button','',label),{click:fn});
 const section=sponsorAnalyticsView({E,button,sponsors:rows,fetcher:async(url,opt)=>{calls.push({url,opt});return {ok:true,json:async()=>({from:'2026-12-19',to:'2026-12-25',retentionDays:90,trackingStartedAt:'2026-12-25T12:00:00Z',rows:[{id:'sponsor-1',name:'Sponsor Bir',impressions:9,clicks:2}],method:'Anonim ölçüm'})}}});
 assert.equal(calls.length,0);
 const refresh=flatten(section).find(x=>x instanceof El&&x.tag==='button');
 await refresh.click();assert.equal(calls[0].url,'/api/sponsor?days=30');assert.equal(calls[0].opt.credentials,'same-origin');
 const rendered=flatten(section).filter(v=>typeof v==='string').join(' ');
 assert.match(rendered,/Kayıtlı gösterim/);assert.match(rendered,/Bağlantı tıklaması/);assert.match(rendered,/Sponsor Bir/);assert.match(rendered,/9/);assert.match(rendered,/satış anlamına gelmez/);
});
