import test from 'node:test';
import assert from 'node:assert/strict';
import cron from '../api/cron.js';
import club from '../api/club.js';
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}});
test('unavailable upstream: returns explicit degraded status without touching storage or sending',async()=>{
 const original=global.fetch;process.env.CRON_SECRET='test-secret';
 let calls=0;global.fetch=async()=>{calls++;return {ok:false,json:async()=>({available:false})}};
 try{const r=response();await cron({method:'GET',headers:{authorization:'Bearer test-secret'}},r);assert.equal(r.code,200);assert.equal(r.body.degraded,true);assert.equal(r.body.sent,0);assert.equal(calls,1)}
 finally{global.fetch=original;delete process.env.CRON_SECRET}
});
test('invalid cron secret never contacts upstream, even nonascii auth',async()=>{
 const original=global.fetch;process.env.CRON_SECRET='test-secret';global.fetch=async()=>{throw Error('unexpected external call')};
 try{const r=response();await cron({method:'GET',headers:{authorization:'Bearer tést-secret'}},r);assert.equal(r.code,401)}
 finally{global.fetch=original;delete process.env.CRON_SECRET}
});
test('public cache is opt-in, private and admin endpoints are not cached',async()=>{
 const publicResult=response(),regularResult=response(),privateResult=response();
 await club({method:'GET',query:{public:'1'},headers:{}},publicResult);
 await club({method:'GET',query:{},headers:{}},regularResult);
 await club({method:'GET',query:{action:'session',public:'1'},headers:{}},privateResult);
 assert.match(publicResult.headers['Cache-Control'],/s-maxage=5/);
 assert.equal(regularResult.headers['Cache-Control'],'no-store');
 assert.equal(privateResult.headers['Cache-Control'],'no-store');
 assert(!('orders' in publicResult.body.data));assert(!('fanMembers' in publicResult.body.data));
});
