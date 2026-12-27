import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeStore,orderLines,LEGACY_ID,SEED,productPrice} from '../public/store-core.js';
import {blank,sanitize} from '../lib/model.js';
import handler from '../api/club.js';
const legacy={id:LEGACY_ID,title:'Diadora üst yuvarlak yaka',body:'Mevcut beden L',price:'1000',image:'',website:''};
test('seed two distinct categories, both M/L/XL and set price 1500, preserve existing shirt, do not resurrect deleted kit',()=>{
 const data=initializeStore({...blank(),store:[legacy]});
 assert.equal(data.store.length,3);assert.equal(data.store[0].sizes,'L');
 for(const row of data.store.slice(1)){assert.equal(row.price,'1500');assert.equal(row.sizes,'M,L,XL');assert.match(row.body,/Alt ve üst birlikte/);}
 assert.equal(new Set(data.store.slice(1).map(r=>r.category)).size,2);
 assert.ok(!data.store.some(r=>r.id==='store-forma-kirmizi-2026'));
 const removed=sanitize({...data,store:data.store.filter(r=>r.id!==SEED[0].id)});
 assert.equal(initializeStore(removed).store.length,2);
 assert.throws(()=>sanitize({...data,store:[{...SEED[0],sizes:'M,INVALID'}]}));
});
test('cart validates product, sizes and server price; mixed order totals 3000, legacy shirt remains 1000 L only',()=>{
 const catalog=initializeStore({...blank(),store:[legacy]}).store;
 const items=[{productId:SEED[0].id,size:'M',quantity:1,expectedPrice:1500},{productId:SEED[1].id,size:'XL',quantity:1,expectedPrice:1500}];
 const order=orderLines({items},catalog);assert.equal(order.total,3000);assert.equal(order.quantity,2);
 assert.equal(orderLines({items:[{...items[0],quantity:2}]},catalog).total,3000);
 assert.equal(orderLines({size:'L',quantity:1},catalog).total,1000);
 for(const m of [{...items[0],expectedPrice:100},{...items[0],productId:'red'},{...items[0],size:'S'},{...items[0],quantity:-1}])assert.throws(()=>orderLines({items:[m]},catalog));
 assert.throws(()=>orderLines({size:'M',quantity:1},catalog));assert.throws(()=>orderLines({items:[items[0]]},catalog.filter(r=>r.id!==SEED[0].id)));assert.equal(productPrice('0'),null);
});
test('public order endpoint stores correct product/size/line totals, denies tampered values and invalid or discontinued items, never sends real order',async()=>{
 const real=global.fetch,env={UPSTASH_REDIS_REST_URL:'https://mock-store.invalid',UPSTASH_REDIS_REST_TOKEN:'mock',ADMIN_PASSWORD:'test-only-password-for-store'};
 Object.assign(process.env,env);let stored=[],rate=0;
 global.fetch=async(url,o)=>{assert.equal(url,env.UPSTASH_REDIS_REST_URL);const [cmd,...args]=JSON.parse(o.body);let result=null;
 if(cmd==='GET'&&args[0]==='kayaliogluspor:content:v1')result=JSON.stringify({...blank(),store:[legacy]});
 if(cmd==='EVAL')result=++rate;
 if(cmd==='LPUSH'&&args[0]==='ks:store:orders'){stored.push(JSON.parse(args[1]));result=1;}
 return {ok:true,json:async()=>({result})}};
 const call=async(body,origin='https://ks.test')=>{const res={setHeader(){},status(n){this.code=n;return this},json(v){this.body=v;return this}};await handler({method:'POST',query:{action:'order'},body,headers:{host:'ks.test',origin}},res);return res};
 const base={name:'Test Müşteri',phone:'00000000000',address:'Test örnek teslimat adresi',items:[{productId:SEED[0].id,size:'L',quantity:1,expectedPrice:1500},{productId:SEED[1].id,size:'XL',quantity:2,expectedPrice:1500}]};
 try{
 assert.equal((await call(base,'https://bad.test')).code,403);
 assert.equal((await call({...base,items:[{...base.items[0],expectedPrice:1}]})).code,400);
 assert.equal(stored.length,0);
 const r=await call(base);assert.equal(r.code,200);assert.equal(r.body.total,4500);assert.equal(stored.length,1);assert.equal(stored[0].items[1].total,3000);assert.equal(stored[0].items[1].size,'XL');
 assert.equal((await call({...base,items:[{...base.items[0],size:'S'}]})).code,400);assert.equal(stored.length,1);
 }finally{global.fetch=real;for(const k in env)delete process.env[k]}
});

test('Mağaza1956 replaces the prior default store banner without changing other slides',async()=>{
 const {defaultAppearance,safeAppearance}=await import('../public/appearance.js');const d=defaultAppearance();
 const before=structuredClone(d);before.banners[1]={title:'KAYALIOĞLU',subtitle:'STORE.',description:'Sarı kırmızı renkleri üzerinde taşı.',button:'Store’a git',target:'store',image:''};
 const after=safeAppearance(before);
 assert.equal(after.banners[1].title,'Mağaza1956');assert.equal(after.banners[1].button,'Mağazayı keşfet');
 assert.deepEqual(after.banners[0],d.banners[0]);assert.deepEqual(after.banners[2],d.banners[2]);
 const fs=await import('node:fs');const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),view=fs.readFileSync(new URL('../public/storefront.js',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 assert.match(app,/\['store','◇','Mağaza1956'\]/);assert.match(app,/store-forma-sari-2026','store-forma-cubuklu-2026/);assert.match(app,/magaza-banner-products/);assert.match(view,/logo.alt='Mağaza1956'/);
 assert.match(sw,/magaza1956-logo.webp/);assert.match(sw,/store-forma-sari-product.svg/);assert.match(sw,/store-forma-cubuklu-product.svg/);
});

test('mobile nav replaces only the News shortcut, preserving the News menu and all four bottom destinations',async()=>{
 const fs=await import('node:fs'),app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(app,/\['#bottom',\['home','matches','store','tv'\]/);
 assert.match(app,/\['news','▤','Haberler'\]/);
 assert.match(app,/selector==='#bottom'\&\&k==='store'/);
 assert.match(app,/brand.src='\/media\/magaza1956-nav-logo.webp'/);
 assert.match(app,/b.setAttribute\('aria-label','Mağaza1956'\)/);
 const sw=fs.readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');assert.match(sw,/magaza1956-nav-logo.webp/);
});

test('bottom shortcuts use home icon, larger ball and original TV logo while keeping routes and labels',async()=>{
 const fs=await import('node:fs'),app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),css=fs.readFileSync(new URL('../public/style.css',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 assert.match(app,/bottom-home-icon/);assert.match(app,/bottom-ball-icon/);assert.match(app,/bottom-tv-logo/);assert.match(app,/logo.src='\/media\/ks-tv-nav-logo.webp'/);
 assert.match(css,/bottom-ball-icon\{[^}]*font-size:26px/);assert.match(sw,/ks-tv-nav-logo.webp/);assert.ok(fs.existsSync(new URL('../public/media/ks-tv-nav-logo.webp',import.meta.url)));
});

test('shop banner preserves full portrait photos on desktop and mobile, without square crop',async()=>{
 const fs=await import('node:fs'),css=fs.readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
 assert.match(css,/\.magaza-banner-product\{[^}]*aspect-ratio:4\/5/);
 assert.match(css,/\.magaza-banner-product img\{[^}]*object-fit:contain/);
 assert.ok(!/\.magaza-banner-product\{[^}]*aspect-ratio:1(?:;|\})/.test(css));
 assert.ok(!/\.magaza-banner-product img\{[^}]*object-fit:cover/.test(css));
});

test('carousel shares fixed mobile height, places unclipped photo subjects behind foreground text',async()=>{
 const fs=await import('node:fs'),css=fs.readFileSync(new URL('../public/style.css',import.meta.url),'utf8'),app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.match(css,/\.hero\.hero-carousel,\.hero\.hero-carousel\.magaza-collection\{height:clamp\(260px,70vw,320px\);min-height:clamp\(260px,70vw,320px\);max-height:clamp\(260px,70vw,320px\)/);
 assert.doesNotMatch(css,/\[data-kit=(yellow|striped)\] img\{clip-path:polygon\(/);
 assert.match(css,/\.magaza-collection \.hero-content\{position:relative;z-index:3/);assert.match(app,/figure.dataset.kit/);
});

test('home banner uses uploaded stacked brand mark separately from store masthead and bottom navigation',async()=>{
 const fs=await import('node:fs'),app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),view=fs.readFileSync(new URL('../public/storefront.js',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 assert.match(app,/logo.src='\/media\/magaza1956-banner-logo.webp'/);assert.match(view,/logo.src='\/media\/magaza1956-logo.webp'/);assert.match(sw,/magaza1956-banner-logo.webp/);assert.ok(fs.existsSync(new URL('../public/media/magaza1956-banner-logo.webp',import.meta.url)));
});

test('legacy training top replaces only original portrait and preserves later admin photo',()=>{const original='https://kayaliogluspor.vercel.app/api/club?action=image&id=241fd3bb5ad3812701d3c71ff64014f1151cf549fe9fe23ea9ddb18961ace055';const old={...legacy,image:original};const data=initializeStore({...blank(),store:[old]});assert.match(data.store[0].image,/store-diadora-top-product.svg$/);assert.equal(data.store[0].price,legacy.price);const custom={...data,store:[{...data.store[0],image:'https://example.com/new.png'}]};assert.equal(initializeStore(custom).store[0].image,'https://example.com/new.png');});
