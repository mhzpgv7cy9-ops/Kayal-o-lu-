import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import handler from '../api/push.js';
const origin='https://ks.test',id='a'.repeat(64),privateId='b'.repeat(64),session='c'.repeat(64);
const hash=s=>createHash('sha256').update(s).digest('hex');
async function request(query,cookie=''){const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}};await handler({method:'GET',query,headers:{cookie,origin,host:'ks.test'}},res);return res}
test('exact notice lookup independent from 200-record list, no private disclosure without authenticated session',async()=>{
 const db=new Map([['ks:push:history:public:'+id,JSON.stringify({id,title:'Kulüp bildirimi',body:'Tam metin\nSatır 2',page:'matches',matchId:'fixture'})],['ks:push:history:admin:'+privateId,JSON.stringify({id:privateId,title:'Store siparişi',body:'Özel',page:'admin'})],['kayaliogluspor:session:'+hash(session),'1']]);
 const before=global.fetch,lookups=[];global.fetch=async(_u,o)=>{const [op,key]=JSON.parse(o.body);lookups.push([op,key]);return {ok:true,json:async()=>({result:db.get(key)??null})}};
 try{
 let r=await request({notice:id});assert.equal(r.code,200);assert.equal(r.body.row.body,'Tam metin\nSatır 2');assert.equal(r.body.row.matchId,'fixture');assert.equal(r['Cache-Control'],'no-store');
 r=await request({notice:privateId});assert.equal(r.code,404);assert.equal(lookups.filter(x=>x[1].startsWith('ks:push:history:admin:')).length,0);
 r=await request({notice:privateId},'ks_session='+session);assert.equal(r.code,200);assert.equal(r.body.row.body,'Özel');
 r=await request({notice:'../admin'});assert.equal(r.code,404);
 }finally{global.fetch=before}
});
