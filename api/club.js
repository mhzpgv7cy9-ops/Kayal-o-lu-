import {randomBytes,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
import {blank,sanitize} from '../lib/model.js';
const KEY='kayaliogluspor:content:v1';
const hash=v=>createHash('sha256').update(v).digest('hex');
const tokenKey=t=>'kayaliogluspor:session:'+hash(t);
const configured=()=>Boolean(process.env.UPSTASH_REDIS_REST_URL&&process.env.UPSTASH_REDIS_REST_TOKEN);
const authConfigured=()=>configured()&&/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(process.env.ADMIN_PASSWORD_HASH||'');
async function redis(...cmd){
 const res=await fetch(process.env.UPSTASH_REDIS_REST_URL,{method:'POST',headers:{Authorization:'Bearer '+process.env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});
 if(!res.ok)throw Error('Storage unavailable');
 const j=await res.json();if(j.error)throw Error('Storage unavailable');return j.result
}
const cookie=req=>(req.headers.cookie||'').match(/(?:^|;\s*)ks_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const setCookie=(res,t,max)=>res.setHeader('Set-Cookie','ks_session='+t+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+max);
function sameOrigin(req){try{return new URL(req.headers.origin).host===req.headers.host&&new URL(req.headers.origin).protocol==='https:'}catch{return false}}
function passwordOk(v){if(typeof v!=='string'||v.length>200)return false;const [salt,key]=(process.env.ADMIN_PASSWORD_HASH||'').split(':');return timingSafeEqual(scryptSync(v,salt,64),Buffer.from(key,'hex'))}
async function current(){const raw=await redis('GET',KEY);return raw?JSON.parse(raw):blank()}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(s,v)=>res.status(s).json(v);
 const action=typeof req.query?.action==='string'?req.query.action:'';
 try{
  if(req.method==='GET'&&action===''){return configured()?send(200,{data:await current(),configured:authConfigured()}):send(200,{data:blank(),configured:false})}
  if(!authConfigured())return send(503,{error:'Yönetim altyapısı henüz kurulmadı.'});
  if(req.method==='GET'&&action==='session'){const t=cookie(req);return send(200,{authenticated:!!(t&&await redis('GET',tokenKey(t)))})}
  if(req.method!=='POST')return send(405,{error:'İşlem desteklenmiyor.'});
  if(!sameOrigin(req))return send(403,{error:'Geçersiz kaynak.'});
  if(action==='login'){
   const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim();
   const rate='kayaliogluspor:rate:'+hash(ip);
   const count=await redis('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],900) end; return n",1,rate);
   if(count>8)return send(429,{error:'Çok fazla deneme. 15 dakika sonra tekrar dene.'});
   if(!passwordOk(req.body?.password))return send(401,{error:'Parola hatalı.'});
   const old=cookie(req);if(old)await redis('DEL',tokenKey(old));
   const t=randomBytes(32).toString('hex');await redis('SET',tokenKey(t),'1','EX',28800);await redis('DEL',rate);setCookie(res,t,28800);return send(200,{authenticated:true})
  }
  const t=cookie(req);if(!t||!await redis('GET',tokenKey(t)))return send(401,{error:'Oturum açmalısın.'});
  if(action==='logout'){await redis('DEL',tokenKey(t));setCookie(res,'',0);return send(200,{ok:true})}
  if(action==='save'){
   if(JSON.stringify(req.body||{}).length>750000)return send(413,{error:'Veri çok büyük.'});
   let next;try{next=sanitize(req.body?.data)}catch(e){return send(400,{error:e.message})}
   const previous=next.version;next.version++;
   const script="local raw=redis.call('GET',KEYS[1]); local version=0; if raw then version=cjson.decode(raw).version end; if version~=tonumber(ARGV[1]) then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return 1";
   if(!await redis('EVAL',script,1,KEY,String(previous),JSON.stringify(next)))return send(409,{error:'Başka bir yönetici veriyi değiştirdi. Yenile ve tekrar dene.'});
   return send(200,{data:next})
  }
  return send(404,{error:'İşlem bulunamadı.'})
 }catch{return send(503,{error:'Sunucuya ulaşılamadı. Daha sonra tekrar dene.'})}
}
