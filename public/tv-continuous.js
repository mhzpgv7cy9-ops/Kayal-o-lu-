// TV-only queue: advance on actual media completion, never on a wall-clock cut.
import {TV_LIBRARY,programmeOrder} from './tv-program-library.js?v=224';
import {clockSlot} from './tv-schedule.js?v=224';
export function createTvQueue({now=()=>Date.now()}={}){
 let index=0,serial=0,order=[],current=null,pending=[],seen=new Set();
 function reset(){index=0;serial=0;order=programmeOrder(clockSlot(now()).hour);current=null;pending=[];seen.clear()}
 function insert(item){if(!item?.url||!item?.id||seen.has(item.id))return false;seen.add(item.id);pending.push(item);return true}
 function advance(archiveOnly=false){if(!order.length)reset();const p=(!archiveOnly&&pending.shift())||TV_LIBRARY[order[index++%order.length]];current={...p,key:'tv:'+ ++serial+':'+p.id,startAt:0};return current}
 return {reset,insert,advance,current:()=>current||advance(),next:()=>pending[0]||TV_LIBRARY[order[index%order.length]],nextArchive:()=>TV_LIBRARY[order[index%order.length]],fallback:()=>advance(true),pendingCount:()=>pending.length};
}
// Files are downloaded off the playback path. Only the matching SHA is accepted.
export async function loadTvAsset(item,{fetcher=fetch,cryptoApi=globalThis.crypto,URLApi=URL}={}){
 if(item?.kind==='feature'){try{const u=new URL(item.url);if(u.protocol==='https:'&&u.hostname==='upload.wikimedia.org'&&!u.username&&!u.password&&!u.search&&!u.hash&&item.silent===true&&item.license==='Public Domain'&&/^[0-9a-f]{64}$/.test(item.sha256)&&/^\/wikipedia\/commons\/(?:transcoded\/)?[a-f0-9]\/[a-f0-9]{2}\/[^/]+(?:\/[^/]+)?\.webm$/i.test(u.pathname))return {url:u.href,id:item.sha256,title:item.title+' · '+item.creator+' · KAMU MALI • SESSİZ',duration:item.seconds,kind:item.kind,direct:true}}catch{}return null}
 if(!item||!['documentary','programme','highlight'].includes(item.kind)||!/^([0-9a-f]{64})$/.test(item.sha256)||!cryptoApi?.subtle)return null;
 const url='https://raw.githubusercontent.com/mhzpgv7cy9-ops/Kayal-o-lu-/tv-hourly/tv-'+item.kind+'.mp4?sha='+item.sha256;
 const r=await fetcher(url,{credentials:'omit',cache:'no-store',signal:typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(35000):undefined});if(!r.ok)return null;
 const size=Number(r.headers.get('content-length'));if(size>20000000)return null;const data=await r.arrayBuffer();if(!data.byteLength||data.byteLength>20000000)return null;
 const hash=Array.from(new Uint8Array(await cryptoApi.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==item.sha256)return null;
 return {url:URLApi.createObjectURL(new Blob([data],{type:'video/mp4'})),id:item.sha256,title:item.title+(['documentary','highlight'].includes(item.kind)?' · ARŞİV':''),duration:item.seconds,kind:item.kind};
}

// Three content lanes: the current programme, verified ready-to-air media and
// an independent on-device archive. Never start a second YouTube encoder.
export function createTvStandby({fetcher=fetch,URLApi=URL,limit=12000000}={}){
 let ready=null,loading=null,epoch=0;
 async function prime(item){
  if(!item?.url?.startsWith('/media/')||ready?.id===item.id||loading)return;
  const generation=epoch;
  loading=(async()=>{try{const r=await fetcher(item.url,{cache:'force-cache',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(20000):undefined});if(!r.ok||Number(r.headers.get('content-length'))>limit)return;const blob=await r.blob();if(!blob.size||blob.size>limit||generation!==epoch)return;const url=URLApi.createObjectURL(blob);if(ready)URLApi.revokeObjectURL(ready.url);ready={...item,url}}catch{}})();
  try{await loading}finally{loading=null}
 }
 function take(item){if(ready?.id!==item?.id)return item;const r=ready;ready=null;return {...item,url:r.url,standby:true}}
 function reset(){epoch++;if(ready)URLApi.revokeObjectURL(ready.url);ready=null}
 return {prime,take,reset,ready:()=>ready?.id||''}
}
// Long archives are verified completely before joining the ready queue. Rate
// limit the background download so it does not monopolize the current stream.
export async function stageTvFeature(item,{fetcher=fetch,cryptoApi=globalThis.crypto,URLApi=URL,signal,onWait=ms=>new Promise(r=>setTimeout(r,ms)),now=()=>Date.now(),rate=160000}={}){
 const safe=await loadTvAsset(item);if(!safe?.direct||!cryptoApi?.subtle)return null;
 const max=Math.min(150000000,Number(item.bytes)||0);if(!max)return null;
 const r=await fetcher(safe.url,{credentials:'omit',cache:'force-cache',signal});if(!r.ok||Number(r.headers.get('content-length'))>max)return null;
 let data;
 if(r.body?.getReader){const reader=r.body.getReader(),chunks=[];let n=0,start=now();try{while(true){if(signal?.aborted)return null;const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>max)return null;chunks.push(value);const lag=n/rate*1000-(now()-start);if(lag>0)await onWait(lag)}data=new Uint8Array(n);let pos=0;for(const chunk of chunks){data.set(chunk,pos);pos+=chunk.byteLength}}finally{try{await reader.cancel()}catch{}}}
 else{data=new Uint8Array(await r.arrayBuffer())}
 if(signal?.aborted||data.byteLength!==max)return null;
 const hash=Array.from(new Uint8Array(await cryptoApi.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==item.sha256)return null;
 return {...safe,url:URLApi.createObjectURL(new Blob([data],{type:'video/webm'})),direct:false};
}
export function createTvStallGuard({now=()=>Date.now(),timeout=8000}={}){
 let key='',position=-1,changed=now(),fired=false;
 return {check(id,time,playing){if(key!==id){key=id;position=-1;changed=now();fired=false}if(!playing){changed=now();return false}if(Number.isFinite(time)&&time>position+.04){position=time;changed=now();fired=false}if(!fired&&now()-changed>=timeout){fired=true;return true}return false},reset(){key='';position=-1;changed=now();fired=false}}
}
