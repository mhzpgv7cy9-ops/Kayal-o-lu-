import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CAST_CREATE,CAST_UPDATE,CAST_CLOSE,CAST_JOIN,CAST_LEAVE,CAST_TTL_SECONDS,createCastRoomService,sanitizeCastState} from '../lib/cast-room.js';
const hash=value=>createHash('sha256').update(value).digest('hex');
const director='a'.repeat(64),other='b'.repeat(64),session=hash(director),second=hash(other);
const roomToken='4'.repeat(32);
const stamp=Date.parse('2026-12-27T15:00:00Z');
const state={match:{id:'fixture-2026-11',home:'Karabulutspor',away:'Kayalıoğluspor',homeScore:0,awayScore:1,minute:'43:12',status:'live',lineup:'1 Mustafa Çakıcı\n2 Servet Can Hasırcı',substitutes:'3 Oyuncu'},homeColor:'#B3102A',awayColor:'#FFFF00',running:true,seconds:2592,phase:'first',scene:'camera',score:true,showLogo:true,showSponsor:true,sponsorName:'Sponsor',sponsorImage:'/media/sponsor.webp',goalSide:'away',goalText:'GOL!',eventText:'Oyuncu değişikliği',eventUntil:stamp+60000,lowerThird:'Kayalıoğluspor TV',graphic:'classic',updatedAt:42};
function storage(clock=Date.now){
 const db=new Map(),exp=new Map(),commands=[];
 function get(k){if(exp.has(k)&&exp.get(k)<=clock()){exp.delete(k);db.delete(k)}return db.get(k)??null}
 function put(k,v,ttl){db.set(k,String(v));if(ttl!==undefined)exp.set(k,clock()+Number(ttl)*1000);else exp.delete(k)}
 function rate(k,ttl){const n=Number(get(k)||0)+1;db.set(k,String(n));if(n===1)exp.set(k,clock()+ttl*1000);return n}
 function del(k){exp.delete(k);return Number(db.delete(k))}
 async function redis(cmd,...args){
  commands.push([cmd,...args]);
  if(cmd==='GET')return get(args[0]);
  if(cmd==='EVAL'){
   const [script,length,...rest]=args,keys=rest.slice(0,length),v=rest.slice(length);
   if(script===CAST_CREATE){if(!get(keys[1]))return -1;if(rate(keys[2],600)>8)return -2;if(get(keys[0])!==null)return 0;put(keys[0],v[0],v[1]);return 1}
   if(script===CAST_UPDATE){if(!get(keys[1]))return -1;const raw=get(keys[0]);if(!raw)return -3;const r=JSON.parse(raw);if(r.expiresAt<=Number(v[2]))return -3;if(r.owner!==v[0]&&(!r.hybrid||!r.hybridController||r.cameraController!==v[0]||r.cameraControllerExpiresAt<=Number(v[2])||!get('kayaliogluspor:session:'+r.owner)))return -5;if(r.hybrid&&v[4]&&r.operations?.some(o=>o.owner===v[0]&&o.id===v[4]))return raw;if(r.revision!==Number(v[1]))return -4;if(rate(keys[2],60)>240)return -2;r.revision++;r.state=JSON.parse(v[3]);if(r.hybrid&&v[4]){r.operations??=[];r.operations.push({owner:v[0],id:v[4]});r.operations=r.operations.slice(-8)}const result=JSON.stringify(r);db.set(keys[0],result);return result}
   if(script===CAST_JOIN){if(!get(keys[1]))return -1;const raw=get(keys[0]);if(!raw)return -3;const r=JSON.parse(raw);if(r.expiresAt<=Number(v[1])||!get('kayaliogluspor:session:'+r.owner))return -3;if(rate(keys[2],60)>30)return -2;const slot=v[2]||'1';if(r.hybrid&&(slot!=='1'||v[3]!=='1'))return -5;const p=JSON.parse(get(keys[3])||'null');if(p&&p.camera!==v[0]&&get('kayaliogluspor:session:'+p.camera))return -5;if(slot==='1'){if(r.cameraController&&r.cameraController!==v[0]&&(r.cameraControllerExpiresAt||0)>Number(v[1])&&get('kayaliogluspor:session:'+r.cameraController))return -5;r.cameraController=v[0];r.hybridController=r.hybrid===true&&v[3]==='1';r.cameraControllerExpiresAt=Number(v[1])+120000}else{const b=r.cameraSlots?.[slot];if(b&&b.owner!==v[0]&&b.expiresAt>Number(v[1])&&get('kayaliogluspor:session:'+b.owner))return -5;r.cameraSlots??={};r.cameraSlots[slot]={owner:v[0],expiresAt:Number(v[1])+120000}};const next=JSON.stringify(r);db.set(keys[0],next);return next}
   if(script===CAST_LEAVE){if(!get(keys[1]))return -1;const raw=get(keys[0]);if(!raw)return -3;const r=JSON.parse(raw);const slot=v[1]||'1';if(slot==='1'){if(r.cameraController!==v[0])return -5;delete r.cameraController;delete r.hybridController;delete r.cameraControllerExpiresAt}else{if(r.cameraSlots?.[slot]?.owner!==v[0])return -5;delete r.cameraSlots[slot]};db.set(keys[0],JSON.stringify(r));return 1}
   if(script===CAST_CLOSE){if(!get(keys[1]))return -1;const raw=get(keys[0]);if(!raw)return -3;const r=JSON.parse(raw);if(r.expiresAt<=Number(v[1]))return -3;if(r.owner!==v[0])return -5;del(keys[0]);return 1}
  }
  if(cmd==='DEL')return del(args[0]);
  throw Error('Unexpected mock Redis command '+cmd);
 }
 put('kayaliogluspor:session:'+session,'1');put('kayaliogluspor:session:'+second,'1');
 return {redis,db,exp,commands,get,put,del};
}
function harness(){
 let now=stamp;const mock=storage(()=>now);
 const svc=createCastRoomService({redis:mock.redis,now:()=>now,token:()=>roomToken});
 return {...mock,svc,setTime:t=>now=t};
}
test('state whitelist, safe URL, server timing and limits; no token or private fields retained',()=>{
 const s=sanitizeCastState({...state,password:'never',streamKey:'no',owner:'secret',match:{...state.match,privateEmail:'not public',venue:'omit'}},stamp);
 assert.equal(s.homeColor,'#b3102a');
 assert.equal(s.updatedAt,stamp);assert.equal(s.eventUntil,stamp+10000);
 assert.equal(s.match.homeScore,0);assert.equal(s.match.awayScore,1);assert.equal(s.match.lineup,state.match.lineup);
 assert.equal(s.password,undefined);assert.equal(s.streamKey,undefined);assert.equal(s.owner,undefined);assert.equal(s.match.privateEmail,undefined);assert.equal(s.match.venue,undefined);
 assert.equal(sanitizeCastState({...state,phase:'half'},stamp).running,false);
 assert.equal(sanitizeCastState({...state,eventUntil:stamp-1},stamp).eventUntil,0);
 assert.equal(sanitizeCastState({},stamp).match,null);
 for(const patch of [{homeColor:'red'},{scene:'unknown'},{score:'false'},{seconds:10801},{eventUntil:-1},{eventText:'<script>'},{sponsorImage:'javascript:alert(1)'},{sponsorImage:'https://user:pass@example.com/a.jpg'},{sponsorImage:'https://example.com/a.jpg?token=secret'},{sponsorImage:'https://127.0.0.1/test'},{sponsorImage:'/media/../private'},{match:{...state.match,id:'../../private'}},{match:{...state.match,homeScore:-1}},{match:{...state.match,substitutes:'x'.repeat(5001)}}])assert.throws(()=>sanitizeCastState({...state,...patch},stamp),{status:400});
});
test('authenticated create, read only, atomic revision CAS, wrong owner, updates cannot extend expiry',async()=>{
 const h=harness();const {svc}=h;
 await assert.rejects(svc.create('bad',{state}),{status:401});
 const create=await svc.create(session,{state});
 assert.deepEqual(Object.keys(create).sort(),['revision','room','state']);
 assert.match(create.room,/^[a-f0-9]{32}$/);assert.equal(create.revision,1);
 const stored=[...h.exp.keys()].find(k=>k.startsWith('ks:cast:room:'));
 assert.equal(h.exp.get(stored),stamp+CAST_TTL_SECONDS*1000);
 const before=h.commands.length,read=await svc.read(create.room);
 assert.deepEqual(read,create);assert.equal(h.commands.length-before,1);assert.equal(h.commands.at(-1)[0],'GET');
 await assert.rejects(svc.update(second,{room:create.room,revision:1,state}),{status:403});
 await assert.rejects(svc.close(second,{room:create.room}),{status:403});
 await assert.rejects(svc.update(session,{room:create.room,revision:2,state}),{status:409});
 h.setTime(stamp+3000);
 const result=await svc.update(session,{room:create.room,revision:1,state:{...state,seconds:2595}});
 assert.equal(result.revision,2);assert.equal(result.state.seconds,2595);assert.equal(result.state.updatedAt,stamp+3000);
 assert.equal(h.exp.get(stored),stamp+CAST_TTL_SECONDS*1000);
 await assert.rejects(svc.update(session,{room:create.room,revision:1,state}),{status:409});
 assert.deepEqual(await svc.close(session,{room:create.room}),{ok:true});
 await assert.rejects(svc.read(create.room),{status:404});
});
test('expired room cannot be read or updated, session loss blocks all writes, unknown read no mutation',async()=>{
 const h=harness(),{svc}=h;const r=await svc.create(session,{state});
 h.del('kayaliogluspor:session:'+session);
 await assert.rejects(svc.update(session,{room:r.room,revision:1,state}),{status:401});
 await assert.rejects(svc.close(session,{room:r.room}),{status:401});
 assert.equal((await svc.read(r.room)).revision,1); // capability is valid for fixed lifespan even if director logs out.
 h.put('kayaliogluspor:session:'+session,'1');h.setTime(stamp+CAST_TTL_SECONDS*1000+1);
 await assert.rejects(svc.read(r.room),{status:404});await assert.rejects(svc.update(session,{room:r.room,revision:1,state}),{status:404});
 await assert.rejects(svc.read('bad'),{status:404});
});
test('rate controls bound creation and write operations',async()=>{
 const h=harness();let i=0;
 const svc=createCastRoomService({redis:h.redis,now:()=>stamp,token:()=>String(++i).padStart(32,'0')});
 let first;
 for(let n=0;n<8;n++){const made=await svc.create(session,{state});if(n===0)first=made}
 await assert.rejects(svc.create(session,{state}),{status:429});
 let revision=first.revision;
 for(let n=0;n<240;n++)revision=(await svc.update(session,{room:first.room,revision,state:{...state,seconds:n}})).revision;
 await assert.rejects(svc.update(session,{room:first.room,revision,state}),{status:429});
});
// Actual /api/club entry point with mocked Redis HTTP transport. No external service used.
test('HTTP club endpoint: public GET capability only, CSRF/admin guard, wrong revision, close',async()=>{
 const {default:handler}=await import('../api/club.js');
 const mock=storage(),real=global.fetch,old={};
 const env={UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD:'safe-test-admin-password'};
 for(const [k,v] of Object.entries(env)){old[k]=process.env[k];process.env[k]=v}
 global.fetch=async(url,o)=>{assert.equal(url,env.UPSTASH_REDIS_REST_URL);const [cmd,...args]=JSON.parse(o.body);const result=await mock.redis(cmd,...args);return {ok:true,json:async()=>({result})}};
 const c='ks_session='+director,c2='ks_session='+other;
 async function request(method,action,body={},cookies='',query={},origin='https://club.test'){
  const req={method,query:{action,...query},body,headers:{host:'club.test',origin,cookie:cookies}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(body){this.body=body;return this}};
  await handler(req,res);return res;
 }
 try{
  assert.equal((await request('POST','castCreate',{state})).code,401);
  assert.equal((await request('POST','castCreate',{state},c,{},'https://evil.test')).code,403);
  assert.equal((await request('GET','castCreate',{state},c)).code,405);
  const created=await request('POST','castCreate',{state},c);assert.equal(created.code,200);const {room,revision}=created.body;
  assert.equal(revision,1);assert.match(room,/^[a-f0-9]{32}$/);
  const got=await request('GET','castRead',{},'',{room});assert.equal(got.code,200);assert.equal(got.headers['Cache-Control'],'private, no-store');assert.equal(got.headers['Referrer-Policy'],'no-referrer');assert.equal(got.body.state.match.home,state.match.home);
  assert.deepEqual(Object.keys(got.body).sort(),['revision','room','state']);assert.doesNotMatch(JSON.stringify(got.body),new RegExp(session));
  assert.equal((await request('POST','castRead',{room,revision,state})).code,405);
  assert.equal((await request('POST','castUpdate',{room,revision,state})).code,401);
  assert.equal((await request('POST','castUpdate',{room,revision,state},c2)).code,403);
  assert.equal((await request('POST','castJoin',{room})).code,401);
  assert.equal((await request('POST','castJoin',{room},c2,{},'https://evil.test')).code,403);
  assert.equal((await request('POST','castUpdate',{room,revision:revision+1,state},c)).code,409);
  assert.equal((await request('POST','castUpdate',{room,revision,state:{...state,seconds:2600}},c)).body.revision,2);
  assert.equal((await request('GET','castRead',{},'',{room})).body.state.seconds,2600);
  assert.equal((await request('POST','castClose',{room})).code,401);
  assert.equal((await request('POST','castClose',{room},c2)).code,403);
  assert.equal((await request('POST','castClose',{room},c)).code,200);
  assert.equal((await request('GET','castRead',{},'',{room})).code,404);
 }finally{global.fetch=real;for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});

test('paired camera is capture-only; director retains CAS',async()=>{
 const {svc}=harness(),created=await svc.create(session,{state});
 await assert.rejects(svc.join('invalid',{room:created.room}),{status:401});
 const joined=await svc.join(second,{room:created.room});assert.equal(joined.revision,1);
 await assert.rejects(svc.update(second,{room:created.room,revision:1,state}),{status:403});
 const director=await svc.update(session,{room:created.room,revision:1,state:{...state,addedMinutes:5}});
 assert.equal(director.state.addedMinutes,5);assert.equal(director.revision,2);
 await assert.rejects(svc.update(session,{room:created.room,revision:1,state}),{status:409});
 await svc.leave(second,{room:created.room});assert.equal((await svc.read(created.room)).state.addedMinutes,5);
});
test('four capture slots are isolated; only director may update room',async()=>{
 const h=harness(),{svc}=h;const made=await svc.create(session,{state}),room=made.room;
 const third='c'.repeat(64),fourth='d'.repeat(64),fifth='e'.repeat(64);
 for(const owner of [third,fourth,fifth])h.put('kayaliogluspor:session:'+owner,'1');
 await svc.join(second,{room,slot:1});await svc.join(third,{room,slot:2});await svc.join(fourth,{room,slot:3});await svc.join(fifth,{room,slot:4});
 for(const owner of [second,third,fourth,fifth])await assert.rejects(svc.update(owner,{room,revision:1,state}),{status:403});
 await assert.rejects(svc.join(fourth,{room,slot:2}),{status:403});
 await assert.rejects(svc.leave(fifth,{room,slot:2}),{status:403});
 await svc.leave(third,{room,slot:2});assert.equal((await svc.update(session,{room,revision:1,state})).revision,2);
 assert.equal((await svc.read(room)).cameraSlots,undefined);
});

test('main camera leases prevent takeover during use but permit reconnect from new login after stale slot',async()=>{const h=harness(),{svc}=h;const {room}=await svc.create(session,{state});const key='ks:cast:room:'+hash(room),peerKey='ks:cast:peer:'+hash(room);await svc.join(second,{room,slot:1});await assert.rejects(svc.join(session,{room,slot:1}),{status:403});h.setTime(stamp+120001);h.put(peerKey,JSON.stringify({camera:second}),75);await assert.rejects(svc.join(session,{room,slot:1}),{status:403});h.del(peerKey);await svc.join(session,{room,slot:1});assert.equal(JSON.parse(h.get(key)).cameraController,session);assert.equal(JSON.parse(h.get(key)).cameraControllerExpiresAt,stamp+240001);await assert.rejects(svc.update(second,{room,revision:1,state}),{status:403});await assert.rejects(svc.leave(second,{room,slot:1}),{status:403});});
test('legacy camera slot with no live peer and no lease can be reclaimed after reload',async()=>{const h=harness(),{svc}=h;const {room}=await svc.create(session,{state}),key='ks:cast:room:'+hash(room);const r=JSON.parse(h.get(key));r.cameraController=second;h.db.set(key,JSON.stringify(r));await svc.join(session,{room,slot:1});assert.equal(JSON.parse(h.get(key)).cameraController,session)});

test('lineup timing survives read/publish and invalid timestamps do not extend the thirty-second window',()=>{
 const start=1500000;const s=sanitizeCastState({scene:'lineup',lineupStartedAt:start,lineupCloseAt:0},start);
 assert.equal(s.lineupStartedAt,start);assert.equal(sanitizeCastState(s,start+12000).lineupStartedAt,start);
 const closed=sanitizeCastState({...s,lineupCloseAt:start+12000},start+12001);
 assert.equal(closed.lineupCloseAt,start+12000);
 assert.equal(sanitizeCastState({...s,scene:'camera'},start+12000).lineupStartedAt,0);
 assert.equal(sanitizeCastState({...s,lineupStartedAt:start+99999},start).lineupStartedAt,start);
});

test('typed incident graphics and persistent dismissal counts are bounded and plain',()=>{
 const st=sanitizeCastState({...state,eventUntil:stamp+6000,eventGraphic:{kind:'substitution',side:'home',incoming:'Ali Test',outgoing:'Veli Test',private:'ignored'},redCards:{home:1,away:2}},stamp);
 assert.deepEqual(st.eventGraphic,{kind:'substitution',side:'home',player:'',incoming:'Ali Test',outgoing:'Veli Test'});assert.deepEqual(st.redCards,{home:1,away:2});
 assert.equal(sanitizeCastState({...st,eventUntil:stamp},stamp).eventGraphic,null);assert.deepEqual(sanitizeCastState({...state},stamp).redCards,{home:0,away:0});
 assert.throws(()=>sanitizeCastState({...state,redCards:{home:12}},stamp));
 assert.throws(()=>sanitizeCastState({...state,eventUntil:stamp+1000,eventGraphic:{kind:'red',side:'away',player:'<script>'}},stamp));
});

test('hybrid room grants only opted-in paired slot one admin write access, deduplicates ambiguous retry, and expires lease',async()=>{
 const h=harness(),{svc}=h;const created=await svc.create(session,{state,hybrid:true});
 assert.equal(created.hybrid,true);
 assert.equal((await svc.read(created.room)).hybrid,true);
 await assert.rejects(svc.update(second,{room:created.room,revision:1,state}),{status:403});
 await assert.rejects(svc.join(second,{room:created.room,slot:1}),{status:403});
 await assert.rejects(svc.join(second,{room:created.room,slot:2,hybrid:true}),{status:403});
 await svc.join(second,{room:created.room,slot:1,hybrid:true});
 const op='5'.repeat(32),changed={...state,programVolume:40,programMuted:true,match:{...state.match,homeScore:1}};
 const recorded=await svc.update(second,{room:created.room,revision:1,state:changed,operation:op});
 assert.equal(recorded.revision,2);assert.equal(recorded.state.programVolume,40);
 const other=await svc.update(session,{room:created.room,revision:2,state:{...changed,match:{...changed.match,awayScore:2}},operation:'6'.repeat(32)});
 assert.equal(other.revision,3);
 const retry=await svc.update(second,{room:created.room,revision:1,state:changed,operation:op});
 assert.equal(retry.revision,3);assert.equal(retry.state.match.awayScore,2);
 assert.equal(retry.operations,undefined);assert.equal(retry.owner,undefined);
 await assert.rejects(svc.close(second,{room:created.room}),{status:403});
 h.setTime(stamp+121000);
 await assert.rejects(svc.update(second,{room:created.room,revision:3,state:changed}),{status:403});
});
test('voice profiles persist as validated room settings; invalid values are rejected',()=>{
 const before=sanitizeCastState(state,stamp);
 assert.equal(before.voiceTone,'natural');assert.equal(before.voiceIsolation,'off');assert.equal(before.voiceOptIn,false);
 const next=sanitizeCastState({...state,voiceTone:'natural',voiceIsolation:'strong',voiceOptIn:true},stamp);
 assert.equal(next.voiceTone,'natural');assert.equal(next.voiceIsolation,'strong');assert.equal(next.voiceOptIn,true);
 assert.throws(()=>sanitizeCastState({...state,voiceIsolation:'__proto__'},stamp));
 assert.equal(next.match.homeScore,before.match.homeScore);
});

test('both authenticated operators join before or during publication, merge simultaneous goals, and retain independent graphics',async()=>{
 const {mergeCastChanges,hybridJoinSeed}=await import('../public/cast-hybrid.js');
 for(const publishing of [false,true]){
  const {svc}=harness();
  const desk={...state,running:false,seconds:0,phase:'ready',events:[],goalSide:'',eventUntil:0,match:{...state.match,homeScore:0,awayScore:0,status:'scheduled'}};
  const phone={...desk,...(publishing?{phase:'first',seconds:123,running:true,match:{...desk.match,homeScore:1,status:'live'}}:{}),magazineCaption:'MAÇ YAYINI',magazineSponsors:false,newsTicker:{items:['Kulüp haberi'],startedAt:stamp}};
  const opened=await svc.create(session,{state:desk,hybrid:true});
  const bound=await svc.join(second,{room:opened.room,slot:1,hybrid:true});
  const seed=hybridJoinSeed(phone,bound.state,{publishing,hasCamera:true});
  const synced=await svc.update(second,{room:opened.room,revision:bound.revision,state:seed,operation:'1'.repeat(32)});
  const common=synced.state;
  const phoneGoal={...common,match:{...common.match,homeScore:common.match.homeScore+1},events:[{label:'GOL',side:'home',minute:'03:00'},...common.events]};
  const pcGoal={...common,match:{...common.match,awayScore:common.match.awayScore+1},events:[{label:'GOL',side:'away',minute:'03:00'},...common.events],magazineTitle:'Yeni başlık'};
  const pc=await svc.update(session,{room:opened.room,revision:synced.revision,state:pcGoal,operation:'2'.repeat(32)});
  await assert.rejects(svc.update(second,{room:opened.room,revision:synced.revision,state:phoneGoal,operation:'3'.repeat(32)}),{status:409});
  const both=await svc.update(second,{room:opened.room,revision:pc.revision,state:mergeCastChanges(common,phoneGoal,pc.state,stamp),operation:'3'.repeat(32)});
  assert.equal(both.state.match.homeScore,common.match.homeScore+1);
  assert.equal(both.state.match.awayScore,common.match.awayScore+1);
  assert.equal(both.state.events.length,2);assert.equal(both.state.magazineTitle,'Yeni başlık');assert.equal(both.state.magazineSponsors,false);
  assert.equal(both.state.running,publishing);assert.equal(both.state.magazineCaption,'MAÇ YAYINI');
  assert.deepEqual((await svc.read(opened.room)).state,both.state);
 }
});
