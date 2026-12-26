import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAppearance,sanitizeAppearance,safeAppearance,normalizeMenu,contrastText} from '../public/appearance.js';
import {crestFor} from '../public/team-crests.js';
import {blank,sanitize} from '../lib/model.js';
import club from '../api/club.js';
const request=(method='GET',action='',body={},cookie='')=>({method,query:{action},body,headers:{cookie,host:'ks.test',origin:'https://ks.test','x-forwarded-for':'127.0.0.1'}});
async function call(req){const out={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}};await club(req,out);return out}
test('old club contents with no appearance get the existing identity and three banners',()=>{
 const legacy=blank();delete legacy.appearance;assert.deepEqual(sanitize(legacy).appearance,defaultAppearance());
});
test('admin can adjust color, carousel, menu and known / new rival crests',()=>{
 const d=defaultAppearance();d.primary='#112233';d.secondary='#ffee44';d.carouselSeconds=8;d.banners[0].image='https://ks.test/api/club?action=image&id=sample';d.menuOrder=['home','tv','matches','admin'];d.crests=[{team:'Karabulutspor',image:'https://ks.test/karabulut.png'},{team:'Yeni Rakip Spor',image:'https://ks.test/new.png'}];
 const safe=sanitizeAppearance(d);assert.equal(safe.primary,'#112233');assert.equal(safe.carouselSeconds,8);assert.deepEqual(safe.menuOrder.slice(0,3),['home','tv','matches']);assert.equal(safe.menuOrder.at(-1),'admin');assert.equal(crestFor('Karabulut',safe.crests),'https://ks.test/karabulut.png');assert.equal(crestFor('Yeni Rakip Spor',safe.crests),'https://ks.test/new.png');
});
test('no hidden admin menu, invalid color, injected URL, duplicate crest or changed club crest',()=>{
 const make=()=>defaultAppearance();
 for(const invalid of [
  {...make(),primary:'red; position:fixed'},
  {...make(),carouselSeconds:0},
  {...make(),menuOrder:['home','tv','tv']},
  {...make(),banners:[{...make().banners[0],target:'admin'}]},
  {...make(),banners:[{...make().banners[0],image:'javascript:alert(1)'}]},
  {...make(),crests:[{team:'Karabulut',image:'http://example.test/logo.png'}]},
  {...make(),crests:[{team:'Kayalıoğluspor',image:'https://example.test/logo.png'}]},
  {...make(),crests:[{team:'Karabulut',image:'https://x.test/1'},{team:'Karabulutspor',image:'https://x.test/2'}]}
 ])assert.throws(()=>sanitizeAppearance(invalid));
 assert.equal(normalizeMenu(['admin','tv','home'])[0],'home');assert.equal(normalizeMenu(['admin','tv','home']).at(-1),'admin');
 assert.deepEqual(safeAppearance({primary:'not-a-color'}),defaultAppearance());assert.equal(contrastText('#000000'),'#ffffff');assert.equal(contrastText('#ffffff'),'#161616');
});
test('appearance works through authenticated save, public read and legacy save; no real storage',async()=>{
 const env={UPSTASH_REDIS_REST_URL:'https://mock.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD:'test-only-appearance-password'};Object.assign(process.env,env);
 let stored=null;const db=new Map(),real=global.fetch;global.fetch=async(url,o)=>{assert.equal(url,env.UPSTASH_REDIS_REST_URL);const [cmd,...a]=JSON.parse(o.body);let result=null;
 if(cmd==='GET')result=a[0]==='kayaliogluspor:content:v1'?stored:db.get(a[0])??null;
 if(cmd==='SET'){db.set(a[0],a[1]);result='OK'}if(cmd==='DEL')result=Number(db.delete(a[0]));
 if(cmd==='EVAL'){if(a[0].includes('INCR'))result=1;else{const current=stored?JSON.parse(stored).version:0;result=Number(current===Number(a[3]));if(result)stored=a[4]}}
 return {ok:true,json:async()=>({result})}};
 try{
  const design=defaultAppearance();design.primary='#123456';design.banners[0].title='ÖZMACIRLAR';
  assert.equal((await call(request('POST','save',{data:{...blank(),appearance:design}}))).code,401);
  const login=await call(request('POST','login',{password:env.ADMIN_PASSWORD}));assert.equal(login.code,200);const session=login.headers['Set-Cookie'].split(';')[0];
  const saved=await call(request('POST','save',{data:{...blank(),appearance:design}},session));assert.equal(saved.code,200);
  const publicRes=await call(request());assert.equal(publicRes.body.data.appearance.primary,'#123456');assert.equal(publicRes.body.data.appearance.banners[0].title,'ÖZMACIRLAR');
  const legacy=structuredClone(saved.body.data);delete legacy.appearance;legacy.news=[{id:'test',title:'Test',date:'2026-12-24',body:'Deneme',image:''}];
  const savedLegacy=await call(request('POST','save',{data:legacy},session));assert.equal(savedLegacy.code,200);assert.equal(savedLegacy.body.data.appearance.primary,'#123456');assert.equal(savedLegacy.body.data.news.length,1);
  const bad=structuredClone(savedLegacy.body.data);bad.appearance.primary='javascript:bad';assert.equal((await call(request('POST','save',{data:bad},session))).code,400);
  const reset=structuredClone(savedLegacy.body.data);reset.appearance=defaultAppearance();const resetResult=await call(request('POST','save',{data:reset},session));assert.equal(resetResult.code,200);assert.equal(resetResult.body.data.news.length,1);
 }finally{global.fetch=real;for(const key of Object.keys(env))delete process.env[key]}
});

test('store banner does not advertise an unconfirmed new collection, including stored previous default',async()=>{
 const {defaultAppearance,safeAppearance}=await import('../public/appearance.js');const d=defaultAppearance();
 assert.equal(d.banners[1].description,'Sarı kırmızıyı üzerinde taşı.');
 const old=structuredClone(d);old.banners[1].description='Yeni forma koleksiyonu. Sarı kırmızıyı üzerinde taşı.';
 assert.equal(safeAppearance(old).banners[1].description,'Sarı kırmızıyı üzerinde taşı.');
 old.banners[1].description='Kulübün resmî ürünleri';assert.equal(safeAppearance(old).banners[1].description,'Kulübün resmî ürünleri');
});
