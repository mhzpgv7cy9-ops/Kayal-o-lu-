import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {rosterProfiles} from '../public/player-profiles.js';
import {fallbackFixtures} from '../lib/fan-fixtures.js';
import {
 prefix,keyHash,fanCookie,adminCookie,FanError,scripts,rateLimit,fixtureIndex,
 communityView,normalizeAction,adminActions,memberActions,adminEngagement,memberEngagement,deleteEngagement
} from '../lib/fan-engagement.js';
const hash=keyHash;
async function redis(...cmd){
 const r=await fetch(process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL,{method:'POST',headers:{Authorization:'Bearer '+(process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN),'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Storage unavailable');const j=await r.json();if(j.error)throw Error('Storage unavailable');return j.result;
}
const username=s=>String(s||'').trim().toLocaleLowerCase('tr-TR');
function safe(m){return m?Object.fromEntries(['id','joined','name','fullName','email','phone'].filter(k=>Object.hasOwn(m,k)).map(k=>[k,m[k]])):null}
function sameOrigin(req){try{const u=new URL(req.headers.origin);return u.protocol==='https:'&&u.host===req.headers.host}catch{return false}}
function ipOf(req){return String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim().slice(0,100)}
function validAccountKey(key){return typeof key==='string'&&/^ks:fan:(?:account|member):[a-f0-9]{64}$/.test(key)}
function validPassword(m,p){
 if(!m||typeof p!=='string'||p.length>128||typeof m.passwordSalt!=='string'||!m.passwordSalt.length||m.passwordSalt.length>128||!(/^[a-f0-9]{128}$/.test(m.passwordHash||'')))return false;
 return timingSafeEqual(Buffer.from(m.passwordHash,'hex'),scryptSync(p,m.passwordSalt,64));
}
const cookie=(res,t)=>res.setHeader('Set-Cookie','ks_fan='+t+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+ (t?'2592000':'0'));
async function fanAuth(req){
 const t=fanCookie(req),digest=t?hash(t):null,sessionKey=digest?prefix+'session:'+digest:null;
 const session=sessionKey?await redis('GET',sessionKey):null;
 if(session&&!validAccountKey(session))return {member:null,auth:null,sessionKey:null};
 const key=session||(digest?prefix+'member:'+digest:null);
 const raw=key?await redis('GET',key):null;
 const member=raw?JSON.parse(raw):null;
 // The original legacy bearer-only account remains usable until password conversion.
 // A migrated record must use a real session, not its previous legacy bearer.
 if(!member||!session&&member.passwordHash)return {member:null,auth:null,sessionKey:null};
 return {member,auth:{mode:session?'fan-session':'fan-legacy',key,sessionKey:session?sessionKey:null},sessionKey:session?sessionKey:null};
}
async function adminAuth(req){
 const t=adminCookie(req),key=t?'kayaliogluspor:session:'+hash(t):null;
 if(!key||!await redis('GET',key))throw new FanError(401,'Yönetici oturumu gerekli.');
 return {mode:'admin',key};
}
async function contentIndex(){
 const raw=await redis('GET','kayaliogluspor:content:v1');
 const content=raw?JSON.parse(raw):{};
 return {content,index:fixtureIndex(content.matches,fallbackFixtures),contentRaw:raw||''};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(s,v)=>res.status(s).json(v);
 try{
  if(req.method==='GET'){
   const {member}=await fanAuth(req);
   if(req.query?.action==='community'||req.query?.view==='community'){
    const {index}=await contentIndex();
    return send(200,await communityView({redis,index,member,match:req.query?.match}));
   }
   return send(200,{member:safe(member)});
  }
  if(req.method!=='POST'||!sameOrigin(req))return send(403,{error:'Geçersiz istek.'});
  const body=req.body;
  if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>12000)return send(400,{error:'Geçersiz istek.'});
  const action=normalizeAction(body.action),ip=ipOf(req);
  if(adminActions.has(action)){
   const auth=await adminAuth(req),{index,contentRaw}=await contentIndex();
   return send(200,await adminEngagement({redis,index,auth:{...auth,contentRaw},body}));
  }
  const {member,auth,sessionKey}=await fanAuth(req);
  const password=typeof body.password==='string'?body.password:'';
  if(['join','profile','login','delete'].includes(action))
   await rateLimit(redis,prefix+'auth-rate:'+hash(ip),15,900);
  if(action==='login'){
   const u=username(body.name);
   const k=await redis('GET',prefix+'user:'+hash(u));
   const m=validAccountKey(k)?JSON.parse(await redis('GET',k)||'null'):null;
   if(!validPassword(m,password))return send(401,{error:'Kullanıcı adı veya parola yanlış.'});
   const t=randomBytes(32).toString('hex'),skey=prefix+'session:'+hash(t);
   const ok=await redis('EVAL',"if not redis.call('GET',KEYS[1]) then return 0 end; redis.call('SET',KEYS[2],KEYS[1],'EX',2592000); return 1",2,k,skey);
   if(!ok)return send(401,{error:'Hesap bulunamadı.'});
   cookie(res,t);return send(200,{member:safe(m)});
  }
  if(action==='logout'){
   if(sessionKey)await redis('DEL',sessionKey);
   cookie(res,'');return send(200,{ok:true});
  }
  if(action==='delete'){
   if(!member||!validPassword(member,password))return send(401,{error:'Parolanızı doğrulayın.'});
   const {index}=await contentIndex();
   const result=await deleteEngagement({redis,auth,member,index});
   cookie(res,'');return send(200,result);
  }
  if(action==='join'||action==='profile'){
   if(action==='profile'&&!member)return send(401,{error:'Önce üye olun.'});
   if(action==='join'&&member)return send(409,{error:'Zaten üyesiniz.'});
   const fullName=typeof body.fullName==='string'?body.fullName.trim():'';
   const email=String(body.email||'').trim().toLowerCase(),phone=String(body.phone||'').replace(/[\s()-]/g,'');
   const u=username(body.name);
   if(fullName.length<3||fullName.length>100||! /\s/.test(fullName)||! /^[\p{L}\p{N}_.-]{3,40}$/u.test(u)||email.length>254||email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone&&!/^\+?[0-9]{10,15}$/.test(phone))return send(400,{error:'Bilgileri kontrol edin.'});
   if(member?.passwordHash&&!validPassword(member,password))return send(401,{error:'Mevcut parolanızı girin.'});
   if(!member?.passwordHash&&(password.length<12||password.length>128))return send(400,{error:'Parola 12–128 karakter olmalı.'});
   if(member?.passwordHash&&u!==username(member.name))return send(400,{error:'Kullanıcı adı değiştirilemez.'});
   const t=randomBytes(32).toString('hex'),k=member?auth.key:prefix+'account:'+hash(t),salt=member?.passwordSalt||randomBytes(16).toString('hex');
   const m={id:member?.id||randomBytes(6).toString('hex').toUpperCase(),joined:member?.joined||new Date().toISOString().slice(0,10),name:u,fullName,email,phone,passwordSalt:salt,passwordHash:member?.passwordHash||scryptSync(password,salt,64).toString('hex')};
   const oldUserKey=member?prefix+'user:'+hash(username(member.name)):prefix+'user:'+hash(u);
   const ok=Number(await redis('EVAL',scripts.authProfile,4,prefix+'user:'+hash(u),k,sessionKey||k,oldUserKey,JSON.stringify(m),member?'existing':'new',auth?.mode||'new'));
   if(ok===0)return send(409,{error:'Kullanıcı adı kullanımda.'});if(ok===-1)return send(401,{error:'Hesap bulunamadı.'});
   const nextSession=prefix+'session:'+hash(t);
   const logged=await redis('EVAL',"if not redis.call('GET',KEYS[1]) then return 0 end; redis.call('SET',KEYS[2],KEYS[1],'EX',2592000); return 1",2,k,nextSession);
   if(!logged)return send(401,{error:'Hesap bulunamadı.'});
   if(sessionKey)await redis('DEL',sessionKey);cookie(res,t);
   return send(200,{member:safe(m)});
  }
  if(!member)return send(401,{error:'Önce taraftar üyeliği oluşturun.'});
  if(memberActions.has(action)){
   const {content,index,contentRaw}=await contentIndex(),roster=action==='vote'?rosterProfiles(content.players):[];
   return send(200,await memberEngagement({redis,index,auth:{...auth,contentRaw},member,body,roster,ip}));
  }
  return send(400,{error:'Geçersiz işlem.'});
 }catch(e){
  if(e instanceof FanError)return send(e.status,{error:e.message});
  return send(503,{error:'Taraftar servisi şu anda kullanılamıyor.'});
 }
}
