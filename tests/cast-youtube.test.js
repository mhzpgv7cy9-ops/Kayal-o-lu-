import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCastYouTubeHandler} from '../api/cast-youtube.js';
import {castYouTubeAuthUrl} from '../public/cast-youtube.js';
const domain='kayaliogluspor.vercel.app',origin='https://'+domain,admin='a'.repeat(64),other='b'.repeat(64),owner=createHash('sha256').update(admin).digest('hex'),owner2=createHash('sha256').update(other).digest('hex');
const channel='UC5hDAWoPiNP-qc9fmiwo7CA',foreign='UC'+'d'.repeat(22),scope='https://www.googleapis.com/auth/youtube.force-ssl';
const env={GOOGLE_YOUTUBE_CLIENT_ID:'123-abc.apps.googleusercontent.com',GOOGLE_YOUTUBE_CLIENT_SECRET:'GOCSPX-TESTONLY-CREDENTIAL-1234',GOOGLE_YOUTUBE_REDIRECT_URI:origin+'/api/cast-youtube'};
const token='fake-google-access-token-for-test',streamKey='fake-stream-key-test-only',streamId='stream-owned';
function mock(){
 let live='ready',streamState='ready',streamHealth='good',privacy='private',bound='',broadcastChannel=channel,missingDashStream=false,clock=1234567890000,failBind=false,tokenError=null,ingestionAddress='http://upload.youtube.com/dash_upload?cid=opaque-secret-id&copy=0&file=',ingestionName='';const data=new Map([['kayaliogluspor:session:'+owner,'1'],['kayaliogluspor:session:'+owner2,'1']]),requests=[],ttls=new Map();
 async function redis(cmd,...args){
  if(cmd==='GET'){if((ttls.get(args[0])??Infinity)<=clock){data.delete(args[0]);ttls.delete(args[0])}return data.get(args[0])??null;}
  if(cmd==='SET'){if(args.includes('NX')&&data.has(args[0]))return null;data.set(args[0],args[1]);if(args.includes('EX'))ttls.set(args[0],clock+1000*Number(args[args.indexOf('EX')+1]));return 'OK'}
  if(cmd==='DEL'){for(const k of args){data.delete(k);ttls.delete(k)}return 1}
  if(cmd==='EVAL'){
   const [script,n,...tail]=args,keys=tail.slice(0,n),argv=tail.slice(n);
   if(script.startsWith('-- ks-yt-rate'))return 1;
   if(script.startsWith('-- ks-yt-dash-promote')){if(await redis('GET',keys[0])!==argv[0])return 0;await redis('SET',keys[0],argv[0],'EX',argv[1]);return 1}
   if(script.startsWith('-- ks-yt-unlock')){if(data.get(keys[0])!==argv[0])return 0;data.delete(keys[0]);return 1}
   if(script.startsWith('-- ks-yt-refresh')){if(await redis('GET',keys[0])!==argv[0]||!await redis('GET',keys[1]))return 0;await redis('SET',keys[0],argv[1],'EX',argv[2]);return 1}
   if(script.startsWith('-- ks-yt-expired')){if(await redis('GET',keys[0])!==argv[0])return 0;return redis('DEL',keys[0])}
   if(script.startsWith('-- ks-yt-remember')){if(!await redis('GET',keys[0])||await redis('GET',keys[1])!==argv[0])return 0;const bound=await redis('GET',keys[2]);if(bound&&bound!==argv[1])return 0;ttls.set(keys[1],clock+1000*Number(argv[2]));await redis('SET',keys[2],argv[1],'EX',argv[2]);return 1}
   if(script.startsWith('-- ks-yt-restore')){if(await redis('GET',keys[0])!==argv[0]||await redis('GET',keys[1])||!await redis('GET',keys[2])||await redis('GET',keys[3])!==argv[1]||await redis('GET',keys[4]))return 0;await redis('SET',keys[4],argv[2],'EX',argv[4]);await redis('SET',keys[0],argv[3],'EX',argv[4]);await redis('DEL',keys[3],keys[5]);return 1}
   if(script.startsWith('-- ks-yt-forget')){if(await redis('GET',keys[0])!==argv[0]||(argv[0]!==argv[1]&&await redis('GET',keys[1])))return 0;await redis('DEL',keys[0],keys[2],keys[3]);return 1}
   if(script.startsWith('-- ks-yt-start')){if(!data.get(keys[0]))return 0;data.set(keys[1],argv[0]);data.set(keys[2],argv[1]);data.delete(keys[3]);return 1}
   if(script.startsWith('-- ks-yt-launch')){if(data.get(keys[0])!==argv[0]||data.get(keys[1])!==argv[1]||!data.get(keys[2])||!data.get(keys[3]))return 0;data.delete(keys[0]);return 1}
   if(script.startsWith('-- ks-yt-consume')){if(data.get(keys[0])!==argv[0]||data.get(keys[1])!==argv[1]||!data.get(keys[2]))return 0;data.delete(keys[0]);return 1}
   if(script.startsWith('-- ks-yt-finish')){if(data.get(keys[0])!==argv[0]||!data.get(keys[1]))return 0;await redis('SET',keys[2],argv[1],'EX',argv[2]);data.delete(keys[0]);data.delete(keys[3]);return 1}
   if(script.startsWith('-- ks-yt-failure')){if(data.get(keys[0])!==argv[0])return 0;data.delete(keys[0]);data.set(keys[1],argv[1]);return 1}
  }throw Error('Unexpected Redis command '+cmd)
 }
 async function fetchImpl(value,options){
  const u=new URL(value),form=typeof options.body==='string'?new URLSearchParams(options.body):null;
  requests.push({url:u,options,form});
  let result;
  if(u.origin==='https://oauth2.googleapis.com'){if(tokenError)return {ok:false,status:401,json:async()=>({error:tokenError,error_description:'private secret must not be revealed'})};assert.equal(form.get('client_secret'),env.GOOGLE_YOUTUBE_CLIENT_SECRET);assert.ok(['authorization_code','refresh_token'].includes(form.get('grant_type')));result={access_token:token,refresh_token:'fake-refresh-token-test-only',expires_in:3600,scope};}
  else if(u.pathname.endsWith('/channels')){assert.equal(options.headers.Authorization,'Bearer '+token);assert.equal(u.searchParams.get('mine'),'true');result={items:[{id:channel,snippet:{title:'Club TV'}}]}}
  else if(['upload.youtube.com','a.upload.youtube.com','b.upload.youtube.com'].includes(u.hostname)){assert.equal(u.protocol,'https:');assert.equal(options.method,'PUT');assert.equal(options.redirect,'error');assert.ok(Buffer.isBuffer(options.body));streamState='active';return {ok:true,status:200,json:async()=>({})}}
  else if(options.method==='DELETE'&&['/youtube/v3/liveBroadcasts','/youtube/v3/liveStreams'].includes(u.pathname)){assert.ok(['broadcast-owned','dash-owned'].includes(u.searchParams.get('id')));return {ok:true,status:204,json:async()=>null}}
  else if(u.pathname.endsWith('/liveBroadcasts/bind')){if(failBind)return {ok:false,status:400,json:async()=>({error:{errors:[]}})};bound=u.searchParams.get('streamId');result={id:'broadcast-owned',contentDetails:{boundStreamId:bound}}}
  else if(u.pathname.endsWith('/liveBroadcasts/transition')){live=u.searchParams.get('broadcastStatus');result={id:'broadcast-owned',status:{lifeCycleStatus:live,privacyStatus:privacy}}}
  else if(u.pathname.endsWith('/liveBroadcasts')){if(options.method==='POST'){const p=JSON.parse(options.body);privacy=p.status.privacyStatus;assert.equal(p.contentDetails.enableAutoStart,false);result={id:'broadcast-owned',snippet:{channelId:channel},status:{privacyStatus:privacy}}}else if(options.method==='PUT'){const p=JSON.parse(options.body);assert.equal(u.searchParams.get('part'),'status');assert.deepEqual(Object.keys(p).sort(),['id','status']);assert.equal(p.id,'broadcast-owned');assert.deepEqual(Object.keys(p.status),['privacyStatus']);privacy=p.status.privacyStatus;result={id:'broadcast-owned',status:{privacyStatus:privacy,lifeCycleStatus:live}}}else result={items:[{id:'broadcast-owned',snippet:{channelId:broadcastChannel},status:{privacyStatus:privacy,lifeCycleStatus:live},contentDetails:{boundStreamId:bound}}]}}
  else if(u.pathname.endsWith('/liveStreams')&&options.method==='POST'){const p=JSON.parse(options.body);assert.equal(p.cdn.ingestionType,'dash');assert.equal(p.contentDetails.isReusable,false);result={id:'dash-owned',snippet:{channelId:channel},cdn:{ingestionType:'dash',ingestionInfo:{ingestionAddress,streamName:ingestionName}}}}
  else if(u.pathname.endsWith('/liveStreams')&&u.searchParams.get('id')==='dash-owned'){result={items:missingDashStream?[]:[{id:'dash-owned',snippet:{channelId:channel},status:{streamStatus:streamState,healthStatus:{status:streamHealth,configurationIssues:streamHealth==='noData'?[{type:'videoMissing',description:'private value must not be leaked'}]:[]}},contentDetails:{isReusable:false}}]}}
  else if(u.pathname.endsWith('/liveStreams')){
   assert.equal(options.headers.Authorization,'Bearer '+token);
   const item=(id,channelId,key)=>({id,snippet:{title:'Match stream',channelId},cdn:{ingestionType:'rtmp',ingestionInfo:{rtmpsIngestionAddress:'rtmps://a.rtmps.youtube.com:443/live2',streamName:key}},status:{streamStatus:'ready'}});
   if(u.searchParams.has('mine')){assert.equal(u.searchParams.get('mine'),'true');assert.ok(!u.searchParams.get('fields').includes('streamName'));result={items:[item(streamId,channel,streamKey),item('foreign',foreign,'foreign-key')]}}
   else{assert.ok(u.searchParams.get('fields').includes('streamName'));result={items:[u.searchParams.get('id')==='foreign'?item('foreign',foreign,'foreign-key'):item(streamId,channel,streamKey)]}}
  }else throw Error('Unexpected external request');
  return {ok:true,status:200,json:async()=>result}
 }
 const handler=createCastYouTubeHandler({env,redis,fetchImpl,now:()=>clock});
 async function invoke(action,{tokenValue=admin,requestOrigin=origin,method='POST',flowCookie='',rememberCookie='',query={},body={}}={}){
  const req={method,query:{...(action?{action}:{}),...query},headers:{host:domain,...(requestOrigin?{origin:requestOrigin}:{}),cookie:[tokenValue?'ks_session='+tokenValue:'',flowCookie,rememberCookie].filter(Boolean).join('; ')},body};
  const result={status:0,headers:{},data:null},res={setHeader(k,v){result.headers[k]=v},status(n){result.status=n;return this},json(data){result.data=data;return this},end(){return this}};
  await handler(req,res);return result
 }
 const begin=async()=>{const response=await invoke('start'),url=new URL(response.data.authorizationUrl),flowCookie=response.headers['Set-Cookie'].split(';')[0];return {response,url,state:url.searchParams.get('state'),flowCookie}};
 const finish=async(flow,overrides={})=>invoke('',{method:'GET',tokenValue:'',requestOrigin:'',flowCookie:flow.flowCookie,query:{state:flow.state,code:'authorization-test-code'},...overrides});
 return {data,ttls,requests,invoke,begin,finish,redis,fetchImpl,advance:ms=>clock+=ms,setLifecycle:v=>live=v,setPrivacy:v=>privacy=v,setBound:v=>bound=v,setBroadcastChannel:v=>broadcastChannel=v,setMissingStream:v=>missingDashStream=v,setHealth:v=>streamHealth=v,failBinding:()=>failBind=true,failToken:v=>tokenError=v,setIngest:(url,name='')=>{ingestionAddress=url;ingestionName=name}}
}
test('OAuth least-scope setup URL and strict origin; callback owner works without Strict cookie',async()=>{
 const m=mock();
 assert.equal((await m.invoke('start',{tokenValue:''})).status,401);
 assert.equal((await m.invoke('start',{requestOrigin:'https://evil.invalid'})).status,403);
 const flow=await m.begin();assert.equal(flow.response.status,200);assert.equal(castYouTubeAuthUrl(flow.url.href),flow.url.href);
 assert.equal(flow.url.searchParams.get('scope'),scope);assert.equal(flow.url.searchParams.get('access_type'),'offline');assert.equal(flow.url.searchParams.get('code_challenge_method'),'S256');assert.match(flow.response.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax/);
 assert.equal(flow.url.searchParams.get('redirect_uri'),env.GOOGLE_YOUTUBE_REDIRECT_URI);
 const bad=await m.finish(flow,{flowCookie:'ks_youtube_flow='+'0'.repeat(64)});assert.equal(bad.status,303);assert.equal(m.requests.length,0);
 const callback=await m.finish(flow);assert.equal(callback.status,303);assert.equal(callback.headers.Location,'/cast-youtube-result.html');assert.match(callback.headers['Cache-Control'],/no-store/);
 const exchange=m.requests.find(x=>x.form);assert.equal(createHash('sha256').update(exchange.form.get('code_verifier')).digest('base64url'),flow.url.searchParams.get('code_challenge'));
 const calls=m.requests.length;await m.finish(flow);assert.equal(m.requests.length,calls);
 const status=await m.invoke('status');assert.equal(status.status,200);assert.equal(status.data.connected,true);assert.deepEqual(status.data.channels,[{id:channel,title:'Club TV'}]);assert.ok(!JSON.stringify(status).includes(token));
 assert.ok(!JSON.stringify([...m.data]).includes(token));assert.ok(!JSON.stringify([...m.data]).includes(streamKey));
 assert.equal((await m.invoke('status',{tokenValue:other})).data.connected,false)
});
test('owned stream list is sanitized; exact stream key retrieval private and explicit only',async()=>{
 const m=mock();await m.finish(await m.begin());
 assert.equal((await m.invoke('streams',{tokenValue:other})).status,401);
 const list=await m.invoke('streams');assert.equal(list.status,200);assert.deepEqual(list.data.streams.map(r=>r.id),[streamId]);assert.ok(!JSON.stringify(list).includes(streamKey));
 assert.equal((await m.invoke('key',{body:{streamId:'foreign'}})).status,404);
 assert.equal((await m.invoke('key',{body:{streamId:'../../bad'}})).status,400);
 const key=await m.invoke('key',{body:{streamId}});assert.equal(key.status,200);assert.equal(key.data.streamKey,streamKey);assert.equal(key.data.ingestionAddress,'rtmps://a.rtmps.youtube.com:443/live2');assert.match(key.headers['Cache-Control'],/private, no-store/);
 assert.ok(!JSON.stringify([...m.data]).includes(streamKey));
 await m.invoke('disconnect');assert.equal((await m.invoke('status')).data.connected,false);assert.equal((await m.invoke('key',{body:{streamId}})).status,401);
});
test('disconnect cancels pending flow and revoked admin session blocks callback token exchange',async()=>{
 const m=mock();const f=await m.begin();await m.invoke('disconnect');await m.finish(f);assert.equal(m.requests.length,0);
 const flow=await m.begin();m.data.delete('kayaliogluspor:session:'+owner);await m.finish(flow);assert.equal(m.requests.length,0);
});
test('unsupported configuration returns explicit status and no auth URL; phishing link rejected',async()=>{
 const m=mock(),handler=createCastYouTubeHandler({env:{},redis:m.redis,fetchImpl:m.fetchImpl});
 let result;const res={setHeader(){},status(n){this.code=n;return this},json(v){result=v;return this}};
 await handler({method:'POST',query:{action:'status'},headers:{host:domain,origin,cookie:'ks_session='+admin}},res);
 assert.equal(res.code,422);assert.equal(result.configured,false);assert.equal(result.connected,false);assert.match(result.error,/GOOGLE_YOUTUBE_CLIENT_ID eksik/);
 assert.equal(castYouTubeAuthUrl('https://evil.invalid/o/oauth2/v2/auth'),'');assert.equal(castYouTubeAuthUrl('https://accounts.google.com/other'),'')
});

test('private DASH prepare, segment bounds, active gate, refresh, owner stop',async()=>{
 const m=mock();await m.finish(await m.begin());
 const params={channelId:channel,title:'Test match',confirm:true,container:'webm',codecs:'vp8,opus'};
 assert.equal((await m.invoke('dashPrepare',{body:{...params,confirm:false}})).status,400);
 assert.equal((await m.invoke('dashPrepare',{body:{...params,channelId:foreign}})).status,400);
 const made=await m.invoke('dashPrepare',{body:params});assert.equal(made.status,200);const id=made.data.sessionId;assert.match(id,/^[a-f0-9]{64}$/);assert.equal(made.data.privacy,'private');assert.ok(!JSON.stringify(made).includes('opaque-secret-id'));
 assert.equal((await m.invoke('dashStart',{body:{sessionId:id,confirm:true}})).status,409);
 assert.equal((await m.invoke('dashUpload',{tokenValue:other,body:{sessionId:id,kind:'init',base64:'AQID'}})).status,404);
 assert.equal((await m.invoke('dashUpload',{body:{sessionId:id,kind:'media',number:-1,base64:'AQID'}})).status,400);
 assert.equal((await m.invoke('dashUpload',{body:{sessionId:id,kind:'init',base64:'?bad'}})).status,400);
 assert.equal((await m.invoke('dashUpload',{body:{sessionId:id,kind:'init',base64:'AQID'}})).status,200);
 assert.equal((await m.invoke('dashUpload',{body:{sessionId:id,kind:'manifest',startNumber:1}})).status,200);
 assert.equal((await m.invoke('dashUpload',{body:{sessionId:id,kind:'media',number:1,base64:Buffer.alloc(1024*1024,1).toString('base64')}})).status,200);
 assert.equal((await m.invoke('dashStatus',{body:{sessionId:id}})).data.canStart,true);
 assert.equal((await m.invoke('dashStart',{body:{sessionId:id,confirm:true}})).data.status,'live');
 m.advance(3700000);assert.equal((await m.invoke('dashStatus',{body:{sessionId:id}})).status,200);
 assert.ok(m.requests.some(x=>x.form?.get('grant_type')==='refresh_token'));
 assert.equal((await m.invoke('disconnect')).status,409);
 const status=await m.invoke('status');assert.equal(status.data.activeDash.sessionId,id);assert.equal(status.data.activeDash.privacy,'private');assert.ok(!JSON.stringify(status).includes('opaque-secret-id'));assert.equal((await m.invoke('status',{tokenValue:other})).data.activeDash,null);
 m.setLifecycle('liveStarting');assert.equal((await m.invoke('dashStop',{body:{sessionId:id}})).data.status,'stopping');assert.equal((await m.invoke('dashUpload',{body:{sessionId:id,kind:'media',number:2,base64:'AQID'}})).status,409);
 m.setLifecycle('completeStarting');assert.equal((await m.invoke('dashStop',{body:{sessionId:id}})).data.status,'stopping');m.setLifecycle('complete');
 assert.equal((await m.invoke('dashStop',{body:{sessionId:id}})).data.status,'stopped');assert.equal((await m.invoke('dashStop',{body:{sessionId:id}})).data.status,'stopped');assert.equal((await m.invoke('dashStatus',{body:{sessionId:id}})).data.status,'stopped');
 assert.equal((await m.invoke('dashUpload',{body:{sessionId:id,kind:'media',number:2,base64:'AQID'}})).status,404);
 assert.ok(!JSON.stringify([...m.data]).includes('opaque-secret-id'));
});

test('prepare failure deletes only freshly created verified non-live resources',async()=>{
 const m=mock();await m.finish(await m.begin());m.failBinding();
 const result=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Bind failure',confirm:true}});
 assert.notEqual(result.status,200);
 const deleted=m.requests.filter(x=>x.options.method==='DELETE').map(x=>x.url.searchParams.get('id'));
 assert.deepEqual(deleted,['broadcast-owned','dash-owned']);
 assert.equal((await m.invoke('status')).data.activeDash,null);
});

test('invalid OAuth values are diagnosed only to admins without including secret values',async()=>{const m=mock(),bad='not-a-client-id-exposed-test',handler=createCastYouTubeHandler({env:{...env,GOOGLE_YOUTUBE_CLIENT_ID:bad},redis:m.redis,fetchImpl:m.fetchImpl});let result;const res={setHeader(){},status(n){this.code=n;return this},json(v){result=v;return this}};await handler({method:'POST',query:{action:'status'},headers:{host:domain,origin,cookie:'ks_session='+admin}},res);assert.equal(res.code,422);assert.match(result.error,/GOOGLE_YOUTUBE_CLIENT_ID biçimi hatalı/);assert.doesNotMatch(JSON.stringify(result),new RegExp(bad));await handler({method:'POST',query:{action:'status'},headers:{host:domain,origin,cookie:''}},res);assert.equal(res.code,401);assert.doesNotMatch(JSON.stringify(result),/GOOGLE_YOUTUBE_CLIENT_ID/)});

test('Google callback reports exact safe provider category without exposing credentials or Google description',async()=>{const m=mock();m.failToken('invalid_client');await m.finish(await m.begin());const result=await m.invoke('status');assert.equal(result.data.connected,false);assert.match(result.data.message,/invalid_client/);assert.match(result.data.message,/\*\*\*\*1234/);assert.doesNotMatch(JSON.stringify(result),/private secret must not be revealed|GOCSPX-TESTONLY-CREDENTIAL|authorization-test-code/);const otherStatus=await m.invoke('status',{tokenValue:other});assert.equal(otherStatus.data.message,'')});

test('unauthorized OAuth client is distinct from invalid client and credential masks stay private',async()=>{const m=mock();m.failToken('unauthorized_client');await m.finish(await m.begin());const r=await m.invoke('status');assert.match(r.data.message,/unauthorized_client/);assert.doesNotMatch(JSON.stringify(r),/1234|GOCSPX|invalid_client/);assert.equal((await m.invoke('status',{tokenValue:''})).status,401);assert.equal((await m.invoke('status',{tokenValue:other})).data.message,'')});

test('YouTube lettered DASH hosts and separately returned stream names are accepted over HTTPS',async()=>{for(const url of ['https://a.upload.youtube.com/http_upload_dash?cid=opaque-secret-id&copy=0&file=','https://a.upload.youtube.com/dash/upload/?cid=opaque-secret-id&copy=0&file=','https://a.upload.youtube.com/dash_upload?cid=opaque-secret-id&copy=0&file=','http://b.upload.youtube.com/dash_upload?copy=1','https://upload.youtube.com/dash_upload?cid=opaque-secret-id']){const m=mock();m.setIngest(url,'opaque-secret-id');await m.finish(await m.begin());const m1=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Private test',confirm:true}});assert.equal(m1.status,200,JSON.stringify(m1.data));const upload=await m.invoke('dashUpload',{body:{sessionId:m1.data.sessionId,kind:'manifest',startNumber:1}});assert.equal(upload.status,200);const req=m.requests.find(r=>r.options.method==='PUT');assert.equal(req.url.protocol,'https:');assert.equal(req.url.searchParams.get('cid'),'opaque-secret-id');assert.equal(req.url.searchParams.get('file'),'dash.mpd');assert.equal(req.url.pathname,new URL(url).pathname);assert.doesNotMatch(JSON.stringify(m1),/opaque-secret-id/)}});

test('DASH input remains limited to exact YouTube endpoints and rejects hostile URL or credential without disclosing it',async()=>{for(const url of ['https://upload.youtube.com.evil.test/dash_upload?cid=secret-leak-please-not&copy=0&file=','https://a.upload.youtube.com/http_upload_hls?cid=secret-leak-please-not','https://a.upload.youtube.com/dash_upload?cid=secret-leak-please-not&cid=twice','https://user:pass@a.upload.youtube.com/dash_upload?cid=secret-leak-please-not','https://a.upload.youtube.com/dash_upload?cid=secret-leak-please-not&file=other.webm','https://a.upload.youtube.com/dash_upload?cid=secret-leak-please-not&other=1']){const m=mock();m.setIngest(url);await m.finish(await m.begin());const result=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Private test',confirm:true}});assert.equal(result.status,409);assert.match(result.data.error,/DASH adresi doğrulanamadı/);assert.doesNotMatch(JSON.stringify(result),/secret-leak-please-not|evil.test|user:pass/);assert.equal(m.requests.filter(r=>r.options.method==='PUT').length,0)}});

test('noData is not a live signal, and cancelled test drafts are removed',async()=>{const m=mock();await m.finish(await m.begin());const made=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Private test',confirm:true}});const sessionId=made.data.sessionId;m.setHealth('noData');await m.invoke('dashUpload',{body:{sessionId,kind:'manifest',startNumber:1,initialization:'AQID'}});const manifest=m.requests.find(r=>r.options.method==='PUT');assert.match(manifest.options.body.toString(),/initialization="data:video\/webm;base64,AQID"/);const status=await m.invoke('dashStatus',{body:{sessionId}});assert.equal(status.data.canStart,false);assert.equal(status.data.signalReady,false);assert.deepEqual(status.data.issues,['videoMissing']);assert.doesNotMatch(JSON.stringify(status),/private value/);assert.equal((await m.invoke('dashStart',{body:{sessionId,confirm:true}})).status,409);m.setLifecycle('live');assert.notEqual((await m.invoke('dashStatus',{body:{sessionId}})).data.status,'live');m.setLifecycle('ready');const stopped=await m.invoke('dashStop',{body:{sessionId}});assert.equal(stopped.data.status,'stopped');assert.equal(stopped.data.lifecycleStatus,'cancelled');assert.ok(m.requests.some(r=>r.options.method==='DELETE'&&r.url.pathname.endsWith('liveBroadcasts')));assert.equal(stopped.data.draftRemaining,false)});

test('Full HD output is declared to YouTube and MPD at actual 1080p60; arbitrary dimensions rejected',async()=>{const m=mock();await m.finish(await m.begin());const opts={channelId:channel,title:'Full HD test',confirm:true,width:1920,height:1080,frameRate:60};assert.equal((await m.invoke('dashPrepare',{body:{...opts,frameRate:50}})).status,400);const made=await m.invoke('dashPrepare',{body:opts});assert.equal(made.status,200);const create=m.requests.find(r=>r.url.pathname.endsWith('/liveStreams')&&r.options.method==='POST');assert.equal(JSON.parse(create.options.body).cdn.resolution,'1080p');assert.equal(JSON.parse(create.options.body).cdn.frameRate,'60fps');await m.invoke('dashUpload',{body:{sessionId:made.data.sessionId,kind:'manifest',initialization:'AQID'}});const xml=m.requests.find(r=>r.options.method==='PUT').options.body.toString();assert.match(xml,/width="1920" height="1080" bandwidth="5100000" frameRate="60"/)});

test('stop idempotently verifies completed owned broadcast after YouTube detaches and removes stream',async()=>{const m=mock();await m.finish(await m.begin());const made=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Stop detached test',confirm:true}});const sessionId=made.data.sessionId;m.setLifecycle('complete');m.setBound('');m.setMissingStream(true);assert.equal((await m.invoke('dashStatus',{body:{sessionId}})).status,409);const stopped=await m.invoke('dashStop',{body:{sessionId}});assert.equal(stopped.status,200);assert.equal(stopped.data.status,'stopped');assert.equal(stopped.data.lifecycleStatus,'complete');assert.equal((await m.invoke('dashStop',{body:{sessionId}})).data.status,'stopped');assert.equal((await m.invoke('status')).data.activeDash,null)});
test('explicit stop can complete exact owned live broadcast even if media no longer bound; foreign channel stays protected',async()=>{const m=mock();await m.finish(await m.begin());const made=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Stop live detached test',confirm:true}});const sessionId=made.data.sessionId;m.setLifecycle('live');m.setBound('');m.setMissingStream(true);m.setBroadcastChannel(foreign);assert.equal((await m.invoke('dashStop',{body:{sessionId}})).status,409);assert.equal(m.requests.filter(x=>x.url.pathname.endsWith('/transition')).length,0);m.setBroadcastChannel(channel);assert.equal((await m.invoke('dashStop',{body:{sessionId}})).data.status,'stopped');const transitions=m.requests.filter(x=>x.url.pathname.endsWith('/transition'));assert.equal(transitions.length,1);assert.equal(transitions[0].url.searchParams.get('id'),'broadcast-owned');assert.equal(transitions[0].url.searchParams.get('broadcastStatus'),'complete')});

test('OAuth and Studio never replace a running camera document',async()=>{
 const {readFileSync}=await import('node:fs');
 const s=readFileSync(new URL('../public/cast-youtube.js',import.meta.url),'utf8'),result=readFileSync(new URL('../public/cast-youtube-result.js',import.meta.url),'utf8');
 assert.match(s,/windowRef\.open\('about:blank','_blank'/);
 assert.match(s,/popup\.opener=null/);
 assert.match(s,/popup\.location\.replace\(href\)/);
 assert.doesNotMatch(s,/windowRef\.location\.assign/);
 assert.match(s,/if\(direct\?\.isActive\(\)\|\|isCameraOpen\(\)\)/);
 assert.match(result,/ks-youtube-auth-popup/);
 assert.match(result,/window\.close\(\)/);
});

test('one-use browser handoff binds OAuth callback to initiating session without requiring shared browser cookies',async()=>{
 const m=mock();const start=await m.invoke('start',{body:{browserHandoff:true}});assert.equal(start.status,200);assert.equal(start.headers['Set-Cookie'],undefined);const bridge=new URL(start.data.launchUrl);assert.equal(bridge.origin,origin);assert.equal(bridge.pathname,'/cast-youtube-connect.html');const ticket=new URLSearchParams(bridge.hash.slice(1)).get('ticket');assert.match(ticket,/^[a-f0-9]{64}$/);assert.equal((await m.invoke('status')).data.authorizationPending,true);
 assert.equal((await m.invoke('launch',{tokenValue:'',requestOrigin:'https://evil.invalid',body:{ticket}})).status,403);
 const launched=await m.invoke('launch',{tokenValue:'',body:{ticket}});assert.equal(launched.status,200);assert.match(launched.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Lax/);assert.equal((await m.invoke('launch',{tokenValue:'',body:{ticket}})).status,410);const url=new URL(launched.data.authorizationUrl);const flow={state:url.searchParams.get('state'),flowCookie:launched.headers['Set-Cookie'].split(';')[0]};assert.equal((await m.finish(flow,{flowCookie:''})).status,303);assert.equal(m.requests.length,0);const result=await m.finish(flow);assert.equal(result.headers.Location,'/cast-youtube-result.html#connected');assert.equal((await m.invoke('status')).data.connected,true);assert.equal((await m.invoke('status')).data.authorizationPending,false);assert.equal((await m.invoke('status',{tokenValue:other})).data.connected,false);assert.equal(m.requests.filter(x=>x.form?.get('grant_type')==='authorization_code').length,1);
});
test('browser handoff rejects expired tickets, signed-out owner, superseded flow and disconnect',async()=>{for(const cause of ['expired','logout','superseded','disconnect']){const m=mock(),start=await m.invoke('start',{body:{browserHandoff:true}}),ticket=new URLSearchParams(new URL(start.data.launchUrl).hash.slice(1)).get('ticket');if(cause==='expired')m.advance(601000);if(cause==='logout')m.data.delete('kayaliogluspor:session:'+owner);if(cause==='superseded')await m.invoke('start',{body:{browserHandoff:true}});if(cause==='disconnect')await m.invoke('disconnect');assert.equal((await m.invoke('launch',{tokenValue:'',body:{ticket}})).status,410);assert.equal(m.requests.length,0)}});
test('OAuth connect and result navigation bypass cached home fallback',async()=>{const {readFileSync}=await import('node:fs');const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),bridge=readFileSync(new URL('../public/cast-youtube-connect.js',import.meta.url),'utf8');assert.match(sw,/cast-youtube-connect.html','\/cast-youtube-result.html/);assert.match(bridge,/display-mode: standalone/);assert.match(bridge,/action=launch/);assert.match(bridge,/https:\/\/accounts.google.com/);});

test('same browser remembers Google authorization beyond admin expiry without Google consent again',async()=>{
 const m=mock();await m.finish(await m.begin());
 const status=await m.invoke('status');assert.equal(status.data.connected,true);
 const cookie=status.headers['Set-Cookie'];assert.match(cookie,/^ks_yt_remember=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000$/);
 const rememberCookie=cookie.split(';')[0];
 assert.equal((await m.invoke('status',{tokenValue:'',rememberCookie})).status,401);
 assert.equal((await m.invoke('status',{tokenValue:other,rememberCookie})).data.connected,false);
 m.advance(9*3600000);m.data.delete('kayaliogluspor:session:'+owner);
 assert.equal((await m.invoke('status',{tokenValue:other})).data.connected,false);
 const restored=await m.invoke('status',{tokenValue:other,rememberCookie});
 assert.equal(restored.status,200);assert.equal(restored.data.connected,true);assert.equal(restored.headers['Set-Cookie'].split(';')[0],rememberCookie);
 assert.equal(m.requests.filter(x=>x.form?.get('grant_type')==='authorization_code').length,1);
 assert.equal(m.requests.filter(x=>x.form?.get('grant_type')==='refresh_token').length,1);
 assert.equal(m.data.has('ks:yt:token:'+owner),false);
 assert.equal((await m.invoke('streams',{tokenValue:other,rememberCookie})).status,200);
 await m.invoke('disconnect',{tokenValue:other,rememberCookie});
 assert.equal((await m.invoke('status',{tokenValue:other,rememberCookie})).data.connected,false);
 assert.equal(m.data.has('ks:yt:token:'+owner2),false);
});
test('remembered grant expires after inactivity and revoked refresh does not retry indefinitely',async()=>{
 const m=mock();await m.finish(await m.begin());const first=await m.invoke('status'),rememberCookie=first.headers['Set-Cookie'].split(';')[0];
 m.advance(3700000);m.failToken('invalid_grant');
 assert.equal((await m.invoke('status',{rememberCookie})).data.connected,false);
 const count=m.requests.length;assert.equal((await m.invoke('status',{rememberCookie})).data.connected,false);assert.equal(m.requests.length,count);
 const n=mock();await n.finish(await n.begin());const cookie=(await n.invoke('status')).headers['Set-Cookie'].split(';')[0];
 n.advance(31*86400000);n.data.delete('kayaliogluspor:session:'+owner);
 assert.equal((await n.invoke('status',{tokenValue:other,rememberCookie:cookie})).data.connected,false);
});

test('720p60 and 1080p30 are declared exactly to YouTube and in the manifest, upload probe is authenticated and bounded',async()=>{
 for(const [width,height,frameRate,bandwidth] of [[1280,720,60,3100000],[1920,1080,30,2900000]]){
  const m=mock();await m.finish(await m.begin());
  const probe=await m.invoke('dashProbe',{body:{base64:Buffer.alloc(384*1024,7).toString('base64')}});
  assert.equal(probe.status,200);assert.equal(probe.data.bytes,384*1024);
  assert.ok([400,413].includes((await m.invoke('dashProbe',{body:{base64:Buffer.alloc(384*1024+1,7).toString('base64')}})).status));
  const made=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Profile test',confirm:true,width,height,frameRate}});
  assert.equal(made.status,200,JSON.stringify(made.data));
  const create=m.requests.find(r=>r.url.pathname.endsWith('/liveStreams')&&r.options.method==='POST');
  assert.equal(JSON.parse(create.options.body).cdn.frameRate,frameRate+'fps');assert.equal(JSON.parse(create.options.body).cdn.resolution,height+'p');
  await m.invoke('dashUpload',{body:{sessionId:made.data.sessionId,kind:'manifest',initialization:'AQID'}});
  const xml=m.requests.find(r=>r.options.method==='PUT').options.body.toString();
  assert.ok(xml.includes('width="'+width+'" height="'+height+'" bandwidth="'+bandwidth+'" frameRate="'+frameRate+'"'));
 }
});

test('new DASH audio target is bounded and declared in total manifest bandwidth while legacy clients retain their original bandwidth',async()=>{
 const m=mock();await m.finish(await m.begin());
 const opts={channelId:channel,title:'Audio CBR',confirm:true,width:1280,height:720,frameRate:30};
 assert.equal((await m.invoke('dashPrepare',{body:{...opts,audioBitrate:12345}})).status,400);
 const made=await m.invoke('dashPrepare',{body:{...opts,audioBitrate:128000}});assert.equal(made.status,200);
 await m.invoke('dashUpload',{body:{sessionId:made.data.sessionId,kind:'manifest',initialization:'AQID'}});
 const xml=m.requests.find(r=>r.options.method==='PUT').options.body.toString();assert.match(xml,/bandwidth="1328000"/);
});
test('new Full HD DASH declares the selected 6.8 Mbps video plus the audio rate; old sessions keep existing bandwidth',async()=>{
 const m=mock();await m.finish(await m.begin());
 const opts={channelId:channel,title:'1080p quality',confirm:true,width:1920,height:1080,frameRate:30,audioBitrate:128000};
 assert.equal((await m.invoke('dashPrepare',{body:{...opts,videoBitrate:9000000}})).status,400);
 const large=await m.invoke('dashProbe',{body:{quality:true,base64:Buffer.alloc(1024*1024,7).toString('base64')}});assert.equal(large.status,200);assert.equal(large.data.bytes,1024*1024);
 assert.ok([400,413].includes((await m.invoke('dashProbe',{body:{quality:true,base64:Buffer.alloc(1024*1024+1,7).toString('base64')}})).status));
 const made=await m.invoke('dashPrepare',{body:{...opts,videoBitrate:6800000}});assert.equal(made.status,200);
 await m.invoke('dashUpload',{body:{sessionId:made.data.sessionId,kind:'manifest',initialization:'AQID'}});
 const xml=m.requests.find(r=>r.options.method==='PUT').options.body.toString();assert.match(xml,/width="1920" height="1080" bandwidth="6928000" frameRate="30"/);
});

test('admin can switch verified active YouTube privacy while retaining exact session and media stream',async()=>{
 const m=mock();await m.finish(await m.begin());
 const made=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Visibility test',confirm:true}});
 const sessionId=made.data.sessionId;const visibility=(privacy,extra={})=>m.invoke('dashPrivacy',{body:{sessionId,privacy,confirm:true,...extra}});
 assert.equal((await visibility('public')).status,409); // not live yet
 assert.equal((await m.invoke('dashUpload',{body:{sessionId,kind:'init',base64:'AQID'}})).status,200);
 assert.equal((await m.invoke('dashStart',{body:{sessionId,confirm:true}})).data.status,'live');
 assert.equal((await visibility('public',{confirm:false})).status,400);
 assert.equal((await visibility('friends')).status,400);
 assert.equal((await m.invoke('dashPrivacy',{tokenValue:other,body:{sessionId,privacy:'public',confirm:true}})).status,404);
 assert.equal((await m.invoke('dashPrivacy',{tokenValue:'',body:{sessionId,privacy:'public',confirm:true}})).status,401);
 assert.equal((await m.invoke('dashPrivacy',{requestOrigin:'https://evil.invalid',body:{sessionId,privacy:'public',confirm:true}})).status,403);
 m.setBroadcastChannel(foreign);assert.equal((await visibility('public')).status,409);m.setBroadcastChannel(channel);
 m.setBound('other-stream');assert.equal((await visibility('public')).status,409);m.setBound('dash-owned');
 const writes=()=>m.requests.filter(x=>x.options.method==='PUT'&&x.url.pathname.endsWith('/liveBroadcasts'));
 assert.equal(writes().length,0);
 for(const [i,v] of ['public','unlisted','private'].entries()){
  const changed=await visibility(v,{broadcastId:'foreign-never-used'});
  assert.equal(changed.status,200);assert.equal(changed.data.privacy,v);assert.equal(changed.data.broadcastId,'broadcast-owned');assert.equal(changed.data.sessionId,sessionId);assert.equal(changed.data.lifecycleStatus,'live');
  assert.equal((await m.invoke('dashStatus',{body:{sessionId}})).data.privacy,v);
  assert.equal((await m.invoke('status')).data.activeDash.privacy,v);
  assert.equal((await m.invoke('dashUpload',{body:{sessionId,kind:'media',number:i+1,base64:'AQID'}})).status,200);
 }
 assert.equal((await visibility('private')).status,200);assert.equal(writes().length,3);
 assert.deepEqual(m.requests.filter(x=>x.url.pathname.endsWith('/transition')).map(x=>x.url.searchParams.get('broadcastStatus')),['live']);
 assert.equal(m.requests.filter(x=>x.options.method==='DELETE').length,0);
 assert.equal(m.requests.filter(x=>x.url.pathname.endsWith('/liveStreams')&&x.options.method==='POST').length,1);
 assert.equal(m.requests.filter(x=>x.url.pathname.endsWith('/liveBroadcasts')&&x.options.method==='POST').length,1);
 assert.equal(m.requests.filter(x=>x.url.pathname.endsWith('/bind')).length,1);
});
test('externally changed Studio visibility no longer rejects already live status or media; pre-start drift still fails closed',async()=>{
 const m=mock();await m.finish(await m.begin());const {data:{sessionId}}=await m.invoke('dashPrepare',{body:{channelId:channel,title:'Studio privacy',confirm:true}});
 assert.equal((await m.invoke('dashUpload',{body:{sessionId,kind:'init',base64:'AQID'}})).status,200);
 m.setPrivacy('public');assert.equal((await m.invoke('dashStatus',{body:{sessionId}})).status,409);
 assert.equal((await m.invoke('dashStart',{body:{sessionId,confirm:true}})).status,409);
 m.setPrivacy('private');await m.invoke('dashStart',{body:{sessionId,confirm:true}});
 m.setPrivacy('public');const observed=await m.invoke('dashStatus',{body:{sessionId}});assert.equal(observed.status,200);assert.equal(observed.data.privacy,'public');assert.equal(observed.data.status,'live');
 assert.equal((await m.invoke('dashUpload',{body:{sessionId,kind:'media',number:1,base64:'AQID'}})).status,200);
 m.setPrivacy('unknown');assert.equal((await m.invoke('dashStatus',{body:{sessionId}})).status,409);
 m.setPrivacy('public');m.setBound('foreign');assert.equal((await m.invoke('dashStatus',{body:{sessionId}})).status,409);
});
test('live visibility is an explicit metadata-only UI action, not an encoder stop or start',async()=>{
 const {readFileSync}=await import('node:fs');const read=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
 const control=read('cast-live-control.js'),studio=read('broadcast-studio.js'),youtube=read('cast-youtube.js');
 assert.match(control,/Canlı görünürlüğü uygula/);assert.match(control,/privacyApply\.addEventListener\('click'/);
 const apply=control.slice(control.indexOf('async function setPrivacy(value)'),control.indexOf('function setLiveQuality(choice)'));
 assert.match(apply,/windowRef\.confirm/);assert.match(apply,/request\('dashPrivacy',\{sessionId:id,privacy:value,confirm:true\}\)/);
 assert.match(apply,/result\.ok!==true\|\|result\.privacy!==value/);assert.doesNotMatch(apply,/encoder\.stop|finish\(|begin\(|dashStart|dashStop|dashPrepare/);
 assert.match(studio,/onPrivacyChanged:v=>\{youtubePrivacy=privacyMode\(v\);paintPrivacy\(\);schedulePublish\(\)\}/);
 assert.match(youtube,/setPrivacy:value=>direct\?\.setPrivacy\(value\)/);
});
