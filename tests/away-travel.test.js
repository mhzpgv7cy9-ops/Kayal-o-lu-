import test from 'node:test';
import assert from 'node:assert/strict';
import {travelHandler,travelPlanKey,travelParticipant,travelParticipationKey,TRAVEL_WRITE,TRAVEL_CLEANUP,deleteTravelParticipation} from '../lib/away-travel-core.js';
import {scripts,keyHash} from '../lib/fan-engagement.js';
import {awayTravelMatches,awayTravelView,awayTravelAdmin} from '../public/away-travel.js';
const now=Date.parse('2026-12-25T16:00:00Z'),CONTENT='kayaliogluspor:content:v1',MATCH='fixture-2026-11';
const fixture={id:'stored-karabulut',home:'Karabulutspor',away:'Kayalıoğluspor',date:'2027-01-10T13:00',venue:'Kovalık',status:'scheduled',manual:'yes'};
const adminToken='a'.repeat(64),fanToken='b'.repeat(64),memberKey='ks:fan:account:'+keyHash('fake-account'),
 otherToken='c'.repeat(64),otherKey='ks:fan:account:'+keyHash('other-fake-account');
const admin='ks_session='+adminToken,fan='ks_fan='+fanToken,other='ks_fan='+otherToken;
const publish={action:'publish',match:MATCH,meetingPoint:'Akhisar halka açık meydan',meetingAt:'2027-01-10T11:00',transportNote:'Toplu ulaşım seçenekleri değerlendiriliyor.'};
function h(){
 let time=now,casConflict=false,fixtureChange=false;
 const kv=new Map(),sets=new Map(),ttls=new Map();
 const setup=()=>{
  kv.set('kayaliogluspor:session:'+keyHash(adminToken),'1');
  kv.set(memberKey,JSON.stringify({id:'private-member-id',passwordHash:'old',name:'private-name',phone:'05551234567'}));kv.set('ks:fan:session:'+keyHash(fanToken),memberKey);
  kv.set(otherKey,JSON.stringify({id:'other-private-id',passwordHash:'old'}));kv.set('ks:fan:session:'+keyHash(otherToken),otherKey);
  kv.set(CONTENT,JSON.stringify({matches:[fixture]}))
 };setup();
 const get=k=>kv.get(k)??null;
 const redis=async(cmd,...args)=>{
  if(cmd==='GET')return get(args[0]);
  if(cmd==='DEL'){for(const k of args){kv.delete(k);sets.delete(k);ttls.delete(k)}return 1;}
  if(cmd==='SMEMBERS')return [...(sets.get(args[0])||[])];
  if(cmd==='EVAL'){
   const [script,count,...tail]=args,keys=tail.slice(0,count),v=tail.slice(count);
   if(script===scripts.rate){const n=Number(get(keys[0])||0)+1;kv.set(keys[0],String(n));return n}
   if(script===TRAVEL_WRITE){
    if(casConflict){casConflict=false;return 0}
    const [plan,acc,session,content,index]=keys,[raw,next,mode,guard,ttl,cap]=v;
    if((get(plan)||'')!==raw)return 0;if(!get(acc)||mode==='fan-session'&&get(session)!==acc)return -1;
    if(mode==='fan-legacy'&&JSON.parse(get(acc)).passwordHash)return -1;
    if(fixtureChange){fixtureChange=false;kv.set(content,JSON.stringify({matches:[{...fixture,date:'2027-01-11T13:00'}]}))}
    if((get(content)||'')!==guard)return -2;
    if(mode.startsWith('fan-')){
     const entries=sets.get(index)||new Set();if(!entries.has(plan)&&entries.size>=Number(cap))return -3;
     entries.add(plan);sets.set(index,entries);ttls.set(index,Math.max(ttls.get(index)||0,Number(ttl)));
    }
    if(next){kv.set(plan,next);ttls.set(plan,Number(ttl))}else{kv.delete(plan);ttls.delete(plan)}return 1;
   }
   if(script===TRAVEL_CLEANUP){if(get(keys[1]))return -1;if((get(keys[0])||'')!==v[0])return 0;if(v[0])kv.set(keys[0],v[1]);return 1;}
  }
  throw Error('Unexpected command '+cmd);
 };
 const handler=travelHandler({redis,now:()=>time});
 async function call({method='GET',cookie='',match=MATCH,view,body,origin='https://ks.test'}={}){
  const req={method,query:{match,view},body,headers:{host:'ks.test',origin,cookie}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(v){this.body=v;return this}};
  await handler(req,res);return res;
 }
 const post=(body,cookie,options={})=>call({method:'POST',body,cookie,...options});
 return {call,post,kv,sets,ttls,redis,change:t=>time=t,conflict:()=>casConflict=true,fixtureChange:()=>fixtureChange=true};
}
test('no plan by default, authenticated admin publishes actual away fixture only, validates no fee/contact/private place',async()=>{
 const a=h();let r=await a.call();assert.equal(r.code,200);assert.equal(r.body.published,false);assert.deepEqual(r.body.counts,{yes:0,no:0});
 assert.equal((await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan)).code,409);
 assert.equal((await a.post(publish,fan)).code,401);assert.equal((await a.call({view:'admin'})).code,401);
 assert.equal((await a.post(publish,admin,{origin:'https://evil.test'})).code,403);
 for(const m of ['askf-fixture-2026-11','fixture-2026-12','fixture-2026-9'])assert.equal((await a.post({...publish,match:m},admin)).code,400);
 for(const patch of [{meetingPoint:'Ev adresi',transportNote:''},{transportNote:'0555 123 45 67'},{transportNote:'Ücret 150 TL'},{transportNote:'https://evil.test'},{meetingAt:'2027-01-08T11:00'},{meetingAt:'2027-01-10T13:00'}])
  assert.equal((await a.post({...publish,...patch},admin)).code,400,JSON.stringify(patch));
 r=await a.post(publish,admin);assert.equal(r.code,200);assert.equal(r.body.published,true);assert.equal(r.body.plan.meetingPoint,publish.meetingPoint);
 assert.equal(r.headers['Cache-Control'],'private, no-store');
 assert.ok(a.ttls.get(travelPlanKey(MATCH))<=90*86400);assert.equal(a.ttls.get(travelPlanKey(MATCH)),Math.ceil((Date.parse(fixture.date+'+03:00')+2*86400000-now)/1000));
 assert.equal((await a.call({match:'stored-karabulut'})).body.published,true);
});
test('member is one RSVP changeable once per canonical match; public sees only aggregates; expired session closed',async()=>{
 const a=h();await a.post(publish,admin);
 assert.equal((await a.post({action:'rsvp',match:MATCH,choice:'yes'},'')).code,401);
 a.conflict();let r=await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan);assert.equal(r.code,200);assert.equal(r.body.myResponse,'yes');
 r=await a.post({action:'rsvp',match:'stored-karabulut',choice:'yes'},fan);assert.deepEqual(r.body.counts,{yes:1,no:0});
 r=await a.post({action:'rsvp',match:MATCH,choice:'no'},fan);assert.deepEqual(r.body.counts,{yes:0,no:1});
 r=await a.post({action:'rsvp',match:MATCH,choice:'yes'},other);assert.deepEqual(r.body.counts,{yes:1,no:1});
 r=await a.call();assert.equal(r.body.myResponse,null);assert.equal(r.body.member,false);assert.deepEqual(r.body.counts,{yes:1,no:1});
 const json=JSON.stringify(r.body);assert.doesNotMatch(json,/private-member-id|private-name|05551234567|rsvps|ks:fan|digest/);
 assert.ok(!json.includes(travelParticipant({key:memberKey})));
 assert.equal((await a.call({cookie:fan})).body.myResponse,'no');
 a.kv.delete('ks:fan:session:'+keyHash(fanToken));assert.equal((await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan)).code,401);
});
test('plan changes reset intent and unpublish stops all RSVPs; fixture race / reschedule fails closed',async()=>{
 const a=h();await a.post(publish,admin);await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan);
 assert.deepEqual((await a.post(publish,admin)).body.counts,{yes:1,no:0});
 let r=await a.post({...publish,meetingAt:'2027-01-10T10:30'},admin);assert.deepEqual(r.body.counts,{yes:0,no:0});
 await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan);r=await a.post({action:'unpublish',match:MATCH},admin);assert.equal(r.body.published,false);
 assert.equal((await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan)).code,409);
 await a.post(publish,admin);a.fixtureChange();assert.equal((await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan)).code,409);
 r=await a.call();assert.equal(r.body.published,false);assert.deepEqual(r.body.counts,{yes:0,no:0});
});
test('RSVP closes at meeting time; deletion helper removes own digest only with original TTL',async()=>{
 const a=h();await a.post(publish,admin);await a.post({action:'rsvp',match:MATCH,choice:'yes'},fan);await a.post({action:'rsvp',match:MATCH,choice:'no'},other);
 const auth={key:memberKey},idx=travelParticipationKey(auth),planKey=travelPlanKey(MATCH),ttl=a.ttls.get(planKey);
 assert.ok(a.sets.get(idx).has(planKey));await assert.rejects(deleteTravelParticipation({redis:a.redis,auth}),/existing account/);
 a.kv.delete(memberKey);await deleteTravelParticipation({redis:a.redis,auth});
 assert.equal(a.sets.has(idx),false);assert.deepEqual(JSON.parse(a.kv.get(planKey)).rsvps,{[travelParticipant({key:otherKey})]:'no'});assert.equal(a.ttls.get(planKey),ttl);
 a.change(Date.parse('2027-01-10T11:05:00+03:00'));assert.equal((await a.post({action:'rsvp',match:MATCH,choice:'yes'},other)).code,409);
});
test('view integration selects away only; actual published plan, no name/contact, response card',async()=>{
 const create=(tag,cls,...kids)=>({tag,cls,children:kids.flat().filter(x=>x!==null&&x!==undefined),isConnected:true,setAttribute(){},append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},addEventListener(){},textContent:''});
 const button=(label,fn,cls='')=>({tag:'button',label,fn,cls,setAttribute(){}});
 const a=h();await a.post(publish,admin);
 const fetcher=async(url,opts)=>{
  const u=new URL(url,'https://ks.test'),body=opts.body?JSON.parse(opts.body):undefined;
  const r=await a.call({method:opts.method||'GET',cookie:fan,match:u.searchParams.get('match')||MATCH,body});
  return {ok:r.code===200,json:async()=>r.body};
 };
 const rows=[fixture,{...fixture,id:'home',home:'Kayalıoğluspor',away:'Karakurt Gençlikspor'}];
 assert.equal(awayTravelMatches(rows,now).length,1);
 const view=awayTravelView({E:create,button,link:()=>null,matches:rows,member:null,onMembership:()=>{},fetcher,now:()=>now});
 await new Promise(r=>setTimeout(r,0));
 assert.match(JSON.stringify(view),/Akhisar halka açık meydan/);
 assert.match(JSON.stringify(view),/yer garantisi değildir/);
 assert.doesNotMatch(JSON.stringify(view),/private-member-id|05551234567/);
 const walk=n=>[n,...(n?.children||[]).flatMap(walk)];
 const yes=walk(view).find(x=>x?.label==='Katılmayı düşünüyorum');assert.ok(yes);await yes.fn();
 await new Promise(r=>setTimeout(r,0));assert.match(JSON.stringify(view),/Yanıtınız: Katılmayı düşünüyorum/);
 const adminFetcher=async(url,opts)=>{const u=new URL(url,'https://ks.test');const r=await a.call({method:opts.method||'GET',cookie:admin,match:u.searchParams.get('match')||MATCH,view:u.searchParams.get('view'),body:opts.body?JSON.parse(opts.body):undefined});return {ok:r.code===200,json:async()=>r.body}};
 const editor=awayTravelAdmin({E:create,button,matches:rows,fetcher:adminFetcher,now:()=>now,confirmAction:()=>true});
 await new Promise(r=>setTimeout(r,0));assert.match(JSON.stringify(editor),/Planı güncelle ve yayımla/);
 const unpublish=walk(editor).find(x=>x?.label==='Yayından kaldır');assert.ok(unpublish);await unpublish.fn();
 await new Promise(r=>setTimeout(r,0));assert.match(JSON.stringify(editor),/Plan yayımlanmadı/);
});
