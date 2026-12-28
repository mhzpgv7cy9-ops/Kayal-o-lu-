import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CAST_PEER_SCRIPT,CAST_PEER_TTL,createCastPeerService,validatePeerSDP} from '../lib/cast-peer.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
export const directorToken='a'.repeat(64),cameraToken='b'.repeat(64),otherToken='c'.repeat(64),room='1'.repeat(32),peer='2'.repeat(32),peer2='3'.repeat(32);
const director=sha(directorToken),camera=sha(cameraToken),other=sha(otherToken);
const SDP=kind=>['v=0','o=- 1 2 IN IP4 127.0.0.1','s=-','t=0 0','m=video 9 UDP/TLS/RTP/SAVPF 96','c=IN IP4 0.0.0.0','a=ice-ufrag:AbC1','a=ice-pwd:1234567890123456789012','a=fingerprint:sha-256 '+Array(32).fill('AA').join(':'),'a=candidate:1 1 udp 123 192.0.2.1 1234 typ host','a='+kind,'a=rtpmap:96 VP8/90000',''].join('\r\n');
export function storage(clock=Date.now){
 const db=new Map(),expires=new Map(),commands=[];
 function get(k){if(expires.has(k)&&expires.get(k)<=clock()){db.delete(k);expires.delete(k)}return db.get(k)??null}
 function put(k,v,ttl){db.set(k,String(v));if(ttl!==undefined)expires.set(k,clock()+Number(ttl)*1000);else expires.delete(k)}
 function del(k){expires.delete(k);return Number(db.delete(k))}
 function rate(k){const n=Number(get(k)||0)+1;db.set(k,String(n));if(n===1)expires.set(k,clock()+60000);return n}
 async function redis(cmd,...args){
  commands.push([cmd,...args]);if(cmd==='GET')return get(args[0]);if(cmd==='DEL')return del(args[0]);
  assert.equal(cmd,'EVAL');const [script,n,...rest]=args;assert.equal(script,CAST_PEER_SCRIPT);assert.equal(n,4);
  const [roomKey,session,peerKey,rateKey,requester,action,peer,stampStr,sdp,ttl,known,slot='1']=rest,stamp=Number(stampStr);
  if(!get(session))return -1;
  const raw=get(roomKey);if(!raw)return -3;const r=JSON.parse(raw);
  if(r.expiresAt<=stamp||!get('kayaliogluspor:session:'+r.owner))return -3;
  const isDirector=['castPeerDirector','castPeerAnswer','castPeerClose'].includes(action);
  if(isDirector&&r.owner!==requester)return -5;
  if(rate(rateKey)>90)return -2;
  let record=JSON.parse(get(peerKey)||'null');
  if(record&&!get('kayaliogluspor:session:'+record.camera)){del(peerKey);record=null}
  if(record&&slot!=='1'&&r.cameraSlots?.[slot]?.owner!==record.camera){del(peerKey);record=null}
  const json=JSON.stringify;
  function save(){put(peerKey,json(record),Math.min(Number(ttl),Math.ceil((r.expiresAt-stamp)/1000)))}
  if(action==='castPeerOffer'){
   if(slot==='1'&&r.cameraController&&r.cameraController!==requester&&get('kayaliogluspor:session:'+r.cameraController))return -5;
   if(slot!=='1'){const b=r.cameraSlots?.[slot];if(!b||b.owner!==requester||(b.expiresAt<=stamp&&!record))return -5}

   if(record&&(record.camera!==requester||record.peer!==peer||record.offer!==sdp))return -4;
   if(!record)record={camera:requester,peer,offer:sdp,answer:'',directorSeen:0};save();return json({ok:true,peer});
  }
  if(action==='castPeerDirector'){if(!record)return json({peer:'',offer:''});record.directorSeen=stamp;db.set(peerKey,json(record));return json({peer:record.peer,offer:known!==record.peer?record.offer:''})}
  if(!record)return -3;if(record.peer!==peer)return -4;if(!isDirector&&record.camera!==requester)return -5;
  if(action==='castPeerAnswer'){if(record.answer&&record.answer!==sdp)return -4;record.answer=sdp;record.directorSeen=stamp;db.set(peerKey,json(record));return json({ok:true,peer})}
  if(action==='castPeerCamera'){if(slot==='1'){if(r.cameraController&&r.cameraController!==requester)return -5;if(r.cameraController===requester){r.cameraControllerExpiresAt=stamp+120000;db.set(roomKey,json(r))}}if(slot!=='1'){const b=r.cameraSlots?.[slot];if(!b||b.owner!==requester)return -5;b.expiresAt=stamp+120000;db.set(roomKey,json(r))}save();return json({peer,answer:known==='yes'?'':record.answer,directorSeen:record.directorSeen})}
  if(['castPeerClose','castPeerLeave'].includes(action)){del(peerKey);return json({ok:true})}
  return -6;
 }
 for(const s of [director,camera,other])put('kayaliogluspor:session:'+s,'1');
 const roomKey='ks:cast:room:'+sha(room),peerKey='ks:cast:peer:'+sha(room);
 put(roomKey,JSON.stringify({owner:director,expiresAt:clock()+4*3600*1000,revision:1,state:{updatedAt:clock()}}),4*3600);
 return {redis,db,expires,commands,get,put,del,roomKey,peerKey};
}
test('SDP bounded send-only video, optional audio and one control channel',()=>{
 assert.equal(validatePeerSDP(SDP('sendonly'),'offer'),SDP('sendonly'));
 assert.equal(validatePeerSDP(SDP('recvonly'),'answer'),SDP('recvonly'));
 const audio=SDP('sendonly')+'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=sendonly\r\na=rtpmap:111 opus/48000/2\r\n';
 const control=audio+'m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=sctp-port:5000\r\n';
 assert.equal(validatePeerSDP(control,'offer'),control);
 assert.throws(()=>validatePeerSDP(control+'m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=sctp-port:5001\r\n','offer'),{status:400});
 for(const invalid of [SDP('recvonly'),SDP('sendrecv'),SDP('sendonly')+'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',SDP('sendonly').replace('typ host','typ relay'),SDP('sendonly').replace(/a=candidate:.*\r\n/,''),SDP('sendonly').replace('a=fingerprint:sha-256','a=fingerprint:sha-1'),SDP('sendonly')+'a=x:'+ 'x'.repeat(20000)])
  assert.throws(()=>validatePeerSDP(invalid,'offer'),{status:400});
});
test('only same-room authenticated camera can read answer and director can read offer, no peer takeover',async()=>{
 let now=Date.now();const mem=storage(()=>now),svc=createCastPeerService({redis:mem.redis,now:()=>now});
 const signal=(owner,action,data)=>svc.signal(owner,action,{room,...data});
 await assert.rejects(signal('invalid','castPeerOffer',{peer,sdp:SDP('sendonly')}),{status:401});
 await assert.rejects(signal(other,'castPeerDirector',{}),{status:403});
 assert.deepEqual(await signal(director,'castPeerDirector',{}),{peer:'',offer:''});
 assert.deepEqual(await signal(camera,'castPeerOffer',{peer,sdp:SDP('sendonly')}),{ok:true,peer});
 assert.equal(mem.expires.get(mem.peerKey),now+CAST_PEER_TTL*1000);
 await assert.rejects(signal(other,'castPeerOffer',{peer:peer2,sdp:SDP('sendonly')}),{status:409});
 await assert.rejects(signal(other,'castPeerDirector',{}),{status:403});
 await assert.rejects(signal(camera,'castPeerDirector',{}),{status:403});
 await assert.rejects(signal(other,'castPeerAnswer',{peer,sdp:SDP('recvonly')}),{status:403});
 await assert.rejects(signal(other,'castPeerCamera',{peer}),{status:403});
 await assert.rejects(signal(other,'castPeerLeave',{peer}),{status:403});
 const got=await signal(director,'castPeerDirector',{});assert.deepEqual(got,{peer,offer:SDP('sendonly')});
 assert.equal(JSON.stringify(got).includes(camera),false);
 now+=1000;const exp=mem.expires.get(mem.peerKey);
 await signal(director,'castPeerAnswer',{peer,sdp:SDP('recvonly')});
 assert.equal(mem.expires.get(mem.peerKey),exp);
 assert.deepEqual(await signal(director,'castPeerDirector',{knownPeer:peer}),{peer,offer:''});
 assert.equal((await signal(camera,'castPeerCamera',{peer})).answer,SDP('recvonly'));
 assert.equal((await signal(camera,'castPeerCamera',{peer,hasAnswer:true})).answer,'');
 assert.equal(mem.expires.get(mem.peerKey),now+CAST_PEER_TTL*1000);
 assert.equal(JSON.parse(mem.get(mem.roomKey)).revision,1);
 assert.deepEqual(await signal(camera,'castPeerLeave',{peer}),{ok:true});
 assert.equal(mem.get(mem.peerKey),null);
 await assert.rejects(signal(camera,'castPeerCamera',{peer}),{status:404});
});
test('director can close only exact active peer; camera/owner expiry and room close prevent signaling',async()=>{
 let now=Date.now();const mem=storage(()=>now),svc=createCastPeerService({redis:mem.redis,now:()=>now});
 const doSignal=(owner,action,data)=>svc.signal(owner,action,{room,...data});
 await doSignal(camera,'castPeerOffer',{peer,sdp:SDP('sendonly')});
 await assert.rejects(doSignal(director,'castPeerClose',{peer:peer2}),{status:409});
 await doSignal(director,'castPeerClose',{peer});
 await doSignal(camera,'castPeerOffer',{peer:peer2,sdp:SDP('sendonly')});
 now+=CAST_PEER_TTL*1000+1;
 assert.deepEqual(await doSignal(director,'castPeerDirector',{}),{peer:'',offer:''});
 await doSignal(camera,'castPeerOffer',{peer,sdp:SDP('sendonly')});
 mem.del('kayaliogluspor:session:'+director);
 await assert.rejects(doSignal(camera,'castPeerCamera',{peer}),{status:404});
 mem.put('kayaliogluspor:session:'+director,'1');
 mem.del(mem.roomKey);
 await assert.rejects(doSignal(camera,'castPeerCamera',{peer}),{status:404});
});
test('real API auth/origin POST guard; public graphics response has no SDP',async()=>{
 const {default:handler}=await import('../api/club.js');
 const mem=storage(),previousFetch=global.fetch,old={};
 const env={UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD:'safe-test-admin-password'};
 for(const [k,v] of Object.entries(env)){old[k]=process.env[k];process.env[k]=v}
 global.fetch=async(_url,o)=>({ok:true,json:async()=>({result:await mem.redis(...JSON.parse(o.body))})});
 async function request(method,action,body,token,origin='https://club.test',query={}){
  const req={method,query:{action,...query},body,headers:{host:'club.test',origin,cookie:token?'ks_session='+token:''}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(body){this.body=body;return this}};
  await handler(req,res);return res;
 }
 try{
  assert.equal((await request('GET','castPeerDirector',{room},directorToken)).code,405);
  assert.equal((await request('POST','castPeerOffer',{room,peer,sdp:SDP('sendonly')},'')).code,401);
  assert.equal((await request('POST','castPeerOffer',{room,peer,sdp:SDP('sendonly')},cameraToken,'https://evil.test')).code,403);
  assert.equal((await request('POST','castPeerOffer',{room,peer,sdp:SDP('sendonly')},cameraToken)).code,200);
  const pub=await request('GET','castRead',{},'',undefined,{room});
  assert.equal(pub.code,200);assert.equal(JSON.stringify(pub.body).includes('a=candidate'),false);
  assert.equal((await request('POST','castPeerDirector',{room},otherToken)).code,403);
  const own=await request('POST','castPeerDirector',{room},directorToken);assert.equal(own.code,200);assert.equal(own.body.offer,SDP('sendonly'));assert.equal(own.headers['Cache-Control'],'private, no-store');
 }finally{global.fetch=previousFetch;for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});

test('multi-camera slots isolate SDP, join authorization, answers and cleanup',async()=>{
 let now=Date.now();const mem=storage(()=>now),svc=createCastPeerService({redis:mem.redis,now:()=>now});
 const r=JSON.parse(mem.get(mem.roomKey));r.cameraController=camera;r.cameraSlots={'2':{owner:other,expiresAt:now+120000}};mem.put(mem.roomKey,JSON.stringify(r),3600);
 const signal=(owner,action,data)=>svc.signal(owner,action,{room,...data});
 await signal(camera,'castPeerOffer',{peer,sdp:SDP('sendonly'),slot:1});
 await assert.rejects(signal(camera,'castPeerOffer',{peer:peer2,sdp:SDP('sendonly'),slot:2}),{status:403});
 await signal(other,'castPeerOffer',{peer:peer2,sdp:SDP('sendonly'),slot:2});
 assert.equal((await signal(director,'castPeerDirector',{slot:1})).peer,peer);
 assert.equal((await signal(director,'castPeerDirector',{slot:2})).peer,peer2);
 await assert.rejects(signal(camera,'castPeerCamera',{peer:peer2,slot:2}),{status:403});
 await assert.rejects(signal(director,'castPeerAnswer',{peer,slot:2,sdp:SDP('recvonly')}),{status:409});
 await signal(director,'castPeerAnswer',{peer:peer2,slot:2,sdp:SDP('recvonly')});
 assert.equal((await signal(other,'castPeerCamera',{peer:peer2,slot:2})).answer,SDP('recvonly'));
 assert.equal((await signal(camera,'castPeerCamera',{peer,slot:1})).answer,'');
 await signal(other,'castPeerLeave',{peer:peer2,slot:2});
 assert.equal((await signal(director,'castPeerDirector',{slot:2})).peer,'');
 assert.equal((await signal(director,'castPeerDirector',{slot:1})).peer,peer);
 await assert.rejects(signal(camera,'castPeerOffer',{peer,sdp:SDP('sendonly'),slot:5}),{status:400});
});
