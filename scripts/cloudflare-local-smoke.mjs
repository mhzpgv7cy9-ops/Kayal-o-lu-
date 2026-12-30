// Real local workerd runtime + bundled Worker + synthetic Redis. Nothing is
// provisioned/deployed. The only accepted outbound destination is stub.invalid.
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash,scryptSync} from 'node:crypto';
import assert from 'node:assert/strict';
const root=process.cwd(),base=mkdtempSync(join(tmpdir(),'ks-worker-smoke-')),salt='a'.repeat(32),password='synthetic-test-password-only',hash=scryptSync(password,salt,64).toString('hex');
const digest=x=>createHash('sha256').update(x).digest('hex');
const memberKey='ks:fan:account:'+'c'.repeat(64),imageId='d'.repeat(64),oldAsset='https://kayaliogluspor.vercel.app/api/club?action=image&id='+imageId;
const store=new Map([['kayaliogluspor:content:v1',JSON.stringify({version:9,news:[{id:'synthetic',title:'Synthetic fixture',image:oldAsset}],storeCatalogVersion:1,store:[]})],['ks:fan:user:'+digest('syntheticfan'),memberKey],[memberKey,JSON.stringify({id:'ABCDEF123456',name:'syntheticfan',fullName:'Synthetic Fan',passwordSalt:salt,passwordHash:hash})],['kayaliogluspor:image:'+imageId,JSON.stringify({type:'image/png',base64:'iVBORw0KGgo='})]]);
const config=JSON.parse(readFileSync(join(root,'wrangler.jsonc'),'utf8')),origin='https://club.example.com',bindings={CLUB_PUBLIC_ORIGIN:origin,MIGRATION_WRITES_ENABLED:'1',CLUB_BROWSER_DASH_DISABLED:'1',UPSTASH_REDIS_REST_URL:'https://stub.invalid',UPSTASH_REDIS_REST_TOKEN:'synthetic-only',ADMIN_PASSWORD_HASH:salt+':'+hash};
const env={PATH:process.env.PATH,HOME:base,XDG_CONFIG_HOME:base,WRANGLER_SEND_METRICS:'false',CI:'true',NO_PROXY:'127.0.0.1,localhost'};
let mf;
try{
 const out=process.env.KS_WORKER_BUNDLE_DIR||join(base,'bundle');
 if(!process.env.KS_WORKER_BUNDLE_DIR){const build=spawnSync(join(root,'node_modules/.bin/wrangler'),['deploy','--dry-run','--outdir',out],{cwd:root,env,encoding:'utf8',stdio:['ignore','pipe','pipe']});if(build.status!==0)throw Error('Local dry-run failed: '+build.stderr)}
 const outboundService=async req=>{
  try{assert.equal(new URL(req.url).origin,'https://stub.invalid');assert.equal(req.headers.get('authorization'),'Bearer synthetic-only');
   const [op,...a]=await req.json();let result;
   if(op==='GET')result=store.get(a[0])??null;else if(op==='SET'){store.set(a[0],a[1]);result='OK'}else if(op==='DEL')result=a.reduce((n,k)=>n+(store.delete(k)?1:0),0);else if(op==='EVAL'&&a[0].includes("redis.call('INCR'"))result=1;else if(op==='EVAL'&&a[0].includes("redis.call('SET',KEYS[2],KEYS[1],'EX',2592000)")){store.set(a[3],a[2]);result=1}else throw Error('unexpected synthetic command');
   return Response.json({result})
  }catch{return new Response('Synthetic service rejected request',{status:500})}
 };
 mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,cf:false,modulesRoot:resolve(out),modules:[{type:'ESModule',path:resolve(out,'entry.js')}],compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags,bindings,outboundService,assets:{directory:resolve(root,'public'),binding:'ASSETS',routerConfig:{has_user_worker:true},run_worker_first:config.assets.run_worker_first,assetConfig:{html_handling:'none',not_found_handling:'none'}}}));
 const request=async(path,{method='GET',headers={},body}={})=>{
  const payload=body===undefined?undefined:JSON.stringify(body);const res=await mf.dispatchFetch(origin+path,{method,headers:{...(payload?{'Content-Type':'application/json'}:{}),...headers},...(payload?{body:payload}:{})});return {status:res.status,headers:res.headers,body:Buffer.from(await res.arrayBuffer())}
 };
 const home=await request('/');assert.equal(home.status,200,'root entry must serve HTML');assert.match(home.body.toString(),/Kayalıoğluspor/);assert.equal(home.headers.get('x-content-type-options'),'nosniff');
 for(const p of ['/manifest.webmanifest','/sw.js','/camera.html','/cast-youtube-connect.html','/cast-youtube-result.html']){const r=await request(p);assert.equal(r.status,200,p);assert.ok(r.body.length>100,p)}
 const manifest=JSON.parse((await request('/manifest.webmanifest')).body);assert.equal(manifest.start_url,'/');const sw=await request('/sw.js');assert.equal(sw.headers.get('service-worker-allowed'),'/');assert.match(sw.body.toString(),/ks-shell-v236/);
 const club=await request('/api/club?public=1');assert.equal(club.status,200,club.body.toString());assert.equal(JSON.parse(club.body).data.news[0].image,origin+'/api/club?action=image&id='+imageId);
 const blocked=await request('/api/cast-youtube?action=dashUpload',{method:'POST',headers:{Origin:origin},body:{}});assert.equal(blocked.status,409);
 const hostile=await request('/api/club?action=login',{method:'POST',headers:{Origin:'https://evil.invalid'},body:{password}});assert.equal(hostile.status,403);
 const loginStart=performance.now();const login=await request('/api/club?action=login',{method:'POST',headers:{Origin:origin},body:{password}});assert.equal(login.status,200,login.body.toString());const loginMs=Math.round(performance.now()-loginStart);const cookie=login.headers.getSetCookie()[0];assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
 const session=await request('/api/club?action=session',{headers:{Cookie:cookie.split(';')[0]}});assert.equal(JSON.parse(session.body).authenticated,true);
 const fanStart=performance.now();const fan=await request('/api/fan',{method:'POST',headers:{Origin:origin},body:{action:'login',name:'syntheticfan',password}});assert.equal(fan.status,200,fan.body.toString());const fanMs=Math.round(performance.now()-fanStart);assert.ok(!fan.body.toString().includes(hash));
 const image=await request('/api/club?action=image&id='+imageId);assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png');
 const clip=await request('/media/ks-tv-tactics.mp4',{headers:{Range:'bytes=0-31'}});if(clip.status===206)assert.equal(clip.body.length,32);else{assert.equal(clip.status,200);assert.deepEqual(clip.body,readFileSync(join(root,'public/media/ks-tv-tactics.mp4')));console.log('LIMITATION: local Static Assets route returned complete MP4, not 206; production seeking acceptance required. Portable Node serves exact 206.');}
 const logout=await request('/api/club?action=logout',{method:'POST',headers:{Origin:origin,Cookie:cookie.split(';')[0]},body:{}});assert.equal(logout.status,200);assert.equal(logout.headers.getSetCookie().length,2);
 assert.equal(JSON.parse(store.get('kayaliogluspor:content:v1')).news[0].image,oldAsset);
 console.log('Local workerd smoke PASS: home, PWA assets, native transport guard, club/media, CSRF, signed admin/fan cookies, logout and MP4 retrieval. Synthetic auth wall clock: admin '+loginMs+'ms, fan '+fanMs+'ms (NOT hosted CPU quota).');
}catch(e){console.error(e.message);process.exitCode=1}finally{if(mf)await mf.dispose().catch(()=>{});try{rmSync(base,{recursive:true,force:true})}catch{}}
