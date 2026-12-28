import test from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync,createHash} from 'node:crypto';
import handler from '../api/club.js';
import {blank} from '../lib/model.js';
function req(method='GET',action='',body={},cookie='',origin='https://ks.test'){return {method,query:{action},body,headers:{host:'ks.test',origin,cookie,'x-forwarded-for':'127.0.0.1'}}}
async function call(request){const out={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}};await handler(request,out);return out}
test('unconfigured mode is read-only and empty',async()=>{delete process.env.UPSTASH_REDIS_REST_URL;delete process.env.UPSTASH_REDIS_REST_TOKEN;delete process.env.ADMIN_PASSWORD_HASH;const r=await call(req());assert.equal(r.code,200);assert.deepEqual(r.body.data,blank());assert.equal((await call(req('POST','save',{data:blank()}))).code,503)});
test('authenticated CRUD flow with mock storage, CSRF, expired/logout and version collision',async()=>{
 const env={UPSTASH_REDIS_REST_URL:'https://mock.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD_HASH:'0'.repeat(32)+':'+scryptSync('test-password-123','0'.repeat(32),64).toString('hex')};Object.assign(process.env,env);
 const db=new Map(),real=global.fetch;global.fetch=async(url,o)=>{const [cmd,...a]=JSON.parse(o.body);let result=null;if(cmd==='GET')result=db.get(a[0])??null;if(cmd==='SET'){db.set(a[0],a[1]);result='OK'}if(cmd==='DEL'){result=a.reduce((n,k)=>n+Number(db.delete(k)),0)}if(cmd==='EVAL'){if(a[0].includes('INCR')){result=Number(db.get(a[2])||0)+1;db.set(a[2],result)}else if(a[0].startsWith('-- ks-yt-forget')){const [,len,key,oldSession,oldToken,oldActive,bound,owner]=a;if(db.get(key)===bound&&(bound===owner||!db.get(oldSession))){for(const k of [key,oldToken,oldActive])db.delete(k);result=1}else result=0}else {const old=db.get(a[2]);const v=old?JSON.parse(old).version:0;result=Number(v===Number(a[3]));if(result)db.set(a[2],a[4])}}return {ok:true,json:async()=>({result})}};
 try{
 assert.equal((await call(req('POST','save',{data:blank()}))).code,401);
 assert.equal((await call(req('POST','login',{password:'test-password-123'},'','https://other.test'))).code,403);
 assert.equal((await call(req('POST','login',{password:'wrong'}))).code,401);
 const login=await call(req('POST','login',{password:'test-password-123'}));assert.equal(login.code,200);assert.match(login.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Strict/);const session=login.headers['Set-Cookie'].split(';')[0];
 assert.equal((await call(req('GET','session',{},session))).body.authenticated,true);
 const d=blank();d.news.push({id:'test',title:'Test',date:'2026-12-23',body:'Test',image:''});const save=await call(req('POST','save',{data:d},session));assert.equal(save.code,200);assert.equal(save.body.data.version,1);assert.equal((await call(req())).body.data.news[0].title,'Test');assert.equal((await call(req('POST','save',{data:d},session))).code,409);
 const next=save.body.data;next.news=[];next.magazine=[{id:'issue-one',title:'Test dergi',date:'2026-12-25',body:'İlk sayı',image:'',pageImages:'https://example.test/01.jpg\nhttps://example.test/02.jpg',pdf:'https://example.test/dergi.pdf'}];const issueSave=await call(req('POST','save',{data:next},session));assert.equal(issueSave.code,200);
 const outdated=structuredClone(issueSave.body.data);delete outdated.magazine[0].pageImages;delete outdated.magazine[0].pdf;const preserved=await call(req('POST','save',{data:outdated},session));assert.equal(preserved.code,200);assert.equal(preserved.body.data.magazine[0].pageImages,'https://example.test/01.jpg\nhttps://example.test/02.jpg');assert.equal(preserved.body.data.magazine[0].pdf,'https://example.test/dergi.pdf');
 const intentional=structuredClone(preserved.body.data);intentional.magazine[0].pageImages='';intentional.magazine[0].pdf='';const cleared=await call(req('POST','save',{data:intentional},session));assert.equal(cleared.code,200);assert.equal(cleared.body.data.magazine[0].pageImages,'');
 const hash=v=>createHash('sha256').update(v).digest('hex'),owner=hash(session.split('=')[1]),remember='9'.repeat(64),rememberKey='ks:yt:remember:'+hash(remember);db.set(rememberKey,owner);db.set('ks:yt:token:'+owner,'encrypted');db.set('ks:yt:active:'+owner,'active');
 const logout=await call(req('POST','logout',{},session+'; ks_yt_remember='+remember));assert.equal(logout.code,200);assert.ok(logout.headers['Set-Cookie'].some(v=>v.startsWith('ks_yt_remember=;')));assert.equal(db.has(rememberKey),false);assert.equal(db.has('ks:yt:token:'+owner),false);assert.equal((await call(req('POST','save',{data:next},session))).code,401);
 }finally{global.fetch=real;for(const key of Object.keys(env))delete process.env[key]}
});
test('mobile setup supports Vercel KV variables and strong server-only password',async()=>{
 const env={KV_REST_API_URL:'https://mock.invalid',KV_REST_API_TOKEN:'mock',ADMIN_PASSWORD:'test-only-strong-password'};Object.assign(process.env,env);
 const real=global.fetch;global.fetch=async(url,o)=>{assert.equal(url,env.KV_REST_API_URL);const [cmd]=JSON.parse(o.body);return {ok:true,json:async()=>({result:cmd==='EVAL'?1:null})}};
 try{
 assert.equal((await call(req())).body.configured,true);
 assert.equal((await call(req('POST','login',{password:'wrong'}))).code,401);
 assert.equal((await call(req('POST','login',{password:env.ADMIN_PASSWORD}))).code,200);
 process.env.ADMIN_PASSWORD='short';assert.equal((await call(req())).body.configured,false);
 }finally{global.fetch=real;for(const key of Object.keys(env))delete process.env[key]}
});
