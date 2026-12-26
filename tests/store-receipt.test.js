import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReceipt,validOrderRef,RECEIPT_TTL} from '../lib/store-receipt.js';
import {SHOP_BANK,SEED} from '../public/store-core.js';
import {blank} from '../lib/model.js';
import handler from '../api/club.js';
const reference='KS-'+ 'A'.repeat(32), receipt={type:'application/pdf',base64:Buffer.from('%PDF-1.7\nExample only').toString('base64')};
test('checkout bank account is existing club account and receipt validation rejects mismatched contents and oversize',()=>{
 assert.equal(SHOP_BANK.recipient,'Kayalıoğlu Spor Kulübü');assert.equal(SHOP_BANK.iban,'TR900011100000000134326040');
 assert.ok(validOrderRef(reference));assert.ok(!validOrderRef('KS-foo'));assert.deepEqual(validateReceipt(receipt),receipt);
 for(const input of [{...receipt,type:'image/png'},{...receipt,base64:'invalid!'},{...receipt,base64:Buffer.alloc(2000001).toString('base64')},{type:'text/html',base64:receipt.base64},null])assert.throws(()=>validateReceipt(input));
});
test('receipt order is atomic, duplicate submission is not re-notified, private admin-only download and notice; no live calls',async()=>{
 const real=global.fetch,env={UPSTASH_REDIS_REST_URL:'https://checkout-test.invalid',UPSTASH_REDIS_REST_TOKEN:'test',ADMIN_PASSWORD:'test-only-password-for-store'};
 Object.assign(process.env,env);let orders=[],store=new Map(),notices=[],rate=0;
 global.fetch=async(url,o)=>{assert.equal(url,env.UPSTASH_REDIS_REST_URL);const [cmd,...args]=JSON.parse(o.body);let result=null;
  if(cmd==='GET'&&args[0]==='kayaliogluspor:content:v1')result=JSON.stringify(blank());
  else if(cmd==='GET'&&args[0].startsWith('kayaliogluspor:session:'))result='1';
  else if(cmd==='GET'&&args[0]==='ks:push:keys')result=JSON.stringify({publicKey:'test',privateKey:'test'});
  else if(cmd==='GET')result=store.get(args[0])??null;
  else if(cmd==='EVAL'&&args[1]===1)result=++rate;
  else if(cmd==='EVAL'&&args[1]===3){const [script,count,guard,proof,list,digest,body,row,ttl]=args;assert.equal(Number(ttl),RECEIPT_TTL);assert.match(script,/LPUSH/);assert.equal(list,'ks:store:orders');const previous=store.get(guard);if(previous)result=previous===digest?2:0;else{store.set(guard,digest);store.set(proof,body);orders.push(JSON.parse(row));result=1;}}
  else if(cmd==='SET'){if(args[0].startsWith('ks:push:history:admin:'))notices.push(JSON.parse(args[1]));store.set(args[0],args[1]);result='OK'}
  else if(cmd==='LRANGE')result=orders.map(JSON.stringify);
  return {ok:true,json:async()=>({result})}
 };
 const call=async(action,body,admin=false,method='POST')=>{const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}};await handler({method,query:{action},body,headers:{host:'ks.test',origin:'https://ks.test',...(admin?{cookie:'ks_session='+'b'.repeat(64)}:{})}},res);return res};
 const base={reference,receipt,name:'Test Alıcı',phone:'00000000000',address:'Test örnek teslimat adresi',items:[{productId:SEED[0].id,size:'M',quantity:1,expectedPrice:1500}]};
 try{
  assert.equal((await call('orderCheckout',{...base,receipt:null})).code,400);
  assert.equal((await call('orderCheckout',{...base,items:[{...base.items[0],expectedPrice:1}]})).code,400);
  const good=await call('orderCheckout',base);assert.equal(good.code,200);assert.equal(good.body.receiptReceived,true);assert.equal(good.body.total,1500);assert.equal(orders.length,1);assert.equal(orders[0].hasReceipt,true);assert.ok(!('receipt' in orders[0]));
  assert.equal(notices.length,1);assert.match(notices[0].title,/Yeni dekont/);assert.ok(!JSON.stringify(notices[0]).includes(base.name));assert.ok(!JSON.stringify(notices[0]).includes(receipt.base64));
  assert.equal((await call('orderCheckout',base)).code,200);assert.equal(orders.length,1);assert.equal(notices.length,1);
  assert.equal((await call('orderCheckout',{...base,name:'Farklı müşteri'})).code,409);
  assert.equal((await call('orderReceipt',{id:reference})).code,401);
  assert.equal((await call('orderReceipt',{id:reference},false,'GET')).code,405);
  const download=await call('orderReceipt',{id:reference},true);assert.equal(download.code,200);assert.deepEqual(download.body.receipt,receipt);assert.equal(download.headers['Cache-Control'],'no-store');
  assert.equal((await call('orders',{})).code,401);const admin=await call('orders',{},true);assert.equal(admin.code,200);assert.equal(admin.body.orders.length,1);assert.ok(!JSON.stringify(admin.body).includes(receipt.base64));
 }finally{global.fetch=real;for(const k in env)delete process.env[k]}
});
