// Cloudflare Workers compatibility layer for the existing club API. The
// same handlers, Redis keys, CSRF checks and password verification are used.
// Static assets bypass the Worker except explicitly selected MP4 ranges.
import club from '../api/club.js';
import castLeagues from '../api/cast-leagues.js';
import castYouTube from '../api/cast-youtube.js';
import cron from '../api/cron.js';
import fan from '../api/fan.js';
import kayai from '../api/kayai.js';
import live from '../api/live.js';
import messages from '../api/messages.js';
import push from '../api/push.js';
import sponsor from '../api/sponsor.js';
import travel from '../api/travel.js';
import {configuredClubOrigin,projectClubAssets} from '../lib/club-origin.js';

export const handlers=Object.freeze({'/api/club':club,'/api/cast-leagues':castLeagues,'/api/cast-youtube':castYouTube,'/api/cron':cron,'/api/fan':fan,'/api/kayai':kayai,'/api/live':live,'/api/messages':messages,'/api/push':push,'/api/sponsor':sponsor,'/api/travel':travel});
export const MAX_BODY=4_500_000;
export const SECURITY_HEADERS=Object.freeze({'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(self), microphone=(self), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self' https://docs.opencv.org 'wasm-unsafe-eval' https://cdn.jsdelivr.net; style-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https://upload.wikimedia.org; frame-src https://www.youtube-nocookie.com; connect-src 'self' https://upload.wikimedia.org https://raw.githubusercontent.com https://docs.opencv.org https://cdn.jsdelivr.net https://tessdata.projectnaptha.com; worker-src 'self' blob: https://cdn.jsdelivr.net; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
const blockedVideoActions=new Set(['dashProbe','dashPrepare','dashUpload','dashStart']);
function jsonError(status,error){return new Response(JSON.stringify({error}),{status,headers:{...SECURITY_HEADERS,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}})}
function queryObject(params){
 const query=Object.create(null);
 for(const [k,v] of params){if(Object.hasOwn(query,k))throw Object.assign(Error('Yinelenen sorgu parametresi.'),{status:400});query[k]=v}
 return query
}
async function readBody(request){
 if(!request.body)return undefined;
 const size=request.headers.get('content-length');if(size&&(!/^\d+$/.test(size)||Number(size)>MAX_BODY))throw Object.assign(Error('Veri çok büyük.'),{status:413});
 const type=(request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(type!=='application/json')throw Object.assign(Error('JSON veri gerekli.'),{status:415});
 const reader=request.body.getReader(),chunks=[];let received=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>MAX_BODY){await reader.cancel();throw Object.assign(Error('Veri çok büyük.'),{status:413})}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(received);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.byteLength}
 if(!received)return undefined;
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw Object.assign(Error('Geçersiz JSON.'),{status:400})}
}
function requestHeaders(request,url){
 const headers=Object.fromEntries(request.headers);
 // Never trust a caller-supplied proxy chain for auth and rate limits.
 headers.host=url.host;delete headers['x-forwarded-for'];delete headers['x-real-ip'];
 const ip=request.headers.get('cf-connecting-ip');
 if(ip&&/^[0-9a-f:.]{2,64}$/i.test(ip))headers['x-real-ip']=ip;
 return headers
}
function responseAdapter(origin,project){
 let response=null,status=200;const headers=new Headers({...SECURITY_HEADERS,'Cache-Control':'no-store'});
 const res={
  status(code){status=code;return res},
  setHeader(k,v){if(Array.isArray(v)){headers.delete(k);for(const item of v)headers.append(k,String(item))}else headers.set(k,String(v));return res},
  json(body){if(!headers.has('content-type'))headers.set('content-type','application/json; charset=utf-8');response=new Response(JSON.stringify(project?projectClubAssets(body,origin):body),{status,headers});return res},
  send(body){response=new Response(body,{status,headers});return res},
  end(body){response=new Response([204,205,304].includes(status)?null:body??null,{status,headers});return res},
  getResponse(){return response}
 };
 return res
}
function cacheableRoute(request,url,query){
 if(request.method!=='GET'||request.headers.has('range')||request.headers.has('authorization'))return false;
 if(url.pathname==='/api/live'||url.pathname==='/api/cast-leagues')return !Object.keys(query).length;
 if(url.pathname!=='/api/club')return false;
 return query.public==='1'&&Object.keys(query).length===1||['image','audio'].includes(query.action)&&/^[a-f0-9]{64}$/.test(query.id||'')&&Object.keys(query).length===2
}
function mayCache(response){const value=response.headers.get('cache-control')||'';return response.status===200&&!response.headers.has('set-cookie')&&/\bpublic\b/.test(value)&&!/\b(?:private|no-store)\b/.test(value)}
async function proxyApi(request,env,ctx,url,query,options){
 let backend;try{backend=new URL(env.CLUB_NODE_UPSTREAM);if(backend.protocol!=='https:'||backend.username||backend.password||backend.pathname!=='/'||backend.search||backend.hash||backend.origin===url.origin||backend.port||!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(backend.hostname)||!/^([a-f0-9]{64})$/.test(env.CLUB_NODE_PROXY_TOKEN||''))throw Error()}catch{return jsonError(503,'Kulüp API altyapısı yapılandırılmadı.')}
 const cache=options.cache??globalThis.caches?.default,canCache=cache&&cacheableRoute(request,url,query),key=canCache?new Request(url.href,{method:'GET'}):null;
 if(canCache)try{const hit=await cache.match(key);if(hit)return hit}catch{}
 const headers=new Headers();for(const key of ['accept','accept-language','content-type','content-length','cookie','origin','range','if-none-match']){const value=request.headers.get(key);if(value!==null)headers.set(key,value)}
 headers.set('X-KS-Proxy-Token',env.CLUB_NODE_PROXY_TOKEN);const ip=request.headers.get('cf-connecting-ip');if(ip&&/^[0-9a-f:.]{2,64}$/i.test(ip))headers.set('X-KS-Client-IP',ip);
 try{const response=await (options.fetchImpl??fetch)(backend.origin+url.pathname+url.search,{method:request.method,headers,redirect:'manual',...(request.method==='POST'?{body:request.body,duplex:'half'}:{})});if(canCache&&mayCache(response)&&ctx.waitUntil)ctx.waitUntil(cache.put(key,response.clone()).catch(()=>{}));return response}catch{return jsonError(503,'Kulüp sunucusu hazırlanıyor. Lütfen biraz sonra yeniden deneyin.')}
}
export async function routeApi(request,env,ctx={},options={}){
 const url=new URL(request.url),origin=configuredClubOrigin(env);
 // The Worker requires an explicit new canonical origin. Leave API disabled
 // if setup is incomplete instead of accepting a random deployment host.
 if(!env.CLUB_PUBLIC_ORIGIN||!origin||url.origin!==origin)return jsonError(503,'Kulüp sunucu adresi henüz doğrulanmadı.');
 const api=handlers[url.pathname];if(!api)return jsonError(404,'İşlem bulunamadı.');
 if(!['GET','POST'].includes(request.method))return jsonError(405,'İşlem desteklenmiyor.');
 let query;
 try{query=queryObject(url.searchParams)}catch(e){return jsonError(e.status||400,e.message)}
 // The browser DASH relay is deliberately unavailable on this new club host;
 // streaming bytes go directly from the separately managed native publisher
 // to YouTube, not through this or any other web hosting free tier.
 if(url.pathname==='/api/cast-youtube'&&blockedVideoActions.has(query.action))return jsonError(409,'Canlı görüntüyü KayalıCast yerel yayın motoruyla doğrudan YouTube’a gönderin.');
 // Staging defaults to read-only. GET actions known to write (push key
 // initialization, OAuth callback, scheduled cron) are withheld too.
 if(env.MIGRATION_WRITES_ENABLED!=='1'&&(request.method!=='GET'||['/api/push','/api/cast-youtube','/api/cron'].includes(url.pathname)))return jsonError(503,'Geçiş önizlemesi: yönetim ve yazma işlemleri henüz açılmadı.');
 if(env.CLUB_NODE_UPSTREAM){const size=request.headers.get('content-length');if(size&&(!/^\d+$/.test(size)||Number(size)>MAX_BODY))return jsonError(413,'Veri çok büyük.');return proxyApi(request,env,ctx,url,query,options)}
 let body;
 try{if(request.method==='POST')body=await readBody(request)}catch(e){return jsonError(e.status||400,e.message)}
 const cache=options.cache??globalThis.caches?.default,canCache=cache&&cacheableRoute(request,url,query);
 const cacheKey=canCache?new Request(url.href,{method:'GET'}):null;
 if(canCache){try{const hit=await cache.match(cacheKey);if(hit)return hit}catch{}}
 const req={method:request.method,headers:requestHeaders(request,url),url:url.pathname+url.search,query,body};
 const res=responseAdapter(origin,url.pathname==='/api/club'&&!['image','audio','orderReceipt'].includes(query.action));
 try{
  await api(req,res);const result=res.getResponse()||jsonError(500,'Yanıt oluşturulamadı.');
  if(canCache&&mayCache(result)&&ctx.waitUntil)try{ctx.waitUntil(cache.put(cacheKey,result.clone()).catch(()=>{}))}catch{}
  return result
 }catch{return jsonError(503,'Kulüp hizmeti şu anda kullanılamıyor.')}
}
function exactRange(value,size){
 const m=/^bytes=(\d*)-(\d*)$/.exec(value||'');
 if(!m||!m[1]&&!m[2]||size<1)return null;
 let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<=end&&start<size?{start,end}:null
}
async function mediaAsset(request,assets){
 const range=request.headers.get('range');if(!range||request.method!=='GET')return assets.fetch(request);
 const res=await assets.fetch(request);if(res.status!==200)return res;
 // Workers Static Assets does not handle Range on all deployments. This
 // fallback is confined to bundled MP4 paths and their small files only.
 const length=Number(res.headers.get('content-length'));
 if(!Number.isSafeInteger(length)||length<1||length>25*1024*1024)return res;
 const selected=exactRange(range,length),headers=new Headers(res.headers);
 headers.set('Accept-Ranges','bytes');headers.delete('Content-Encoding');
 if(!selected){headers.set('Content-Range','bytes */'+length);headers.set('Content-Length','0');await res.body?.cancel();return new Response(null,{status:416,headers})}
 const {start,end}=selected;headers.set('Content-Range','bytes '+start+'-'+end+'/'+length);headers.set('Content-Length',String(end-start+1));
 let pos=0;const stream=res.body?.pipeThrough(new TransformStream({transform(chunk,controller){const next=pos+chunk.byteLength,from=Math.max(start-pos,0),to=Math.min(end+1-pos,chunk.byteLength);if(to>from)controller.enqueue(chunk.subarray(from,to));pos=next}}));
 if(!stream)return new Response(null,{status:416,headers});
 return new Response(stream,{status:206,headers})
}
export default {async fetch(request,env,ctx){
 const {pathname}=new URL(request.url);
 if(pathname.startsWith('/api/'))return routeApi(request,env,ctx);
 if(/^\/(?:media|splash)\/[A-Za-z0-9_.-]+\.mp4$/.test(pathname))return mediaAsset(request,env.ASSETS);
 return env.ASSETS.fetch(request)
}};
