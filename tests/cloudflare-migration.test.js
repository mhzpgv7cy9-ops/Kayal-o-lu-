import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,scryptSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import worker,{routeApi,handlers,MAX_BODY} from '../workers/club-worker.js';
import {configuredClubOrigin,migrateClubAsset,projectClubAssets,LEGACY_CLUB_ORIGIN} from '../lib/club-origin.js';
import {createCastYouTubeHandler} from '../api/cast-youtube.js';
const origin='https://club.example.com',id='a'.repeat(64),asset=LEGACY_CLUB_ORIGIN+'/api/club?action=image&id='+id;
const req=(path,{method='GET',headers={},body}={})=>new Request(origin+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
const stage={CLUB_PUBLIC_ORIGIN:origin,MIGRATION_WRITES_ENABLED:'0'},enabled={...stage,MIGRATION_WRITES_ENABLED:'1'};
const digest=x=>createHash('sha256').update(x).digest('hex');
test('migration uses exact canonical origin and translates only club-owned assets without mutating stored objects',()=>{
 assert.equal(configuredClubOrigin({}),LEGACY_CLUB_ORIGIN);
 for(const value of ['http://club.example.com','https://club.example.com/path','https://club.example.com:444','https://x@club.example.com','https://club.local','https://127.0.0.1'])assert.equal(configuredClubOrigin({CLUB_PUBLIC_ORIGIN:value}),'');
 assert.equal(configuredClubOrigin({CLUB_PUBLIC_ORIGIN:'https://127.0.0.1:8787',MIGRATION_LOCAL_TEST:'1'}),'https://127.0.0.1:8787');
 assert.equal(configuredClubOrigin({CLUB_PUBLIC_ORIGIN:origin}),origin);
 assert.equal(migrateClubAsset(asset,origin),origin+'/api/club?action=image&id='+id);
 const signed=LEGACY_CLUB_ORIGIN+'/api/club?action=image&id='+id+'&token=secret',external='https://unrelated.example.net/photo.jpg',payload={data:{store:[{image:asset}],magazine:[{pageImages:asset+'\n'+asset+'\n'+external}],link:signed,body:'Link '+asset}};
 const mapped=projectClubAssets(payload,origin);assert.equal(payload.data.store[0].image,asset);assert.equal(mapped.data.store[0].image,origin+'/api/club?action=image&id='+id);
 assert.equal(mapped.data.magazine[0].pageImages.split('\n').length,3);assert.equal(mapped.data.magazine[0].pageImages.split('\n')[0],mapped.data.magazine[0].pageImages.split('\n')[1]);
 assert.equal(mapped.data.link,signed);assert.equal(mapped.data.body,payload.data.body);assert.equal(migrateClubAsset(LEGACY_CLUB_ORIGIN+'/media/logo.png',origin),origin+'/media/logo.png');
 assert.equal(migrateClubAsset(LEGACY_CLUB_ORIGIN+'.evil.test/media/logo.png',origin),LEGACY_CLUB_ORIGIN+'.evil.test/media/logo.png');
});
test('all eleven explicit API paths, stage write block, no raw browser video relay on replacement site',async()=>{
 assert.deepEqual(Object.keys(handlers).sort(),['cast-leagues','cast-youtube','club','cron','fan','kayai','live','messages','push','sponsor','travel'].map(x=>'/api/'+x).sort());
 assert.equal((await routeApi(req('/api/club'),{},{})).status,503);
 assert.equal((await routeApi(new Request('https://wrong.example.com/api/club'),enabled,{})).status,503);
 assert.equal((await routeApi(req('/api/unknown'),enabled,{})).status,404);
 assert.equal((await routeApi(req('/api/club?action=session&action=save'),enabled,{})).status,400);
 assert.equal((await routeApi(req('/api/club?action=login',{method:'POST',body:{password:'dummy'}}),stage,{})).status,503);
 for(const p of ['/api/push','/api/cast-youtube','/api/cron'])assert.equal((await routeApi(req(p),stage,{})).status,503);
 for(const action of ['dashUpload','dashProbe','dashPrepare','dashStart'])assert.equal((await routeApi(req('/api/cast-youtube?action='+action,{method:'POST',body:{}}),enabled,{})).status,409);
});
test('real API handlers preserve existing Redis content, authenticated admin/fan, cookies, CSRF, media, cache and body limits',async t=>{
 const oldFetch=globalThis.fetch,keys=['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','ADMIN_PASSWORD_HASH','ADMIN_PASSWORD','CLUB_PUBLIC_ORIGIN'],orig=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 t.after(()=>{globalThis.fetch=oldFetch;for(const k of keys){if(orig[k]===undefined)delete process.env[k];else process.env[k]=orig[k]}});
 const password='dummy-test-credential-long',salt='b'.repeat(32),passwordHash=scryptSync(password,salt,64).toString('hex'),account='ks:fan:account:'+'b'.repeat(64);
 Object.assign(process.env,{UPSTASH_REDIS_REST_URL:'https://stub.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD_HASH:salt+':'+passwordHash,CLUB_PUBLIC_ORIGIN:origin});
 delete process.env.ADMIN_PASSWORD;
 const persisted={version:4,news:[{id:'test-news',title:'Synthetic club fixture',image:asset}],storeCatalogVersion:1,store:[],magazine:[{id:'magazine',pageImages:asset+'\n'+asset}]};
 const audio=Buffer.from('ID3temporary synthetic file bytes');
 const store=new Map([['kayaliogluspor:content:v1',JSON.stringify(persisted)],['ks:fan:user:'+digest('syntheticfan'),account],[account,JSON.stringify({id:'1234',name:'syntheticfan',fullName:'Synthetic Fan',passwordSalt:salt,passwordHash})],['kayaliogluspor:image:'+id,JSON.stringify({type:'image/png',base64:'iVBORw0KGgo='})],['kayaliogluspor:audio:'+id,audio.toString('base64')]]);
 const calls=[];globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://stub.invalid');const args=JSON.parse(opts.body),[cmd,...a]=args;calls.push(args);
  let result=null;if(cmd==='GET')result=store.get(a[0])??null;else if(cmd==='SET'){store.set(a[0],a[1]);result='OK'}else if(cmd==='DEL')result=a.reduce((n,k)=>n+(store.delete(k)?1:0),0);else if(cmd==='EVAL'){if(a[0].includes('redis.call(\'INCR\''))result=1;else if(a[0].includes("redis.call('SET',KEYS[2],KEYS[1],'EX',2592000)")){store.set(a[3],a[2]);result=1}else throw Error('Unexpected mock EVAL')}
  else throw Error('Unexpected mock command '+cmd);
  return new Response(JSON.stringify({result}),{headers:{'Content-Type':'application/json'}})
 };
 const response=await routeApi(req('/api/club?public=1'),stage,{});assert.equal(response.status,200);const data=await response.json();
 assert.equal(data.data.news[0].image,origin+'/api/club?action=image&id='+id);assert.equal(data.data.magazine[0].pageImages.split('\n').length,2);assert.equal(JSON.parse(store.get('kayaliogluspor:content:v1')).news[0].image,asset);
 const session=await routeApi(req('/api/club?action=session'),enabled,{});assert.deepEqual(await session.json(),{authenticated:false});
 const bad=await routeApi(req('/api/club?action=login',{method:'POST',headers:{Origin:'https://evil.invalid','x-forwarded-for':'1.2.3.4'},body:{password}}),enabled,{});assert.equal(bad.status,403);
 const unauthorized=await routeApi(req('/api/club?action=orders',{method:'POST',headers:{Origin:origin},body:{}}),enabled,{});assert.equal(unauthorized.status,401);
 const login=await routeApi(req('/api/club?action=login',{method:'POST',headers:{Origin:origin,'cf-connecting-ip':'192.0.2.1','x-real-ip':'1.2.3.4'},body:{password}}),enabled,{});assert.equal(login.status,200);assert.deepEqual(await login.json(),{authenticated:true});
 const auth=login.headers.get('set-cookie');assert.match(auth,/ks_session=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict/);
 assert.equal((await (await routeApi(req('/api/club?action=session',{headers:{Cookie:auth.split(';')[0]}}),enabled,{})).json()).authenticated,true);
 const logout=await routeApi(req('/api/club?action=logout',{method:'POST',headers:{Origin:origin,Cookie:auth.split(';')[0]},body:{}}),enabled,{});assert.equal(logout.status,200);assert.equal(logout.headers.getSetCookie().length,2);assert.match(logout.headers.get('cache-control'),/no-store/);
 const fanLogin=await routeApi(req('/api/fan',{method:'POST',headers:{Origin:origin,'cf-connecting-ip':'192.0.2.1'},body:{action:'login',name:'syntheticfan',password}}),enabled,{});assert.equal(fanLogin.status,200);assert.match(fanLogin.headers.get('set-cookie'),/ks_fan=[a-f0-9]{64}.*HttpOnly; Secure; SameSite=Strict/);
 const fan=await fanLogin.json();assert.equal(fan.member.name,'syntheticfan');assert.ok(!JSON.stringify(fan).includes(passwordHash));assert.ok(calls.some(c=>c[0]==='EVAL'&&c.includes('kayaliogluspor:rate:'+digest('192.0.2.1'))));
 const image=await routeApi(req('/api/club?action=image&id='+id),stage,{});assert.equal(image.headers.get('content-type'),'image/png');assert.equal(Buffer.from(await image.arrayBuffer()).toString('base64'),'iVBORw0KGgo=');
 const partial=await routeApi(req('/api/club?action=audio&id='+id,{headers:{range:'bytes=1-4'}}),stage,{});assert.equal(partial.status,206);assert.equal(Buffer.from(await partial.arrayBuffer()).toString(),audio.subarray(1,5).toString());
 const queued=[];const cache={async match(k){assert.equal(k.headers.has('cookie'),false);return undefined},async put(k,v){queued.push([k.url,v.headers.get('cache-control')])}};const ctx={waitUntil(p){void p}};
 await routeApi(req('/api/club?public=1',{headers:{Cookie:'ks_session=abc'}}),enabled,ctx,{cache});assert.equal(queued.length,1);
 await routeApi(req('/api/club?action=session'),enabled,ctx,{cache});await routeApi(req('/api/club?action=orders',{method:'POST',headers:{Origin:origin},body:{}}),enabled,ctx,{cache});assert.equal(queued.length,1);
 const large=new Request(origin+'/api/club?action=login',{method:'POST',headers:{'Content-Type':'application/json','Content-Length':String(MAX_BODY+1)},body:'{}'});assert.equal((await routeApi(large,enabled,{})).status,413);
 const invalid=new Request(origin+'/api/club?action=login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'});assert.equal((await routeApi(invalid,enabled,{})).status,400);
});
test('Cloudflare static asset MP4 range is bounded, byte exact; unrelated assets bypass API',async()=>{
 const raw=new Uint8Array([1,2,3,4,5,6]);const assets={fetch:async()=>new Response(raw,{headers:{'Content-Type':'video/mp4','Content-Length':'6'}})};
 const r=await worker.fetch(req('/media/test.mp4',{headers:{Range:'bytes=2-4'}}),{ASSETS:assets});assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 2-4/6');assert.deepEqual(new Uint8Array(await r.arrayBuffer()),raw.subarray(2,5));
 const bad=await worker.fetch(req('/media/test.mp4',{headers:{Range:'bytes=9-11'}}),{ASSETS:assets});assert.equal(bad.status,416);
 assert.equal((await worker.fetch(req('/index.html'),{ASSETS:assets})).status,200);
});
test('Google OAuth redirect must match configured new club origin; existing scope and authenticated admin unchanged',async()=>{
 const cookie='a'.repeat(64),owner=digest(cookie),env={...enabled,GOOGLE_YOUTUBE_CLIENT_ID:'123-abc.apps.googleusercontent.com',GOOGLE_YOUTUBE_CLIENT_SECRET:'test-only-secret-value',GOOGLE_YOUTUBE_REDIRECT_URI:origin+'/api/cast-youtube',CLUB_BROWSER_DASH_DISABLED:'1'};
 const store=new Map([['kayaliogluspor:session:'+owner,'1']]);const redis=async(cmd,...data)=>{if(cmd==='GET')return store.get(data[0])??null;if(cmd==='EVAL'&&String(data[0]).startsWith('-- ks-yt-rate'))return 1;if(cmd==='EVAL'&&String(data[0]).startsWith('-- ks-yt-start'))return 1;throw Error('Unexpected command')};
 const invoke=async(e,action,requestOrigin=origin)=>{const result={status:0,headers:new Headers(),data:null};const res={setHeader(k,v){result.headers.set(k,v)},status(n){result.status=n;return this},json(v){result.data=v;return this}};await createCastYouTubeHandler({env:e,redis,fetchImpl:()=>{throw Error('No outbound requests for OAuth setup') }})({method:'POST',headers:{host:new URL(origin).host,origin:requestOrigin,cookie:'ks_session='+cookie},query:{action},body:{}},res);return result};
 const flow=await invoke(env,'start');assert.equal(flow.status,200);const authorization=new URL(flow.data.authorizationUrl);assert.equal(authorization.searchParams.get('redirect_uri'),origin+'/api/cast-youtube');assert.equal(authorization.origin,'https://accounts.google.com');assert.equal(authorization.searchParams.get('scope'),'https://www.googleapis.com/auth/youtube.force-ssl');
 assert.equal((await invoke({...env,GOOGLE_YOUTUBE_REDIRECT_URI:LEGACY_CLUB_ORIGIN+'/api/cast-youtube'},'status')).status,422);
 assert.equal((await invoke(env,'start','https://evil.invalid')).status,403);
 const status=await invoke(env,'status');assert.equal(status.status,200);assert.equal(status.data.transport,'native');assert.ok(!JSON.stringify(status).includes(env.GOOGLE_YOUTUBE_CLIENT_SECRET));
});
test('static _headers copy production security and worker route configuration avoids public script invocation',()=>{
 const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8')),headers=readFileSync(new URL('../public/_headers',import.meta.url),'utf8'),original=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 for(const rule of original.headers)for(const h of rule.headers)assert.ok(headers.includes(h.key+': '+h.value));
 assert.equal(config.assets.run_worker_first[0],'/api/*');assert.ok(config.assets.run_worker_first.slice(1).every(x=>/^\/(?:media|splash)\/[\w.-]+\.mp4$/.test(x)));assert.ok(config.assets.run_worker_first.includes('/media/ks-tv-tactics.mp4'));assert.ok(readFileSync(new URL('../public/_redirects',import.meta.url),'utf8').includes('/ /index.html 200'));assert.equal(config.vars.MIGRATION_WRITES_ENABLED,'0');assert.equal(config.vars.CLUB_BROWSER_DASH_DISABLED,'1');
});
test('edge-to-Node proxy uses operator fixed HTTPS upstream, replaces caller credentials, preserves cookies and rejects stage writes',async()=>{
 const token='a'.repeat(64),env={...enabled,CLUB_NODE_UPSTREAM:'https://backend.example.com',CLUB_NODE_PROXY_TOKEN:token};let calls=0;
 const fetchImpl=async(url,opts)=>{calls++;assert.equal(url,'https://backend.example.com/api/club?action=login');assert.equal(opts.headers.get('X-KS-Proxy-Token'),token);assert.equal(opts.headers.get('X-KS-Client-IP'),'192.0.2.1');assert.equal(opts.headers.get('Origin'),origin);assert.equal(opts.headers.get('Cookie'),'ks_session=synthetic');assert.equal(opts.redirect,'manual');assert.equal(JSON.parse(await new Response(opts.body).text()).password,'synthetic');const headers=new Headers();headers.append('set-cookie','first=1');headers.append('set-cookie','second=2');return new Response('{}',{headers})};
 const request=()=>req('/api/club?action=login',{method:'POST',headers:{Origin:origin,Cookie:'ks_session=synthetic','CF-Connecting-IP':'192.0.2.1','X-KS-Proxy-Token':'evil','X-KS-Client-IP':'192.0.2.2'},body:{password:'synthetic'}});
 const response=await routeApi(request(),env,{},{fetchImpl});assert.equal(response.status,200);assert.equal(response.headers.getSetCookie().length,2);assert.equal(calls,1);
 assert.equal((await routeApi(request(),{...env,MIGRATION_WRITES_ENABLED:'0'},{},{fetchImpl})).status,503);assert.equal((await routeApi(request(),{...env,CLUB_NODE_UPSTREAM:origin},{},{fetchImpl})).status,503);assert.equal((await routeApi(request(),{...env,CLUB_NODE_PROXY_TOKEN:'bad'},{},{fetchImpl})).status,503);assert.equal(calls,1)
});
