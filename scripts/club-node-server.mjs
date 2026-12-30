// Portable HTTP origin; default is private loopback. TLS is provided by the
// authorized host or named tunnel. No process sends camera/video to YouTube.
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {Readable} from 'node:stream';
import {timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {configuredClubOrigin} from '../lib/club-origin.js';
import {routeApi,SECURITY_HEADERS,MAX_BODY} from '../workers/club-worker.js';
const PUBLIC=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.mp4':'video/mp4','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.pdf':'application/pdf','.zip':'application/zip','.gz':'application/gzip','.wasm':'application/wasm','.txt':'text/plain; charset=utf-8','.woff':'font/woff','.woff2':'font/woff2'};
const ipValid=v=>typeof v==='string'&&/^[0-9a-f:.]{2,64}$/i.test(v);
function failure(res,code,message){res.writeHead(code,{...SECURITY_HEADERS,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify({error:message}))}
function singleRange(value,size){const m=/^bytes=(\d*)-(\d*)$/.exec(value||'');if(!m||!m[1]&&!m[2])return null;const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<=end&&start<size?{start,end}:null}
export function clubServer(env=process.env){
 const origin=configuredClubOrigin(env);if(!env.CLUB_PUBLIC_ORIGIN||!origin)throw Error('CLUB_PUBLIC_ORIGIN must be the configured HTTPS origin');
 const trustedTunnel=env.CLUB_TRUST_LOCAL_TUNNEL==='1',proxyToken=env.CLUB_NODE_PROXY_TOKEN||'';
 if(proxyToken&&!/^[a-f0-9]{64}$/.test(proxyToken))throw Error('Proxy token must contain 64 random hexadecimal characters');
 return createServer({requestTimeout:90000,headersTimeout:15000,maxHeaderSize:16384},async(req,res)=>{
  try{
   const method=req.method||'GET';if(!req.url?.startsWith('/')||req.url.startsWith('//'))return failure(res,400,'Geçersiz adres.');
   const url=new URL(req.url,origin);if(url.origin!==origin)return failure(res,400,'Geçersiz adres.');
   if(url.pathname==='/healthz'&&method==='GET'){res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end('ok')}
   if(proxyToken){const supplied=req.headers['x-ks-proxy-token'];if(typeof supplied!=='string'||!/^[a-f0-9]{64}$/.test(supplied)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(proxyToken)))return failure(res,403,'Geçersiz ağ geçidi.')}
   if(url.pathname.startsWith('/api/')){
    const headers=new Headers();for(const [key,value] of Object.entries(req.headers))if(value!==undefined&&!['host','cf-connecting-ip','x-real-ip','x-forwarded-for','x-forwarded-host','x-forwarded-proto','x-ks-proxy-token','x-ks-client-ip'].includes(key))headers.set(key,Array.isArray(value)?value.join(', '):value);
    if(method==='POST'&&Number(headers.get('content-length'))>MAX_BODY){req.resume();return failure(res,413,'Veri çok büyük.')}
    const socketIp=req.socket.remoteAddress||'';let ip=socketIp;
    if(proxyToken&&ipValid(req.headers['x-ks-client-ip']))ip=req.headers['x-ks-client-ip'];
    else if(trustedTunnel&&/^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(socketIp)&&ipValid(req.headers['cf-connecting-ip']))ip=req.headers['cf-connecting-ip'];
    if(ipValid(ip))headers.set('cf-connecting-ip',ip);
    const request=new Request(url,{method,headers,...(!['GET','HEAD'].includes(method)?{body:Readable.toWeb(req),duplex:'half'}:{})});
    const response=await routeApi(request,env);res.statusCode=response.status;for(const [k,v] of response.headers)if(k!=='set-cookie')res.setHeader(k,v);const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
    if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();return
   }
   if(!['GET','HEAD'].includes(method))return failure(res,405,'İşlem desteklenmiyor.');
   const pathname=decodeURIComponent(url.pathname);if(pathname.includes('\\')||pathname.split('/').some(x=>x.startsWith('.')||x.startsWith('_'))||pathname.includes('\0'))return failure(res,404,'Dosya bulunamadı.');
   const requested=resolve(PUBLIC,'.'+(pathname==='/'?'/index.html':pathname));if(!requested.startsWith(resolve(PUBLIC)+sep))return failure(res,404,'Dosya bulunamadı.');
   let file,info;try{file=await realpath(requested);if(!file.startsWith(resolve(PUBLIC)+sep))throw Error();info=await stat(file);if(!info.isFile())throw Error()}catch{return failure(res,404,'Dosya bulunamadı.')}
   const headers={...SECURITY_HEADERS,'Content-Type':mime[extname(file).toLowerCase()]||'application/octet-stream','Accept-Ranges':'bytes','Cache-Control':pathname==='/'||extname(file)==='.html'||pathname==='/sw.js'||pathname==='/manifest.webmanifest'?'no-cache':'public, max-age=3600','Content-Length':String(info.size)};
   if(pathname==='/sw.js')headers['Service-Worker-Allowed']='/';let selected;
   if(req.headers.range){selected=singleRange(req.headers.range,info.size);if(!selected){res.writeHead(416,{...headers,'Content-Length':'0','Content-Range':`bytes */${info.size}`});return res.end()}headers['Content-Range']=`bytes ${selected.start}-${selected.end}/${info.size}`;headers['Content-Length']=String(selected.end-selected.start+1)}
   res.writeHead(selected?206:200,headers);if(method==='HEAD')return res.end();const stream=createReadStream(file,selected||{});stream.on('error',()=>res.destroy());stream.pipe(res);
  }catch{if(!res.headersSent)failure(res,503,'Kulüp hizmeti şu anda kullanılamıyor.');else res.destroy()}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const host=process.env.CLUB_BIND_HOST||'127.0.0.1',port=Number(process.env.PORT||8080);if(!['127.0.0.1','::1','0.0.0.0'].includes(host)||!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid bind address');
 clubServer().listen(port,host,()=>console.log('Club origin is listening; configure its authorized TLS ingress.'));
}
