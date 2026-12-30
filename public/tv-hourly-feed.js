export const TV_HOURLY_FEED='https://raw.githubusercontent.com/mhzpgv7cy9-ops/Kayal-o-lu-/tv-hourly/tv-feed.json';
export function validatedHourlyFeed(value){
 if(!value||value.version!==1||!/^20\d\d-\d\d-\d\dT\d\d:\d\d:00\+03:00$/.test(value.edition)||!['verified','no-new'].includes(value.status)||!Array.isArray(value.headlines)||!value.headlines.length||value.headlines.length>5)return null;
 const valid=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s);
 const headlines=value.headlines.map(h=>{
  if(!h||!valid(h.category,24)||!valid(h.title,85)||!valid(h.body,220)||!valid(h.source,55)||!valid(h.url,600))return null;
  try {const u=new URL(h.url);if(u.protocol!=='https:'||u.username||u.password)return null;return {category:h.category,title:h.title,body:h.body,source:h.source,url:u.href}}catch{return null}
 });
 if(headlines.some(h=>!h))return null;
 const out={version:1,edition:value.edition,status:value.status,headlines};
 for(const kind of ['programme','documentary','highlight']){const d=value[kind];
 if(d&&valid(d.title,85)&&/^[a-f0-9]{64}$/.test(d.sha256)&&(kind==='highlight'?d.license==='Club-owned':['CC0-1.0','CC-BY-4.0','CC-BY-SA-4.0','Public Domain'].includes(d.license))&&Number.isInteger(d.seconds)&&d.seconds>=5&&d.seconds<=300)out[kind]={kind,title:d.title,license:d.license,sha256:d.sha256,seconds:d.seconds,url:TV_HOURLY_FEED.replace('tv-feed.json','tv-'+kind+'.mp4')};}
 const f=value.feature;
 if(f&&valid(f.title,85)&&valid(f.creator,100)&&f.license==='Public Domain'&&f.silent===true&&/^[a-f0-9]{64}$/.test(f.sha256)&&Number.isInteger(f.seconds)&&f.seconds>=301&&f.seconds<=7200&&Number.isInteger(f.bytes)&&f.bytes>0&&f.bytes<=150000000&&valid(f.url,600)){
  try{const u=new URL(f.url);if(u.protocol==='https:'&&u.hostname==='upload.wikimedia.org'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/wikipedia\/commons\/(?:transcoded\/)?[a-f0-9]\/[a-f0-9]{2}\/[^/]+(?:\/[^/]+)?\.webm$/i.test(u.pathname))out.feature={kind:'feature',title:f.title,creator:f.creator,license:f.license,sha256:f.sha256,seconds:f.seconds,bytes:f.bytes,silent:true,url:u.href}}catch{}
 }
 return out;
}
export async function fetchHourlyFeed(fetcher=fetch){
 const r=await fetcher(TV_HOURLY_FEED+'?minute='+Math.floor(Date.now()/60000),{cache:'no-store',credentials:'omit',signal:typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(8000):undefined});
 if(!r.ok)return null;const raw=await r.text();if(raw.length>65536)return null;try{return validatedHourlyFeed(JSON.parse(raw))}catch{return null}
}
