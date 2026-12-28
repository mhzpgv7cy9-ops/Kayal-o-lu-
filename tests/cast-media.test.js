import test from 'node:test';import assert from 'node:assert/strict';
import {validateCastSponsor,CAST_SPONSOR_TTL} from '../lib/cast-sponsor.js';
import {privacyMode,safeCastCrest} from '../public/cast-media.js';
import {sanitizeCastState} from '../lib/cast-room.js';
test('sponsor uploads accept raster only, bounded size and expire without replacing club content',()=>{const png=Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001','hex').toString('base64');assert.equal(validateCastSponsor({type:'image/png',base64:png}).type,'image/png');assert.throws(()=>validateCastSponsor({type:'image/svg+xml',base64:png}));assert.throws(()=>validateCastSponsor({type:'image/jpeg',base64:png}));assert.throws(()=>validateCastSponsor({type:'image/png',base64:'a'.repeat(2700000)}));assert.equal(CAST_SPONSOR_TTL,86400)});
test('defaults private, only explicit supported privacy and same-origin crest are accepted',()=>{assert.equal(privacyMode(''),'private');assert.equal(privacyMode('public'),'public');const origin='https://kayaliogluspor.vercel.app';assert.equal(safeCastCrest('/club-logo.png',origin),'/club-logo.png');assert.equal(safeCastCrest('https://other.com/crests/a.png',origin),'');const s=sanitizeCastState({homeCrest:'/club-logo.png',awayCrest:'https://other.com/crests/x.png'},Date.now());assert.equal(s.youtubePrivacy,'private');assert.equal(s.homeCrest,'/club-logo.png');assert.equal(s.awayCrest,'');assert.equal(sanitizeCastState({youtubePrivacy:'unlisted'}).youtubePrivacy,'unlisted');assert.throws(()=>sanitizeCastState({youtubePrivacy:'anything'}))});
test('HTTP sponsor upload is admin-only and uses temporary bounded image storage',async()=>{
 const {default:handler}=await import('../api/club.js');const oldFetch=global.fetch,old={};const env={UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD:'long-test-password-only'};for(const [k,v] of Object.entries(env)){old[k]=process.env[k];process.env[k]=v}
 let stored=null;global.fetch=async(url,opts)=>{assert.equal(url,env.UPSTASH_REDIS_REST_URL);const [cmd,...args]=JSON.parse(opts.body);let result;if(cmd==='GET')result=args[0].startsWith('kayaliogluspor:session:')?'1':stored&&stored[0]===args[0]?stored[1]:null;else if(cmd==='EVAL')result=1;else if(cmd==='SET'){stored=args;result='OK'}else throw Error(cmd);return {ok:true,json:async()=>({result})}};
 const token='ks_session='+'a'.repeat(64),png=Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001','hex').toString('base64');
 const req=async(method,action,body,auth='',origin='https://club.test',extra={})=>{const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(b){this.body=b;return this},send(b){this.body=b;return this}};await handler({method,query:{action,...extra},body,headers:{host:'club.test',origin,cookie:auth}},res);return res};
 try{assert.equal((await req('POST','castSponsorUpload',{type:'image/png',base64:png})).code,401);assert.equal((await req('POST','castSponsorUpload',{type:'image/png',base64:png},token,'https://foreign.test')).code,403);assert.equal((await req('POST','castSponsorUpload',{type:'image/svg+xml',base64:png},token)).code,400);assert.equal(stored,null);const result=await req('POST','castSponsorUpload',{type:'image/png',base64:png},token);assert.equal(result.code,200);assert.match(result.body.id,/^[a-f0-9]{64}$/);assert.equal(stored[2],'EX');assert.equal(stored[3],86400);assert.equal(JSON.parse(stored[1]).temporary,true);const read=await req('GET','image',{},'','https://club.test',{id:result.body.id});assert.equal(read.code,200);assert.equal(read.headers['Cache-Control'],'public, max-age=300')}finally{global.fetch=oldFetch;for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});

test('edge background becomes transparent without erasing enclosed white logo details and five-second rotation loops',async()=>{
 const {removeFlatSponsorBackground,sponsorRotationAt}=await import('../public/cast-media.js');
 const w=9,h=9,pixels=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=(y*w+x)*4,edge=x>=2&&x<=6&&y>=2&&y<=6&&(x===2||x===6||y===2||y===6);pixels.set(edge?[24,24,24,255]:[255,255,255,255],o)}
 assert.equal(removeFlatSponsorBackground(pixels,w,h),true);assert.equal(pixels[3],0);assert.equal(pixels[(4*w+4)*4+3],255);assert.equal(pixels[(2*w+2)*4+3],255);
 const rows=['a','b','c'];assert.equal(sponsorRotationAt(rows,1000,5999),'a');assert.equal(sponsorRotationAt(rows,1000,6000),'b');assert.equal(sponsorRotationAt(rows,1000,11000),'c');assert.equal(sponsorRotationAt(rows,1000,16000),'a');
});
test('room sends only bounded same-origin sponsor archive URLs and retains the rotation start',()=>{
 const start=1700000000000,rows=[{name:'A',image:'/api/club?action=image&id='+'a'.repeat(64)},{name:'B',image:'/media/logo.webp'}];
 const state=sanitizeCastState({sponsorRotation:rows,sponsorRotationStartedAt:start},start+9000);
 assert.deepEqual(state.sponsorRotation,rows);assert.equal(state.sponsorRotationStartedAt,start);
 assert.throws(()=>sanitizeCastState({sponsorRotation:[{name:'A',image:'https://untrusted.example/logo.png'}]}));
 assert.throws(()=>sanitizeCastState({sponsorRotation:Array.from({length:31},()=>rows[0])}));
});
test('persistent sponsor archive writes without expiration and delete is restricted to archived images',async()=>{
 const {default:handler}=await import('../api/club.js');const oldFetch=global.fetch,old={};const env={UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD:'long-test-password-only'};for(const [k,v] of Object.entries(env)){old[k]=process.env[k];process.env[k]=v}
 const archive=new Map(),images=new Map(),calls=[];
 global.fetch=async(url,opts)=>{const [cmd,...a]=JSON.parse(opts.body);calls.push([cmd,...a]);let result;if(cmd==='GET'){result=a[0].startsWith('kayaliogluspor:session:')?'1':images.get(a[0])||null}else if(cmd==='HVALS'){result=[...archive.values()]}else if(cmd==='SMEMBERS'){result=[]}else if(cmd==='EVAL'&&a[0].includes('INCR')){result=1}else if(cmd==='EVAL'&&a[0].includes('HLEN')){const [lua,count,key,img,hidden,id,encoded,row]=a;assert.ok(!lua.includes('EXPIRE')&&!lua.includes("'EX'"));archive.set(id,row);images.set(img,encoded);result=row}else if(cmd==='EVAL'&&a[0].includes('HDEL')){const [lua,count,key,img,hidden,id]=a;assert.ok(archive.has(id));archive.delete(id);images.delete(img);result=1}else throw Error(cmd);return {ok:true,json:async()=>({result})}};
 const token='ks_session='+'a'.repeat(64),png=Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001','hex').toString('base64');
 const req=async(method,action,body,auth='',extra={})=>{const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(b){this.body=b;return this},send(b){this.body=b;return this}};await handler({method,query:{action,...extra},body,headers:{host:'club.test',origin:'https://club.test',cookie:auth}},res);return res};
 try{assert.equal((await req('POST','castSponsorArchiveList',{})).code,401);
 const add=await req('POST','castSponsorArchiveUpload',{type:'image/png',base64:png,name:'Test sponsor'},token);assert.equal(add.code,200);assert.match(add.body.row.id,/^[a-f0-9]{64}$/);
 const list=await req('POST','castSponsorArchiveList',{},token);assert.equal(list.body.rows[0].name,'Test sponsor');
 assert.equal((await req('GET','image',{},'',{id:add.body.row.id})).code,200);
 assert.equal((await req('POST','castSponsorArchiveDelete',{id:add.body.row.id},token)).code,200);assert.equal((await req('GET','image',{},'',{id:add.body.row.id})).code,404);
 }finally{global.fetch=oldFetch;for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});
test('saturated backdrop is removed inside lettering without removing neutral enclosed shield fills',async()=>{
 const {removeFlatSponsorBackground}=await import('../public/cast-media.js'),w=9,h=9,p=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=(y*w+x)*4,b=x>=2&&x<=6&&y>=2&&y<=6&&(x===2||x===6||y===2||y===6);p.set(b?[255,255,255,255]:[57,7,97,255],o)}
 removeFlatSponsorBackground(p,w,h);assert.equal(p[(4*w+4)*4+3],0);assert.equal(p[(2*w+2)*4+3],255);
});
