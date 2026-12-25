import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/messages.js';
import {hash,ownerDigest,threadKey,indexKey,GLOBAL,TTL,scripts} from '../lib/club-inbox-core.js';
import {clubInboxView,adminInboxView,createInboxRequest} from '../public/club-inbox.js';
const host='ks.test',origin='https://'+host,ta='a'.repeat(64),tb='b'.repeat(64),tc='c'.repeat(64),adminToken='d'.repeat(64);
const aKey='ks:fan:account:'+hash('a'),bKey='ks:fan:account:'+hash('b');
const fanA='ks_fan='+ta,fanB='ks_fan='+tb,legacy='ks_fan='+tc,admin='ks_session='+adminToken;
function mockRedis(){
 const kv=new Map(),sets=new Map(),zsets=new Map(),expiry=new Map();let conflict=false,migrate=false;
 function alive(k){if(expiry.has(k)&&expiry.get(k)<=Date.now()){kv.delete(k);sets.delete(k);zsets.delete(k);expiry.delete(k)}}
 const get=k=>{alive(k);return kv.get(k)??null};
 const put=(k,v,ttl)=>{kv.set(k,String(v));if(ttl)expiry.set(k,Date.now()+Number(ttl)*1000)};
 const del=k=>{kv.delete(k);sets.delete(k);zsets.delete(k);expiry.delete(k)};
 const smembers=k=>{alive(k);return [...(sets.get(k)||[])]};
 const expire=(k,ttl)=>expiry.set(k,Date.now()+Number(ttl)*1000);
 const zrem=(k,cut)=>{alive(k);for(const [a,n] of zsets.get(k)||[])if(n<=Number(cut))zsets.get(k).delete(a)};
 const zadd=(k,score,v)=>{alive(k);if(!zsets.has(k))zsets.set(k,new Map());zsets.get(k).set(v,Number(score))};
 function authorized(keys,mode){const account=get(keys[0]);if(!account||mode==='session'&&get(keys[1])!==keys[0])return false;if(mode==='legacy'&&JSON.parse(account).passwordHash)return false;return true}
 function evalScript(code,keys,args){
  if(code===scripts.rate){const n=Number(get(keys[0])||0)+1;put(keys[0],n,n===1?args[0]:null);return n;}
  const [acct,sess,idx,global,k,summary,lookup]=keys;
  if(migrate&&args[0]==='legacy'){migrate=false;put(acct,JSON.stringify({id:'legacy',passwordHash:'secured'}));}
  if(!authorized(keys,args[0]))return -1;
  if(code===scripts.create){
   const [,record,ttl,sum,localCap,cut,globalCap,now]=args;
   for(const old of smembers(idx))if(!get(old))sets.get(idx).delete(old);
   zrem(global,cut);if(smembers(idx).length>=Number(localCap)||(zsets.get(global)?.size||0)>=Number(globalCap))return -2;
   if(get(k)||get(lookup))return -3;
   put(k,record,ttl);put(summary,sum,ttl);put(lookup,k,ttl);if(!sets.has(idx))sets.set(idx,new Set());sets.get(idx).add(k);expire(idx,ttl);zadd(global,now,k);expire(global,ttl);return 1;
  }
  if(code===scripts.update){
   if(conflict){conflict=false;return 0}
   const [,old,next,sum,ttl,action,now]=args;
   if(get(lookup)!==k||!get(k))return -4;if(get(k)!==old)return 0;
   if(action==='read'){const remain=Math.floor((expiry.get(k)-Date.now())/1000);if(remain<1)return -4;put(k,next);put(summary,sum,remain)}else{put(k,next,ttl);put(summary,sum,ttl);put(lookup,k,ttl);if(!sets.has(idx))sets.set(idx,new Set());sets.get(idx).add(k);expire(idx,ttl);zadd(global,now,k);expire(global,ttl)}
   return 1;
  }
  throw Error('Unknown script')
 }
 async function fetcher(url,o){assert.equal(url,'https://redis.invalid');const [cmd,...args]=JSON.parse(o.body);let result;
  if(cmd==='GET')result=get(args[0]);else if(cmd==='MGET')result=args.map(get);else if(cmd==='SMEMBERS')result=smembers(args[0]);else if(cmd==='ZREMRANGEBYSCORE'){zrem(args[0],args[2]);result=0}else if(cmd==='ZREVRANGE'){alive(args[0]);result=[...(zsets.get(args[0])||[])].sort((a,b)=>b[1]-a[1]).map(x=>x[0]).slice(Number(args[1]),Number(args[2])+1)}
  else if(cmd==='EVAL'){const [code,n,...rest]=args;result=evalScript(code,rest.slice(0,n),rest.slice(n))}else throw Error('Unexpected command');
  return {ok:true,json:async()=>({result})}}
 return {get,put,del,sets,zsets,expiry,fetcher,conflict:()=>conflict=true,migrate:()=>migrate=true};
}
function req({method='POST',body={},query={},cookie='',ori=origin}={}){const res={headers:{},setHeader(k,v){this.headers[k]=v},status(s){this.code=s;return this},json(v){this.body=v;return this}};return handler({method,body,query,headers:{cookie,host,origin:ori,'sec-fetch-site':'same-origin'}},res).then(()=>res)}
const post=(scope,action,cookie,fields={})=>req({body:{scope,action,...fields},cookie});
const get=(scope,cookie,id)=>req({method:'GET',query:{scope,...(id?{id}:{})},cookie});
async function harness(fn){const mock=mockRedis(),real=global.fetch,realNow=Date.now,old={...process.env};process.env.UPSTASH_REDIS_REST_URL='https://redis.invalid';process.env.UPSTASH_REDIS_REST_TOKEN='x';global.fetch=mock.fetcher;let now=Date.parse('2026-12-25T19:00:00Z');Date.now=()=>now;
 mock.put(aKey,JSON.stringify({id:'one',fullName:'Gizli Ad',email:'x@example.com',passwordHash:'secret'}));mock.put(bKey,JSON.stringify({id:'two',fullName:'Gizli İki',passwordHash:'secret'}));mock.put('ks:fan:session:'+hash(ta),aKey);mock.put('ks:fan:session:'+hash(tb),bKey);mock.put('ks:fan:member:'+hash(tc),JSON.stringify({id:'legacy'}));mock.put('kayaliogluspor:session:'+hash(adminToken),'1');
 try{await fn(mock,n=>{now+=n})}finally{global.fetch=real;Date.now=realNow;for(const k of ['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'])old[k]===undefined?delete process.env[k]:process.env[k]=old[k]}
}
test('private end-to-end message, actual admin reply, unread/read, close; cross-account 404 and no PII',async()=>harness(async(mock,advance)=>{
 assert.equal((await get('admin',fanA)).code,401);assert.equal((await get('fan','')).code,401);
 assert.equal((await req({body:{scope:'fan',action:'new',subject:'Konu',text:'Merhaba'},cookie:fanA,ori:'https://other.test'})).code,403);
 assert.equal((await post('fan','new',fanA,{subject:'Konu',text:'mail x@example.com'})).code,400);
 let r=await post('fan','new',fanA,{subject:'Kulüp forması',text:'Formanın bedeni var mı?'});assert.equal(r.code,200);const id=r.body.thread.id;
 assert.equal(r.body.thread.messages[0].role,'fan');assert.equal(r.body.thread.unread,0);
 assert.equal((await get('fan',fanA)).body.threads.length,1);
 assert.equal((await get('fan',fanB)).body.threads.length,0);
 assert.equal((await get('fan',fanB,id)).code,404);
 assert.equal((await post('fan','reply',fanB,{id,text:'Başka üye'})).code,404);
 r=await get('admin',admin);assert.equal(r.body.unreadCount,1);assert.equal(r.body.threads[0].messages,undefined);assert.match(r.body.threads[0].alias,/^Taraftar-[A-F0-9]{8}$/);
 for(const secret of ['Gizli Ad','x@example.com',aKey])assert.ok(!JSON.stringify(r.body).includes(secret));
 const k=threadKey(ownerDigest(aKey),id),expires=mock.expiry.get(k);advance(1000);
 r=await post('admin','read',admin,{id});assert.equal(r.body.thread.unread,0);assert.equal(mock.expiry.get(k),expires);
 mock.conflict();r=await post('admin','reply',admin,{id,text:'Beden bilgisi yakında paylaşılacaktır.'});assert.equal(r.code,200);assert.equal(r.body.thread.messages.length,2);assert.equal(r.body.thread.messages[1].role,'club');
 assert.equal((await get('fan',fanA)).body.unreadCount,1);assert.equal((await get('admin',admin)).body.unreadCount,0);
 r=await post('fan','read',fanA,{id});assert.equal(r.body.thread.unread,0);assert.equal(r.body.thread.messages[1].text,'Beden bilgisi yakında paylaşılacaktır.');
 assert.equal((await post('fan','close',fanA,{id})).code,403);assert.equal((await post('admin','close',admin,{id})).body.thread.status,'closed');
 assert.equal((await post('fan','reply',fanA,{id,text:'Yeniden mesaj'})).code,409);
 assert.equal((await get('fan',fanA,id)).headers['Cache-Control'],'private, no-store');
}));
test('per-thread TTL, global index expiry, and legacy bearer migration race fail closed',async()=>harness(async(mock,advance)=>{
 mock.migrate();assert.equal((await post('fan','new',legacy,{subject:'Konu',text:'Eski hesap'})).code,401);
 let a=await post('fan','new',fanA,{subject:'İlk mesaj',text:'Birinci görüşme'}),id=a.body.thread.id;
 advance(30*86400000);
 await post('fan','new',fanA,{subject:'İkinci mesaj',text:'Başka görüşme'});
 advance(61*86400000);
 assert.equal((await get('fan',fanA,id)).code,404);
 assert.equal((await get('fan',fanA)).body.threads.length,1);
 assert.equal((await get('admin',admin)).body.threads.length,1);
 advance(30*86400000);assert.equal((await get('admin',admin)).body.threads.length,0);assert.equal(mock.zsets.has(GLOBAL),false);
}));
class El{constructor(tag,cls,...children){this.tag=tag;this.cls=cls;this.children=children.flat();this.listeners={};this.value='';this.textContent='';this.isConnected=true}append(...c){this.children.push(...c)}replaceChildren(...c){this.children=c.flat()}setAttribute(k,v){this[k]=v}}
const walk=x=>x instanceof El?[x,...x.children.flatMap(walk)]:[x];
test('DOM shows login prompt and private inbox calls own scope/read badge, admin scope separated',async()=>{
 const E=(...a)=>new El(...a),button=(label,fn)=>Object.assign(new El('button','',label),{click:fn}),calls=[],counts=[];
 const thread={id:'a'.repeat(24),subject:'Konu',status:'open',created:'2026-12-25T19:00:00Z',updated:'2026-12-25T19:00:00Z',unread:1,alias:'Taraftar-ABCDEF12',messages:[{role:'club',text:'Gerçek yönetim yanıtı',created:'2026-12-25T19:00:00Z'}]};
 const fetcher=async(url,opt)=>{const body=opt.body?JSON.parse(opt.body):null;calls.push({url,body,opt});return {ok:true,json:async()=>body?.action==='read'?{ok:true,thread:{...thread,unread:0}}:url.includes('&id=')?{thread}:({threads:[{...thread,unread:calls.some(c=>c.body?.action==='read')?0:1}],unreadCount:calls.some(c=>c.body?.action==='read')?0:1})}};
 const loggedOut=clubInboxView({E,button,member:null,fetcher});assert.ok(walk(loggedOut).some(x=>x==='Taraftar üyeliği'));
 const root=clubInboxView({E,button,member:{id:'one'},fetcher,onUnread:n=>counts.push(n)});
 await new Promise(r=>setTimeout(r,0));assert.ok(calls.some(c=>c.url==='/api/messages?scope=fan'));assert.equal(counts.at(-1),1);
 const open=walk(root).find(x=>x instanceof El&&x.tag==='button'&&String(x.children[0]).startsWith('Konu'));
 await open.click();assert.ok(walk(root).some(x=>x==='Gerçek yönetim yanıtı'));assert.equal(counts.at(-1),0);
 const manager=adminInboxView({E,button,fetcher});await new Promise(r=>setTimeout(r,0));assert.ok(calls.some(c=>c.url==='/api/messages?scope=admin'));
 assert.ok(calls.every(c=>c.opt.cache==='no-store'&&c.opt.credentials==='same-origin'));
});
test('detached inbox does not mark thread read or set stale account badge; manual refresh updates open detail',async()=>{
 const E=(...a)=>new El(...a),button=(label,fn)=>Object.assign(new El('button','',label),{click:fn}),counts=[],calls=[];
 let releaseDetail,hold=false,revision=0;
 const thread={id:'c'.repeat(24),subject:'Konu yenile',status:'open',created:'2026-12-25T19:00:00Z',updated:'2026-12-25T19:00:00Z',unread:1,alias:'Taraftar-ABCDEF12'};
 const fetcher=async(url,opt)=>{
  const body=opt.body?JSON.parse(opt.body):null;calls.push({url,body});
  if(url.includes('&id=')&&hold){await new Promise(r=>releaseDetail=r)}
  const detail={...thread,unread:body?.action==='read'?0:1,messages:[{role:'club',text:'Yanıt '+revision,created:thread.created}]};
  return {ok:true,json:async()=>body?.action==='read'?{thread:detail}:url.includes('&id=')?{thread:detail}:{threads:[thread],unreadCount:1}}
 };
 let root=clubInboxView({E,button,member:{id:'x'},fetcher,onUnread:n=>counts.push(n)});
 await new Promise(r=>setTimeout(r,0));
 let open=walk(root).find(x=>x instanceof El&&x.tag==='button'&&String(x.children[0]).startsWith('Konu yenile'));
 await open.click();assert.ok(walk(root).some(x=>x==='Yanıt 0'));
 revision=1;const refresh=walk(root).find(x=>x instanceof El&&x.tag==='button'&&x.children[0]==='Mesajları yenile');await refresh.click();
 assert.ok(walk(root).some(x=>x==='Yanıt 1'));
 hold=true;open=walk(root).find(x=>x instanceof El&&x.tag==='button'&&String(x.children[0]).startsWith('Konu yenile'));
 const beforePosts=calls.filter(x=>x.body?.action==='read').length,beforeCounts=counts.length,pending=open.click();
 await Promise.resolve();root.isConnected=false;releaseDetail();await pending;
 assert.equal(calls.filter(x=>x.body?.action==='read').length,beforePosts);assert.equal(counts.length,beforeCounts);
});
