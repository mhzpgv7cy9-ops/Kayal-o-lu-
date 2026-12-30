import test from 'node:test';
import assert from 'node:assert/strict';
import {createTvRemoteService,TV_REMOTE_CAS,TV_REMOTE_TTL} from '../lib/cast-tv-remote.js';
import {createTvRemotePanel,remoteNextDecision,tvRemoteCode} from '../public/cast-tv-remote.js';
const code='1'.repeat(32),owner='a'.repeat(64),other='b'.repeat(64),stamp=1000000;
function harness(){
 let now=stamp,id=0;const rows=new Map();
 const redis=async(cmd,...args)=>{
  const k=cmd==='GET'?args[0]:args[2];
  const old=rows.get(k);const raw=old&&old.expires>now?old.value:null;
  if(cmd==='GET')return raw;
  assert.equal(cmd,'EVAL');assert.equal(args[0],TV_REMOTE_CAS);assert.equal(args[1],1);
  if((raw||'')!==args[3])return 0;if(!args[4])rows.delete(k);else rows.set(k,{value:args[4],expires:now+Number(args[5])*1000});return 1;
 };
 return {handle:createTvRemoteService({redis,now:()=>now,token:()=>String(++id).padStart(32,'0')}),setTime:v=>now=v};
}
const state=(key='tv:1:world')=>({code,current:{key,title:'World'},next:'Next',ready:true,live:true,streamKey:'forbidden'});
test('paired admin can skip exactly one current program; no secrets in view',async()=>{
 const {handle}=harness();
 await assert.rejects(handle('not-admin','tvRemoteStatus',{code}),{status:401});
 await assert.rejects(handle(owner,'tvRemoteStatus',{code}),{status:404});
 const first=await handle(owner,'tvRemotePulse',state());
 assert.equal(first.live,true);assert.equal(first.owner,undefined);assert.equal(first.streamKey,undefined);
 await assert.rejects(handle(other,'tvRemotePulse',state()),{status:403});
 const c=await handle(other,'tvRemoteNext',{code,currentKey:'tv:1:world'});
 assert.equal(c.ok,true);await assert.rejects(handle(other,'tvRemoteNext',{code,currentKey:'tv:1:world'}),{status:409});
 const pull=await handle(owner,'tvRemotePulse',state());assert.equal(pull.command.id,c.id);
 assert.equal(remoteNextDecision(pull.command,state(),stamp),true);
 const after=await handle(owner,'tvRemotePulse',{...state('tv:2:manisa'),ack:{id:c.id,status:'applied'}});
 assert.equal(after.pending,false);assert.deepEqual(after.lastAck,{id:c.id,status:'applied'});
 assert.equal(remoteNextDecision(pull.command,state('tv:2:manisa'),stamp),false);
 await assert.rejects(handle(other,'tvRemoteNext',{code,currentKey:'tv:1:world'}),{status:409});
 assert.equal((await handle(other,'tvRemoteStatus',{code})).current.key,'tv:2:manisa');
 await assert.rejects(handle(other,'tvRemoteClose',{code}),{status:403});
 await handle(owner,'tvRemoteClose',{code});await assert.rejects(handle(other,'tvRemoteStatus',{code}),{status:404});
});
test('expired and stale commands are not executed, unready next blocked, bad input denied',async()=>{
 const {handle,setTime}=harness();await handle(owner,'tvRemotePulse',state());
 await assert.rejects(handle(other,'tvRemoteNext',{code:'short',currentKey:'tv:1:world'}),{status:400});
 await assert.rejects(handle(other,'tvRemoteNext',{code,currentKey:'tv:9:world'}),{status:409});
 const c=await handle(other,'tvRemoteNext',{code,currentKey:'tv:1:world'});
 const stale=await handle(owner,'tvRemotePulse',state('tv:2:manisa'));
 assert.deepEqual(stale.lastAck,{id:c.id,status:'stale'});assert.equal(stale.command,null);
 const unready=await handle(owner,'tvRemotePulse',{...state('tv:2:manisa'),ready:false});
 assert.equal(unready.ready,false);
 await assert.rejects(handle(other,'tvRemoteNext',{code,currentKey:'tv:2:manisa'}),{status:409});
 setTime(stamp+(TV_REMOTE_TTL+1)*1000);await assert.rejects(handle(other,'tvRemoteStatus',{code}),{status:404});
 assert.equal(remoteNextDecision({id:c.id,action:'next',expiresAt:stamp+1,currentKey:'tv:1:world'},state(),stamp+2),false);
 assert.match(tvRemoteCode({getRandomValues:v=>v.fill(2)}),/^[a-f0-9]{32}$/);
});
test('parallel requests cannot issue two skips',async()=>{
 const {handle}=harness();await handle(owner,'tvRemotePulse',state());
 const r=await Promise.allSettled([handle(other,'tvRemoteNext',{code,currentKey:'tv:1:world'}),handle(owner,'tvRemoteNext',{code,currentKey:'tv:1:world'})]);
 assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(r.filter(x=>x.status==='rejected').length,1);
});
function fakeDoc(){
 const createElement=tag=>({tag,textContent:'',children:[],attrs:{},events:{},append(...xs){this.children.push(...xs)},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,cb){this.events[k]=cb},click(){if(!this.disabled)return this.events.click?.()},select(){}});
 return {createElement,defaultView:{navigator:{clipboard:{writeText:async()=>{}}}}};
}
const childrenText=(node,label)=>node.children.find(x=>x.textContent===label);
const wait=()=>new Promise(r=>setImmediate(r));
test('two real panel views send next command and host applies once, local stop does not stop program',async()=>{
 const {handle}=harness(),doc=fakeDoc(),timers=[],controllers=[];
 const setTimer=(fn,ms)=>{const token={fn,ms};timers.push(token);return token};
 const clearTimer=x=>{if(x)x.cancel=true};
 let key='tv:1:world',count=0;
 const host=createTvRemotePanel(doc,{api:(a,b)=>handle(owner,a,b),getState:()=>({current:{key,title:'Now'},next:'Ready',ready:true,live:true}),next:()=>{count++;key='tv:2:manisa';return true},cryptoApi:{getRandomValues:v=>v.fill(17)},clock:()=>stamp,setTimer,clearTimer});
 const ctl=createTvRemotePanel(doc,{api:(a,b)=>handle(other,a,b),getState:()=>null,next:()=>false,setTimer:(fn,ms)=>{const token={fn,ms};controllers.push(token);return token},clearTimer});
 childrenText(host.element,'Uzaktan TV kumandasını aç').click();await wait();
 const input=host.element.children.find(x=>x.attrs['aria-label']==='Bu TV yayıncısının özel kumanda kodu');
 assert.equal(input.value,code);
 ctl.element.children.find(x=>x.attrs['aria-label']==='Yayıncıdan alınan TV kumanda kodu').value=input.value;
 childrenText(ctl.element,'TV kumandasına bağlan').click();await wait();
 const btn=childrenText(ctl.element,'Sıradaki TV programına geç');assert.equal(btn.disabled,false);await btn.click();
 // Host performs heartbeat -> applies command, then sends acknowledgement.
 timers.find(x=>!x.cancel).fn();await wait();assert.equal(count,1);
 timers.at(-1).fn();await wait();assert.equal(count,1);
 controllers.at(-1).fn();await wait();
 assert.equal((await handle(other,'tvRemoteStatus',{code})).lastAck.status,'applied');
 childrenText(host.element,'Uzaktan kumandayı kapat').click();await wait();
 assert.equal(count,1);
 host.dispose();ctl.dispose();
});
