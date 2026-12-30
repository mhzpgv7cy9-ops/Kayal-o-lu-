// TV-only queue: advance on actual media completion, never on a wall-clock cut.
import {TV_LIBRARY,programmeOrder} from './tv-program-library.js?v=224';
import {clockSlot} from './tv-schedule.js?v=224';
export function createTvQueue({now=()=>Date.now()}={}){
 let index=0,serial=0,order=[],current=null,pending=[],seen=new Set();
 function reset(){index=0;serial=0;order=programmeOrder(clockSlot(now()).hour);current=null;pending=[];seen.clear()}
 function insert(item){if(!item?.url||!item?.id||seen.has(item.id))return false;seen.add(item.id);pending.push(item);return true}
 function advance(){if(!order.length)reset();const p=pending.shift()||TV_LIBRARY[order[index++%order.length]];current={...p,key:'tv:'+ ++serial+':'+p.id,startAt:0};return current}
 return {reset,insert,advance,current:()=>current||advance()};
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
