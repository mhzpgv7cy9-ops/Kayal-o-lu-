import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyBridgeToken,assistantNotification,BRIDGE_AUDIENCE} from '../lib/assistant-notification.js';
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'};
const now=1800000000;
const base={iss:'https://token.actions.githubusercontent.com',aud:BRIDGE_AUDIENCE,repository:'mhzpgv7cy9-ops/Kayal-o-lu-',repository_id:'1508953359',repository_owner_id:'372828444',actor_id:'372828444',workflow_ref:'mhzpgv7cy9-ops/Kayal-o-lu-/.github/workflows/assistant-notification.yml@refs/heads/main',ref:'refs/heads/main',event_name:'issues',runner_environment:'github-hosted',run_attempt:'1',iat:now-1,nbf:now-1,exp:now+300};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const token=(over={},header={})=>{const msg=enc({kid:'test',alg:'RS256',...header})+'.'+enc({...base,...over});return 'Bearer '+msg+'.'+sign('RSA-SHA256',Buffer.from(msg),privateKey).toString('base64url')};
const options={now,fetcher:async url=>{assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks');return {ok:true,json:async()=>({keys:[jwk]})}}};
test('signed scoped JWT only',async()=>{
  assert.equal(await verifyBridgeToken(token(),options),true);
  for(const bad of [{actor_id:'other'},{repository_id:'other'},{repository_owner_id:'other'},{aud:'other'},{iss:'other'},{workflow_ref:'other'},{ref:'refs/heads/test'},{event_name:'push'},{runner_environment:'self-hosted'},{run_attempt:'2'},{exp:now-1},{nbf:now+90},{iat:now-3600},{exp:now+3600}])
    assert.equal(await verifyBridgeToken(token(bad),options),false,JSON.stringify(bad));
  assert.equal(await verifyBridgeToken(token({},{alg:'none'}),options),false);
  const good=token();const pieces=good.split('.');pieces[2]='A'+pieces[2].slice(1);if(pieces.join('.')!==good)assert.equal(await verifyBridgeToken(pieces.join('.'),options),false);
  assert.equal(await verifyBridgeToken('Bearer invalid',options),false);
});
test('bridge dry run does not broadcast; real request cannot be resent',async()=>{
 const db=new Map(),broadcasts=[];
 const deps={verifyToken:async auth=>auth==='valid',redis:async(op,k,v,...args)=>{if(op==='GET')return db.get(k)||null;if(op==='SET'){if(args.includes('NX')&&db.has(k))return null;db.set(k,v);return 'OK'}throw Error(op)},broadcast:async(...args)=>{broadcasts.push(args);return {sent:2,failed:1,noticeId:'test'}}};
 const req=(data,auth='valid')=>({headers:{authorization:auth},body:data});
 const payload={requestId:'123',title:'Test',body:'Body',page:'home'};
 assert.equal((await assistantNotification(req(payload,'invalid'),deps)).status,401);
 assert.equal((await assistantNotification(req({requestId:'1',dryRun:true}),deps)).dryRun,true);
 assert.equal(broadcasts.length,0);
 assert.equal((await assistantNotification(req({...payload,page:'admin'}),deps)).status,400);
 const result=await assistantNotification(req(payload),deps);assert.equal(result.sent,2);assert.equal(result.noticeId,'test');
 assert.equal((await assistantNotification(req(payload),deps)).duplicate,true);
 assert.equal((await assistantNotification(req({...payload,title:'Changed'}),deps)).status,409);
 assert.equal(broadcasts.length,1);
});
test('partial failure is locked to prevent accidental repeat',async()=>{
 const db=new Map();let attempts=0;const deps={verifyToken:async()=>true,redis:async(op,k,v)=>{if(op==='GET')return db.get(k)||null;db.set(k,v);return 'OK'},broadcast:async()=>{attempts++;throw Error('uncertain')}};
 const req={headers:{},body:{requestId:'2',title:'Test',body:'Body',page:'home'}};
 await assert.rejects(()=>assistantNotification(req,deps));assert.equal((await assistantNotification(req,deps)).status,409);assert.equal(attempts,1);
});
