import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/fan.js';
import {fixtureIndex,predictionPoints,stampWindow,createStampCode,scripts,prefix,keyHash,stateKey} from '../lib/fan-engagement.js';
import {fallbackFixtures} from '../lib/fan-fixtures.js';

const HOST='kayaliogluspor.test',ORIGIN='https://'+HOST;
const adminToken='a'.repeat(64),adminKey='kayaliogluspor:session:'+keyHash(adminToken);
const scheduled={...fallbackFixtures.find(m=>m.id==='fixture-2026-11'),id:'saved-karabulut',manual:'yes'};
const oldId='fixture-2026-11';
const appDay=Date.parse('2027-01-10T12:30:00+03:00');
const before=Date.parse('2027-01-09T13:00:00+03:00');
// Mock HTTP transport to Redis only. EVAL dispatch deliberately implements the exact
// contract of the scripts, including atomic CAS, session/code guards, NX and deletion.
// No real storage, external service, notification or user is contacted.
function mockRedis(){
 const kv=new Map(),sets=new Map(),expires=new Map();
 let conflictOnce=false,rotateGuardOnce=false,changeFixtureOnce=false;
 const get=k=>{if(expires.has(k)&&expires.get(k)<=Date.now()){kv.delete(k);sets.delete(k);expires.delete(k)}return kv.get(k)??null};
 const del=k=>{const n=Number(kv.delete(k)||sets.delete(k));expires.delete(k);return n};
 const put=(k,v,ttl)=>{kv.set(k,String(v));if(ttl)expires.set(k,Date.now()+Number(ttl)*1000);else expires.delete(k)};
 function evaluate(code,keys,args){
  if(code===scripts.rate){const n=Number(get(keys[0])||0)+1;if(n===1)put(keys[0],n,args[0]);else kv.set(keys[0],String(n));return n;}
  if(code===scripts.authProfile){
   const owner=get(keys[0]);if(owner&&owner!==keys[1])return 0;if(args[1]==='existing'&&!get(keys[1]))return -1;
   if(args[2]==='fan-session'&&get(keys[2])!==keys[1])return -1;
   if(keys[3]!==keys[0]&&get(keys[3])===keys[1])del(keys[3]);put(keys[0],keys[1]);put(keys[1],args[0]);return 1;
  }
  if(code===scripts.stamp){if(!get(keys[0]))return 0;if((get(keys[2])||'')!==args[2])return -1;put(keys[1],args[0],args[1]);return 1}
  if(code===scripts.state){
   if(conflictOnce){conflictOnce=false;return 0}
   const [state,account,session,guard,index,user,fixture,...extra]=keys;
   const [raw,next,mode,guardRaw,op,value,fixtureRaw,checkFixture,travelIndex,travelDigest,inboxIndex,inboxDigest]=args;
   if((get(state)||'')!==raw)return 0;
   if(!get(account)||mode==='fan-session'&&get(session)!==account)return -1;
   if(rotateGuardOnce&&guardRaw){rotateGuardOnce=false;put(guard,'rotated',1200);}
   if(guardRaw&&(get(guard)||'')!==guardRaw)return -3;
   if(changeFixtureOnce&&checkFixture==='1'){changeFixtureOnce=false;put(fixture,JSON.stringify({matches:[{...scheduled,status:'finished',homeScore:1,awayScore:0}]}));}
   if(checkFixture==='1'&&(get(fixture)||'')!==fixtureRaw)return -4;
   if(op==='dedup'){
    if(extra.some(k=>get(k)!==null))return -2;
    put(extra[0],value);if(!sets.has(index))sets.set(index,new Set());sets.get(index).add(extra[0]);
   }
   if(op==='delete'){
    const changes=[];
    if(travelIndex){
     if(!/^[a-f0-9]{64}$/.test(travelDigest)||travelIndex!=='ks:travel:participation:'+travelDigest)return -5;
     const keys=[...(sets.get(travelIndex)||[])];if(keys.length>32)return -5;
     for(const k of keys){
      if(!/^ks:travel:plan:[a-f0-9]{64}$/.test(k))return -5;
      const raw=get(k);if(raw===null)continue;
      let plan;try{plan=JSON.parse(raw)}catch{return -5}
      if(!plan||plan.version!==1||!plan.rsvps||typeof plan.rsvps!=='object')return -5;
      if(Object.hasOwn(plan.rsvps,travelDigest)){delete plan.rsvps[travelDigest];changes.push([k,JSON.stringify(plan)])}
     }
    }
    const inboxKeys=[...(sets.get(inboxIndex)||[])];
    if(inboxIndex){
     if(!/^[a-f0-9]{64}$/.test(inboxDigest)||inboxIndex!=='ks:inbox:member:'+inboxDigest||inboxKeys.length>20)return -5;
     for(const k of inboxKeys){const i=k.slice(-24);if(!/^[a-f0-9]{24}$/.test(i)||k!=='ks:inbox:thread:'+inboxDigest+':'+i)return -5;const lookup=get('ks:inbox:lookup:'+i);if(lookup&&lookup!==k)return -5}
    }
    for(const k of inboxKeys){const i=k.slice(-24);del(k);del('ks:inbox:summary:'+inboxDigest+':'+i);del('ks:inbox:lookup:'+i);sets.get('ks:inbox:threads')?.delete(k)}
    if(inboxIndex){del(inboxIndex);del('ks:inbox:rate:new:'+inboxDigest);del('ks:inbox:rate:reply:'+inboxDigest)}
    for(const [k,v] of changes)kv.set(k,v); // KEEPTTL
    if(travelIndex)del(travelIndex);
    for(const k of sets.get(index)||[])del(k);for(const k of extra)del(k);
    del(index);if(get(user)===account)del(user);del(account);if(mode==='fan-session')del(session);
   }
   put(state,next);return 1;
  }
  if(code.includes("redis.call('SET',KEYS[2],KEYS[1],'EX',2592000)")){
   if(!get(keys[0]))return 0;put(keys[1],keys[0],2592000);return 1;
  }
  throw Error('Unexpected Lua script');
 }
 async function fetcher(url,o){
  assert.equal(url,'https://redis.example.invalid');assert.equal(o.method,'POST');
  const [cmd,...args]=JSON.parse(o.body);let result;
  if(cmd==='GET')result=get(args[0]);
  else if(cmd==='SET'){if(args.includes('NX')&&get(args[0])!==null)result=null;else{put(args[0],args[1],args[2]==='EX'?args[3]:null);result='OK'}}
  else if(cmd==='MGET')result=args.map(get);
  else if(cmd==='DEL')result=args.reduce((n,k)=>n+del(k),0);
  else if(cmd==='EVAL'){const [script,n,...rest]=args;result=evaluate(script,rest.slice(0,n),rest.slice(n))}
  else if(cmd==='SCAN'){
   const pattern=String(args[2]).replace(/[.+?^$\{\}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*');
   result=['0',[...kv.keys(),...sets.keys()].filter(k=>new RegExp('^'+pattern+'$').test(k)&&get(k)!==null)];
  }
  else throw Error('Unexpected Redis command '+cmd);
  return {ok:true,json:async()=>({result})};
 }
 return {fetcher,kv,sets,expires,get,put,del,conflict:()=>conflictOnce=true,rotate:()=>rotateGuardOnce=true,changeFixture:()=>changeFixtureOnce=true};
}
function request({method='POST',body={},query={},cookie='',origin=ORIGIN,ip='203.0.113.3'}={}){
 const req={method,body,query,headers:{cookie,origin,host:HOST,'x-real-ip':ip}};
 const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(body){this.body=body;return this}};
 return handler(req,res).then(()=>res);
}
const get=(query,cookie)=>request({method:'GET',query,cookie});
const post=(body,cookie,extra)=>request({body,cookie,...extra});
const cookieOf=r=>r.headers['Set-Cookie']?.split(';')[0]||'';
const userDetails=(name,n)=>({action:'join',name,fullName:'Özel İsim '+n,email:'private'+n+'@example.org',phone:'0555123456'+n,password:'not-real-password-123'});
const admin='ks_session='+adminToken;
function fixtureResult(m,home,away){return {...m,status:'finished',homeScore:home,awayScore:away}}
async function harness(fn){
 const mock=mockRedis(),realFetch=global.fetch,realNow=Date.now,env={...process.env};
 process.env.UPSTASH_REDIS_REST_URL='https://redis.example.invalid';process.env.UPSTASH_REDIS_REST_TOKEN='mock-token';
 global.fetch=mock.fetcher;let now=before;Date.now=()=>now;
 const change=value=>now=value;
 const setContent=(matches,players=[])=>mock.put('kayaliogluspor:content:v1',JSON.stringify({matches,players}));
 mock.put(adminKey,'1');setContent([scheduled]);
 try{await fn({mock,change,setContent})}finally{
  global.fetch=realFetch;Date.now=realNow;
  for(const k of ['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN']){if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k]}
 }
}
test('fixture resolver uses stable canonical ID, rejects duplicate saved fixtures and unsupported IDs',()=>{
 const idx=fixtureIndex([scheduled],fallbackFixtures);
 assert.equal(idx.byId.get('saved-karabulut').canonicalId,oldId);
 assert.equal(idx.byId.get(oldId).id,'saved-karabulut');
 assert.equal(idx.byId.get('askf-fixture-2026-11'),undefined);
 const dup=fixtureIndex([scheduled,{...scheduled,id:'duplicate'}],fallbackFixtures);
 assert.equal(dup.byId.get('saved-karabulut'),undefined);assert.equal(dup.byId.get(oldId),undefined);
 const idDup=fixtureIndex([scheduled,{...scheduled,home:'Karakurt Gençlikspor'}],fallbackFixtures);
 assert.equal(idDup.byId.get('saved-karabulut'),undefined);
 const invalid=fixtureIndex([{...scheduled,date:'broken'}],fallbackFixtures);
 assert.equal(invalid.byId.get(oldId),undefined);
 assert.equal(predictionPoints({home:1,away:0},fixtureResult(scheduled,1,0)),3);
 assert.equal(predictionPoints({home:2,away:0},fixtureResult(scheduled,1,0)),1);
 assert.equal(predictionPoints({home:0,away:0},fixtureResult(scheduled,1,0)),0);
 assert.equal(predictionPoints({home:0,away:0},scheduled),null);
 assert.ok(stampWindow(scheduled,appDay));assert.ok(!stampWindow(scheduled,before));
 for(let i=0;i<30;i++)assert.match(createStampCode(),/^[A-HJ-NP-Z2-9]{8}$/);
});
test('old membership flow, private data separation, server consent and admin authorization',async()=>harness(async({mock,change})=>{
 let r=await post(userDetails('gizli-uye',1));assert.equal(r.code,200);const c=cookieOf(r),member=r.body.member;
 assert.equal(member.fullName,'Özel İsim 1');assert.equal(member.passwordHash,undefined);
 assert.match(c,/^ks_fan=[a-f0-9]{64}$/);
 r=await get({},c);assert.equal(r.body.member.name,'gizli-uye');
 assert.equal((await post({action:'login',name:'gizli-uye',password:'wrong'})).code,401);
 r=await post({action:'login',name:'gizli-uye',password:'not-real-password-123'});assert.equal(r.code,200);
 assert.equal((await post({action:'pulseVote',match:oldId,choice:'win'},c,{origin:'https://other.example'})).code,403);
 assert.equal((await post({action:'stampIssue',match:oldId},c)).code,401);
 assert.equal((await post({action:'moderationQueue'},c)).code,401);
 assert.equal((await post({action:'commentSubmit',match:oldId,text:'Yorumumuz'} ,c)).code,400);
 assert.equal((await post({action:'storySubmit',title:'Hatıra',text:'Birlikte maç izledik.',consent:false},c)).code,400);
 assert.equal((await post({action:'commentSubmit',match:oldId,text:'Mail: someone@private.example',consent:true},c)).code,400);
 assert.equal((await post({action:'commentSubmit',match:oldId,text:'<script>tehlike</script>',consent:true},c)).code,400);
 r=await post({action:'commentSubmit',match:oldId,text:'Haydi Kayalıoğlu!',consent:true},c);assert.equal(r.code,200);
 const commentId=r.body.id;
 r=await post({action:'storySubmit',title:'Unutulmaz gün',text:'Birlikte tribüne gitmiştik.',consent:true},c);assert.equal(r.code,200);
 const storyId=r.body.id;
 r=await get({action:'community',match:oldId});assert.equal(r.code,200);assert.deepEqual(r.body.comments,[]);assert.deepEqual(r.body.stories,[]);
 r=await post({action:'moderationQueue'},admin);assert.equal(r.code,200);assert.equal(r.body.items.length,2);
 const queued=r.body.items.find(x=>x.id===storyId);assert.equal(queued.status,'pending');assert.match(queued.alias,/^Özmacır-[A-F0-9]{8}$/);assert.equal(queued.owner,undefined);
 for(const x of [JSON.stringify(r.body),JSON.stringify((await get({action:'community'})).body)])for(const privateValue of ['Özel İsim','gizli-uye','private1@example.org',member.id])assert.ok(!x.includes(privateValue));
 assert.equal((await post({action:'moderate',id:commentId,decision:'approve'},c)).code,401);
 assert.equal((await post({action:'moderate',id:commentId,decision:'approve'},admin)).code,200);
 assert.equal((await post({action:'moderate',id:storyId,decision:'approve'},admin)).code,200);
 r=await get({view:'community',match:'saved-karabulut'});
 assert.equal(r.body.comments[0].text,'Haydi Kayalıoğlu!');assert.equal(r.body.stories[0].title,'Unutulmaz gün');
 assert.equal(r.body.comments[0].status,undefined);assert.equal(r.body.comments[0].owner,undefined);
 assert.equal((await post({action:'moderate',id:storyId,decision:'remove'},admin)).code,200);
 assert.deepEqual((await get({action:'community'})).body.stories,[]);
}));
test('atomic duplicate prediction and pulse, alias resolution, opt-in aggregate leaderboard and score corrections',async()=>harness(async({mock,change,setContent})=>{
 const a=await post(userDetails('uye-a',1)),b=await post(userDetails('uye-b',2));
 const ca=cookieOf(a),cb=cookieOf(b);
 const pair=await Promise.all([
  post({action:'predict',match:oldId,home:1,away:0},ca),
  post({action:'predict',match:'saved-karabulut',home:1,away:0},ca)
 ]);
 assert.deepEqual(pair.map(r=>r.code).sort(),[200,409]);
 assert.equal((await post({action:'predict',match:'saved-karabulut',home:2,away:0},cb)).code,200);
 assert.equal((await post({action:'predict',match:'askf-fixture-2026-11',home:1,away:0},cb)).code,400);
 assert.equal((await post({action:'leaderboardOptIn',enabled:true},ca)).code,200);
 assert.equal((await post({action:'leaderboardOptIn',enabled:true},cb)).code,200);
 assert.equal((await post({action:'pulseVote',match:oldId,choice:'win'},ca)).code,200);
 assert.equal((await post({action:'pulseVote',match:'saved-karabulut',choice:'draw'},ca)).code,409);
 mock.conflict();
 assert.equal((await post({action:'pulseVote',match:'saved-karabulut',choice:'draw'},cb)).code,200);
 let r=await get({action:'community',match:'saved-karabulut'},ca);
 assert.deepEqual(r.body.myPrediction,{home:1,away:0});assert.equal(r.body.pulse.myVote,'win');assert.deepEqual(r.body.pulse.counts,{win:1,draw:1,loss:0});
 assert.deepEqual(r.body.leaderboard,[]);
 change(appDay+4*3600000);setContent([fixtureResult(scheduled,1,0)]);
 r=await get({action:'community',match:oldId});
 assert.equal(r.body.match.homeScore,1);assert.equal(r.body.match.awayScore,0);assert.equal(r.body.match.status,'finished');
 assert.deepEqual(r.body.leaderboard.map(x=>x.points),[3,1]);assert.deepEqual(r.body.leaderboard.map(x=>x.rank),[1,2]);assert.equal(r.body.leaderboard[0].exact,1);
 assert.equal(r.body.pulse.open,false);assert.equal(r.body.myPrediction,null);assert.equal(r.body.myAlias,null);
 assert.equal((await post({action:'predict',match:oldId,home:1,away:0},ca)).code,400);
 assert.equal((await post({action:'pulseVote',match:oldId,choice:'loss'},ca)).code,400);
 assert.equal((await post({action:'vote',match:oldId,player:'Ada Duran'},ca)).code,400);
 assert.equal((await post({action:'vote',match:oldId,player:'Fırat Aydan'},ca)).code,200);
 assert.equal((await post({action:'vote',match:'saved-karabulut',player:'Fırat Aydan'},ca)).code,409);
 setContent([fixtureResult(scheduled,2,0)]);
 r=await get({action:'community'});
 assert.deepEqual(r.body.leaderboard.map(x=>x.points),[3,1]);assert.notEqual(r.body.leaderboard[0].alias,(await get({action:'community'},ca)).body.myAlias);
 assert.equal((await post({action:'leaderboardOptIn',enabled:false},cb)).code,200);
 r=await get({action:'community'});assert.equal(r.body.leaderboard.length,1);
 assert.equal(r.body.leaderboard[0].points,1);
 const str=JSON.stringify(r.body);for(const v of [a.body.member.id,b.body.member.id,'uye-a','uye-b','private1@example.org'])assert.ok(!str.includes(v));
}));
test('match-day QR admin issue, expiry/rotation, race guard, alias redemption, one stamp per match',async()=>harness(async({mock,change,setContent})=>{
 const a=await post(userDetails('qr-uye',1)),c=cookieOf(a);
 assert.equal((await post({action:'stampIssue',match:oldId},admin)).code,400);
 change(appDay);
 let first=await post({action:'stampIssue',match:oldId},admin);assert.equal(first.code,200);
 assert.match(first.body.code,/^[A-HJ-NP-Z2-9]{8}$/);
 assert.equal(first.body.expiresAt,new Date(appDay+20*60000).toISOString());
 let second=await post({action:'stampIssue',match:'saved-karabulut'},admin);assert.equal(second.code,200);assert.notEqual(second.body.code,first.body.code);
 assert.equal((await post({action:'stampRedeem',match:oldId,code:first.body.code},c)).code,400);
 mock.rotate();
 assert.equal((await post({action:'stampRedeem',match:oldId,code:second.body.code},c)).code,400);
 const third=await post({action:'stampIssue',match:oldId},admin);assert.equal(third.code,200);
 const pair=await Promise.all([
  post({action:'stampRedeem',match:oldId,code:third.body.code},c),
  post({action:'stampRedeem',match:'saved-karabulut',code:third.body.code},c)
 ]);
 assert.deepEqual(pair.map(x=>x.code).sort(),[200,409]);
 const success=pair.find(x=>x.code===200);assert.equal(success.body.stamp.date,'2027-01-10');assert.equal(success.body.stamp.match,oldId);
 let r=await get({action:'community',match:'saved-karabulut'},c);assert.equal(r.body.hasStamp,true);assert.equal(r.body.stamps.length,1);
 r=await get({action:'community',match:oldId});assert.equal(r.body.hasStamp,false);assert.deepEqual(r.body.stamps,[]);
 change(appDay+21*60000);
 assert.equal((await post({action:'stampRedeem',match:oldId,code:third.body.code},c)).code,400);
 setContent([scheduled,{...scheduled,id:'duplicate'}]);
 assert.equal((await post({action:'stampIssue',match:'saved-karabulut'},admin)).code,400);
}));
test('account deletion atomically removes engagement and legacy account keys, including old unindexed predictions',async()=>harness(async({mock,change,setContent})=>{
 const a=await post(userDetails('sil-uye',3)),c=cookieOf(a),id=a.body.member.id;
 const orphan=prefix+'predict:removed-fixture:'+id;mock.put(orphan,JSON.stringify({home:0,away:0}));
 const legacyVote=prefix+'vote:removed-fixture:'+id;mock.put(legacyVote,'Fırat Aydan');
 mock.put(prefix+'predict:fixture-2026-9:'+id,JSON.stringify({home:4,away:0}));
 let r=await post({action:'leaderboardOptIn',enabled:true},c);assert.equal(r.code,200);
 r=await get({action:'community'},c);assert.equal(r.body.leaderboard[0].points,3);
 assert.equal((await post({action:'predict',match:oldId,home:1,away:0},c)).code,200);
 assert.equal((await post({action:'pulseVote',match:oldId,choice:'win'},c)).code,200);
 const comment=await post({action:'commentSubmit',match:oldId,text:'Güzel maç olacak',consent:true},c);
 assert.equal((await post({action:'moderate',id:comment.body.id,decision:'approve'},admin)).code,200);
 const story=await post({action:'storySubmit',title:'Bir hatıra',text:'Dostlarla maça gittik.',consent:true},c);
 assert.equal((await post({action:'moderate',id:story.body.id,decision:'approve'},admin)).code,200);
 change(appDay);
 const q=await post({action:'stampIssue',match:oldId},admin);
 assert.equal((await post({action:'stampRedeem',match:oldId,code:q.body.code},c)).code,200);
 assert.equal((await post({action:'delete',password:'bad'},c)).code,401);
 assert.equal((await post({action:'delete',password:'not-real-password-123'},c)).code,200);
 assert.equal((await get({},c)).body.member,null);
 assert.equal((await post({action:'pulseVote',match:oldId,choice:'draw'},c)).code,401);
 const publicView=await get({action:'community',match:oldId});
 assert.deepEqual(publicView.body.leaderboard,[]);assert.deepEqual(publicView.body.comments,[]);assert.deepEqual(publicView.body.stories,[]);assert.equal(publicView.body.pulse.total,0);
 assert.equal(mock.get(orphan),null);assert.equal(mock.get(legacyVote),null);assert.equal(mock.get(prefix+'predict:fixture-2026-9:'+id),null);assert.equal(mock.get(prefix+'predict:'+oldId+':'+id),null);
 assert.deepEqual(JSON.parse(mock.get(stateKey)).members,{});
 assert.equal((await post({action:'login',name:'sil-uye',password:'not-real-password-123'})).code,401);
}));

test('fixture changes during an engagement write fail closed; safe score/timeline only',async()=>harness(async({mock,change,setContent})=>{
 const a=await post(userDetails('race-uye',1)),c=cookieOf(a);
 mock.changeFixture();
 assert.equal((await post({action:'predict',match:oldId,home:1,away:0},c)).code,409);
 assert.equal(mock.get(prefix+'predict:'+oldId+':'+a.body.member.id),null);
 setContent([{...scheduled,status:'live',homeScore:2,awayScore:1,minute:'37',events:'20 • Gol • Kayalıoğluspor\n37 • Gol • Karabulutspor',privateKey:'never show',lineup:'unrequested here'}]);
 const r=await get({action:'community',match:oldId});
 assert.deepEqual(Object.keys(r.body.match).sort(),['id','home','away','date','status','homeScore','awayScore','minute','events'].sort());
 assert.equal(r.body.match.homeScore,2);assert.equal(r.body.match.minute,'37');assert.match(r.body.match.events,/Gol/);
}));

test('account deletion validates travel participation first and atomically removes only that account response',async()=>harness(async({mock})=>{
 const a=await post(userDetails('deplasman-sil',4)),b=await post(userDetails('deplasman-kalsin',5));
 const c=cookieOf(a),cb=cookieOf(b),accountA=mock.get(prefix+'session:'+keyHash(c.slice('ks_fan='.length))),accountB=mock.get(prefix+'session:'+keyHash(cb.slice('ks_fan='.length)));
 const digestA=keyHash('away-travel-v1:'+accountA),digestB=keyHash('away-travel-v1:'+accountB);
 const travelIndex='ks:travel:participation:'+digestA,planKey='ks:travel:plan:'+keyHash(oldId),badKey='ks:travel:plan:'+keyHash('fake-malformed');
 const original={version:1,meetingPoint:'Halka açık meydan',rsvps:{[digestA]:'yes',[digestB]:'no'}};
 mock.put(planKey,JSON.stringify(original),172800);const ttl=mock.expires.get(planKey);
 mock.put(badKey,'not json',172800);mock.sets.set(travelIndex,new Set([planKey,badKey]));
 assert.equal((await post({action:'delete',password:'not-real-password-123'},c)).code,503);
 assert.equal((await get({},c)).body.member.id,a.body.member.id);assert.deepEqual(JSON.parse(mock.get(planKey)),original);
 mock.sets.set(travelIndex,new Set([planKey]));
 assert.equal((await post({action:'delete',password:'not-real-password-123'},c)).code,200);
 assert.equal(mock.get(accountA),null);assert.ok(mock.get(accountB));assert.equal(mock.sets.has(travelIndex),false);
 assert.deepEqual(JSON.parse(mock.get(planKey)).rsvps,{[digestB]:'no'});
 assert.equal(mock.expires.get(planKey),ttl);
}));

test('account deletion prevalidates private inbox before travel cleanup and removes only own conversations',async()=>harness(async({mock})=>{
 const a=await post(userDetails('mesaj-sil',6)),b=await post(userDetails('mesaj-kalsin',7));
 const c=cookieOf(a),cb=cookieOf(b),accountA=mock.get(prefix+'session:'+keyHash(c.slice(7))),accountB=mock.get(prefix+'session:'+keyHash(cb.slice(7)));
 const ownerA=keyHash('club-inbox-v1:'+accountA),ownerB=keyHash('club-inbox-v1:'+accountB),i='a'.repeat(24),j='b'.repeat(24);
 const keyA='ks:inbox:thread:'+ownerA+':'+i,keyB='ks:inbox:thread:'+ownerB+':'+j,index='ks:inbox:member:'+ownerA;
 const digest=keyHash('away-travel-v1:'+accountA),travelIndex='ks:travel:participation:'+digest,travelKey='ks:travel:plan:'+keyHash('test');
 mock.put(travelKey,JSON.stringify({version:1,rsvps:{[digest]:'yes'}}),1000);mock.sets.set(travelIndex,new Set([travelKey]));
 mock.put(keyA,'private A',172800);mock.put(keyB,'private B',172800);
 mock.put('ks:inbox:summary:'+ownerA+':'+i,'A summary',172800);mock.put('ks:inbox:lookup:'+i,keyA,172800);mock.put('ks:inbox:lookup:'+j,keyB,172800);
 mock.sets.set(index,new Set([keyA,keyB]));mock.sets.set('ks:inbox:threads',new Set([keyA,keyB]));
 assert.equal((await post({action:'delete',password:'not-real-password-123'},c)).code,503);
 assert.ok(mock.get(accountA));assert.ok(mock.get(keyA));assert.equal(JSON.parse(mock.get(travelKey)).rsvps[digest],'yes');
 mock.sets.set(index,new Set([keyA]));assert.equal((await post({action:'delete',password:'not-real-password-123'},c)).code,200);
 assert.equal(mock.get(keyA),null);assert.equal(mock.get('ks:inbox:summary:'+ownerA+':'+i),null);assert.equal(mock.get('ks:inbox:lookup:'+i),null);assert.equal(mock.get(keyB),'private B');assert.equal(mock.get('ks:inbox:lookup:'+j),keyB);assert.equal(mock.sets.get('ks:inbox:threads').has(keyA),false);assert.equal(mock.sets.get('ks:inbox:threads').has(keyB),true);
}));
