// Private fan/admin inbox, no public notifications, no email or automated replies.
import {hash,ownerDigest,InboxError,inboxGet,inboxPost} from '../lib/club-inbox-core.js';
const prefix='ks:fan:';
async function redis(...cmd){const r=await fetch(process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL,{method:'POST',headers:{Authorization:'Bearer '+(process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN),'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Storage unavailable');const j=await r.json();if(j.error)throw Error('Storage unavailable');return j.result}
const validAccount=k=>typeof k==='string'&&/^ks:fan:(?:account|member):[a-f0-9]{64}$/.test(k);
function sameOrigin(req){try{const u=new URL(req.headers.origin);return u.protocol==='https:'&&u.host===req.headers.host&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin')}catch{return false}}
async function authorize(req,scope){
 if(scope==='admin'){
  const t=(req.headers.cookie||'').match(/(?:^|;\s*)ks_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const key=t?'kayaliogluspor:session:'+hash(t):null;if(!key||!await redis('GET',key))throw new InboxError(401,'Yönetici oturumu gerekli.');
  return {scope,key,mode:'admin'};
 }
 if(scope!=='fan')throw new InboxError(400,'Geçersiz mesaj kutusu.');
 const t=(req.headers.cookie||'').match(/(?:^|;\s*)ks_fan=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!t)throw new InboxError(401,'Taraftar hesabınıza giriş yapın.');
 const sessionKey=prefix+'session:'+hash(t),session=await redis('GET',sessionKey),key=session||prefix+'member:'+hash(t);
 if(!validAccount(key))throw new InboxError(401,'Taraftar hesabınıza giriş yapın.');
 const raw=await redis('GET',key),member=raw?JSON.parse(raw):null;
 if(!member||!session&&member.passwordHash)throw new InboxError(401,'Taraftar hesabınıza giriş yapın.');
 return {scope,key,mode:session?'session':'legacy',sessionKey:session?sessionKey:null,owner:ownerDigest(key)}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(status,data)=>res.status(status).json(data);
 try{
  if(req.method==='GET'){
   if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))return send(403,{error:'Geçersiz kaynak.'});
   const auth=await authorize(req,req.query?.scope),result=await inboxGet({redis,auth,id:req.query?.id});
   return send(200,result)
  }
  if(req.method!=='POST'||!sameOrigin(req))return send(403,{error:'Geçersiz kaynak.'});
  const body=req.body;if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>8500)return send(400,{error:'Geçersiz istek.'});
  const allowed=body.action==='new'?['scope','action','subject','text']:body.action==='reply'?['scope','action','id','text']:['scope','action','id'];
  if(Object.keys(body).some(k=>!allowed.includes(k)))return send(400,{error:'Geçersiz istek.'});
  const auth=await authorize(req,body.scope);
  return send(200,await inboxPost({redis,auth,body}));
 }catch(e){if(e instanceof InboxError)return send(e.status,{error:e.message});return send(503,{error:'Mesaj kutusu şu anda kullanılamıyor.'})}
}
