// Admin-session-only Google OAuth for YouTube read access. No broadcast writes,
// media upload, payment, password collection, or public token/key storage.
import {randomBytes,createHash,createCipheriv,createDecipheriv,hkdfSync,timingSafeEqual} from 'node:crypto';
const SCOPE='https://www.googleapis.com/auth/youtube.readonly';
const AUTH='https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN='https://oauth2.googleapis.com/token';
const YT='https://youtube.googleapis.com/youtube/v3/';
const FLOW_TTL=600, MAX_TOKEN_TTL=3600;
const ID=/^[A-Za-z0-9_-]{1,128}$/, HEX=/^[a-f0-9]{64}$/;
const sha=x=>createHash('sha256').update(x).digest('hex');
const challenge=x=>createHash('sha256').update(x).digest('base64url');
const sessionKey=owner=>'kayaliogluspor:session:'+owner;
const flowKey=state=>'ks:yt:flow:'+sha(state);
const activeKey=owner=>'ks:yt:active:'+owner;
const tokenKey=owner=>'ks:yt:token:'+owner;
const resultKey=owner=>'ks:yt:result:'+owner;
const constantEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const cookie=(req,name)=>String(req.headers?.cookie||'').match(new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{64})(?:;|$)'))?.[1]||'';
const flowCookie=(res,value,max)=>res.setHeader('Set-Cookie','ks_youtube_flow='+value+'; Path=/api/cast-youtube; HttpOnly; Secure; SameSite=Lax; Max-Age='+max);
const text=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,160):'';
class YtError extends Error{constructor(status,message){super(message);this.status=status}}
function config(env){
 const client=env.GOOGLE_YOUTUBE_CLIENT_ID||'',secret=env.GOOGLE_YOUTUBE_CLIENT_SECRET||'',redirect=env.GOOGLE_YOUTUBE_REDIRECT_URI||'';
 if(!/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(client)||!secret||secret.length<12)return null;
 try{const u=new URL(redirect);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/api/cast-youtube'||u.port)return null;return {client,secret,redirect:u.href,origin:u.origin,host:u.host}}
 catch{return null}
}
function encryptionKey(secret){return Buffer.from(hkdfSync('sha256',Buffer.from(secret),Buffer.from('ks-cast-youtube-v1'),Buffer.from('oauth-session-aes256'),32))}
function seal(secret,aad,value){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(secret),iv);cipher.setAAD(Buffer.from(aad));
 const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return [iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),data.toString('base64url')].join('.');
}
function unseal(secret,aad,raw){
 try{const [iv,tag,data,...extra]=String(raw||'').split('.');if(!iv||!tag||!data||extra.length||raw.length>20000)return null;
 const cipher=createDecipheriv('aes-256-gcm',encryptionKey(secret),Buffer.from(iv,'base64url'));cipher.setAAD(Buffer.from(aad));cipher.setAuthTag(Buffer.from(tag,'base64url'));
 return JSON.parse(Buffer.concat([cipher.update(Buffer.from(data,'base64url')),cipher.final()]).toString('utf8'))
 }catch{return null}
}
function sameOrigin(req,cfg){
 try{const u=new URL(req.headers.origin);return u.protocol==='https:'&&u.host===req.headers.host&&(!cfg||u.origin===cfg.origin)&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin')}catch{return false}
}
function adminOwner(req){const token=cookie(req,'ks_session');return token?sha(token):''}
function validRtmps(value){
 try{const u=new URL(value);return u.protocol==='rtmps:'&&/^(?:[a-z0-9-]+\.)+youtube\.com$/i.test(u.hostname)&&!u.username&&!u.password&&!u.hash&&!u.search&&(!u.port||u.port==='443')&&/^\/live2\/?$/.test(u.pathname)?u.href:''}catch{return ''}
}
function headers(res){
 res.setHeader('Cache-Control','private, no-store, no-cache, max-age=0, must-revalidate');
 res.setHeader('Pragma','no-cache');res.setHeader('Expires','0');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
}
const send=(res,status,data)=>res.status(status).json(data);
function callbackDone(res){res.setHeader('Location','/cast-youtube-result.html');return res.status(303).end()}
const RATE="-- ks-yt-rate\nlocal n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],tonumber(ARGV[1])) end;return n";
const START="-- ks-yt-start\nif not redis.call('GET',KEYS[1]) then return 0 end;redis.call('SET',KEYS[2],ARGV[1],'EX',ARGV[3]);redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3]);redis.call('DEL',KEYS[4]);return 1";
const CONSUME="-- ks-yt-consume\nif redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('GET',KEYS[2])~=ARGV[2] or not redis.call('GET',KEYS[3]) then return 0 end;redis.call('DEL',KEYS[1]);return 1";
const FINISH="-- ks-yt-finish\nif redis.call('GET',KEYS[1])~=ARGV[1] or not redis.call('GET',KEYS[2]) then return 0 end;redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3]);redis.call('DEL',KEYS[1],KEYS[4]);return 1";
const FAILURE="-- ks-yt-failure\nif redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end;redis.call('DEL',KEYS[1]);redis.call('SET',KEYS[2],ARGV[2],'EX',600);return 1";
const ERRORS={denied:'Google erişimine izin verilmedi.',authorization:'Google bağlantısı tamamlanamadı. Yeniden deneyin.',channel:'Bu Google hesabında erişilebilen YouTube kanalı bulunamadı.',cancelled:'Bağlantı iptal edildi.'};
async function jsonRequest(fetchImpl,url,options={}){
 let response,body;try{response=await fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});body=await response.json()}catch{throw new YtError(502,'Google veya YouTube şu anda yanıt vermiyor.')}
 if(!response.ok){const reason=body?.error?.errors?.[0]?.reason;
  if(response.status===401)throw new YtError(401,'YouTube oturumu sona erdi. Google hesabını yeniden bağlayın.');
  if(reason==='liveStreamingNotEnabled'||reason==='insufficientLivePermissions')throw new YtError(403,'Bu kanalda canlı yayın izinleri etkin değil. YouTube Studio’dan kontrol edin.');
  throw new YtError(502,'YouTube isteği tamamlanamadı. Kanal izinlerini ve kota durumunu kontrol edin.')
 }
 return body
}
function ytGet(fetchImpl,access,resource,params){
 const url=new URL(resource,YT);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 return jsonRequest(fetchImpl,url.href,{method:'GET',headers:{Authorization:'Bearer '+access,Accept:'application/json'}})
}
async function channelList(fetchImpl,access){
 const body=await ytGet(fetchImpl,access,'channels',{part:'id,snippet',mine:'true',maxResults:'50',fields:'items(id,snippet/title)'});
 return Array.isArray(body?.items)?body.items.filter(x=>typeof x?.id==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(x.id)).slice(0,50).map(x=>({id:x.id,title:text(x.snippet?.title)||'YouTube kanalı'})):[]
}
async function listOwnedStreams(fetchImpl,record){
 const body=await ytGet(fetchImpl,record.access,'liveStreams',{part:'id,snippet,cdn,status',mine:'true',maxResults:'50',fields:'items(id,snippet(title,channelId),cdn(ingestionType,ingestionInfo/rtmpsIngestionAddress),status/streamStatus),nextPageToken'});
 const channels=new Set(record.channels.map(x=>x.id));
 return {streams:(Array.isArray(body?.items)?body.items:[]).filter(x=>typeof x?.id==='string'&&ID.test(x.id)&&channels.has(x.snippet?.channelId)&&x.cdn?.ingestionType==='rtmp'&&validRtmps(x.cdn?.ingestionInfo?.rtmpsIngestionAddress)).slice(0,50).map(x=>({id:x.id,title:text(x.snippet?.title)||'Yayın anahtarı',channelId:x.snippet.channelId,status:text(x.status?.streamStatus)})),more:!!body?.nextPageToken}
}
async function getOwnedKey(fetchImpl,record,id){
 if(typeof id!=='string'||!ID.test(id))throw new YtError(400,'Geçerli bir yayın anahtarı seçin.');
 const body=await ytGet(fetchImpl,record.access,'liveStreams',{part:'id,snippet,cdn',id,fields:'items(id,snippet/channelId,cdn(ingestionType,ingestionInfo(streamName,rtmpsIngestionAddress)))'});
 const item=body?.items?.find(x=>x.id===id),address=validRtmps(item?.cdn?.ingestionInfo?.rtmpsIngestionAddress),key=item?.cdn?.ingestionInfo?.streamName;
 if(!item||!record.channels.some(x=>x.id===item.snippet?.channelId)||item.cdn?.ingestionType!=='rtmp'||!address||typeof key!=='string'||!key.trim()||key.length>256||/[\s\u0000-\u001f\u007f]/.test(key))throw new YtError(404,'Bu hesaba ait güvenli RTMPS yayın anahtarı bulunamadı.');
 return {streamKey:key,ingestionAddress:address}
}
export function createCastYouTubeHandler({env=process.env,fetchImpl=globalThis.fetch,redis:provided,now=Date.now}={}){
 async function redis(...cmd){
  if(provided)return provided(...cmd);
  const url=env.UPSTASH_REDIS_REST_URL||env.KV_REST_API_URL,token=env.UPSTASH_REDIS_REST_TOKEN||env.KV_REST_API_TOKEN;
  if(!url||!token)throw new YtError(503,'Yönetim altyapısı kullanılamıyor.');
  const r=await fetchImpl(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(cmd),signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!r.ok)throw Error('Storage unavailable');const j=await r.json();if(j.error)throw Error('Storage unavailable');return j.result
 }
 async function rate(owner,action,max,ttl){const n=Number(await redis('EVAL',RATE,1,'ks:yt:rate:'+owner+':'+action,String(ttl)));if(n>max)throw new YtError(429,'Çok fazla istek. Biraz bekleyip yeniden deneyin.')}
 async function requireAdmin(req){const owner=adminOwner(req);if(!owner||!await redis('GET',sessionKey(owner)))throw new YtError(401,'Yönetici oturumu gerekli.');return owner}
 async function recordFor(owner,cfg){
  const raw=await redis('GET',tokenKey(owner)),record=unseal(cfg.secret,owner,raw);
  if(!record||typeof record.access!=='string'||record.expiresAt<=now()+5000||!Array.isArray(record.channels))return null;
  return {raw,record}
 }
 async function fail(owner,stateHash,error){await redis('EVAL',FAILURE,2,activeKey(owner),resultKey(owner),stateHash,error)}
 async function callback(req,res,cfg){
  flowCookie(res,'',0);
  const state=req.query?.state,nonce=cookie(req,'ks_youtube_flow');
  if(!cfg||req.headers.host!==cfg.host||typeof state!=='string'||!HEX.test(state)||!nonce)return callbackDone(res);
  const key=flowKey(state),raw=await redis('GET',key),saved=unseal(cfg.secret,sha(state),raw);
  if(!saved||!HEX.test(saved.owner)||!constantEqual(saved.nonceHash,sha(nonce))||saved.expiresAt<now())return callbackDone(res);
  const owner=saved.owner,stateHash=sha(state);
  const consumed=Number(await redis('EVAL',CONSUME,3,key,activeKey(owner),sessionKey(owner),raw,stateHash));
  if(!consumed)return callbackDone(res);
  if(req.query?.error||typeof req.query?.code!=='string'||!req.query.code||req.query.code.length>2048){await fail(owner,stateHash,'denied');return callbackDone(res)}
  try{
   const params=new URLSearchParams({client_id:cfg.client,client_secret:cfg.secret,code:req.query.code,code_verifier:saved.verifier,grant_type:'authorization_code',redirect_uri:cfg.redirect});
   const token=await jsonRequest(fetchImpl,TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:params.toString()});
   const access=token?.access_token,ttl=Math.min(MAX_TOKEN_TTL,Math.floor(Number(token?.expires_in)));
   if(typeof access!=='string'||!access||access.length>4096||!Number.isFinite(ttl)||ttl<30||String(token.scope||'').split(/\s+/).indexOf(SCOPE)===-1)throw Error('invalid token');
   const channels=await channelList(fetchImpl,access);
   if(!channels.length){await fail(owner,stateHash,'channel');return callbackDone(res)}
   const encrypted=seal(cfg.secret,owner,{access,expiresAt:now()+ttl*1000,channels});
   await redis('EVAL',FINISH,4,activeKey(owner),sessionKey(owner),tokenKey(owner),resultKey(owner),stateHash,encrypted,String(ttl));
  }catch{await fail(owner,stateHash,'authorization')}
  return callbackDone(res)
 }
 return async function handler(req,res){
  headers(res);const cfg=config(env),action=typeof req.query?.action==='string'?req.query.action:'';
  try{
   if(req.method==='GET'&&(!action||action==='callback'))return await callback(req,res,cfg);
   if(req.method!=='POST'||!sameOrigin(req,cfg))return send(res,403,{error:'Geçersiz kaynak.'});
   if(!['status','start','streams','key','disconnect'].includes(action))return send(res,404,{error:'İşlem bulunamadı.'});
   const owner=await requireAdmin(req);
   if(action==='disconnect'){
    await redis('DEL',tokenKey(owner),activeKey(owner),resultKey(owner));flowCookie(res,'',0);
    return send(res,200,{connected:false,configured:!!cfg})
   }
   if(action==='status'){
    if(!cfg)return send(res,200,{configured:false,connected:false});
    const entry=await recordFor(owner,cfg),result=await redis('GET',resultKey(owner));
    return send(res,200,{configured:true,connected:!!entry,channels:entry?.record.channels||[],expiresAt:entry?.record.expiresAt||null,message:ERRORS[result]||''})
   }
   if(!cfg)return send(res,503,{error:'Google OAuth henüz yapılandırılmadı.',configured:false});
   if(action==='start'){
    await rate(owner,'start',5,600);
    const state=randomBytes(32).toString('hex'),nonce=randomBytes(32).toString('hex'),verifier=randomBytes(32).toString('base64url');
    const encrypted=seal(cfg.secret,sha(state),{owner,nonceHash:sha(nonce),verifier,expiresAt:now()+FLOW_TTL*1000});
    if(!Number(await redis('EVAL',START,4,sessionKey(owner),flowKey(state),activeKey(owner),resultKey(owner),encrypted,sha(state),String(FLOW_TTL))))throw new YtError(401,'Yönetici oturumu gerekli.');
    flowCookie(res,nonce,FLOW_TTL);
    const url=new URL(AUTH);for(const [k,v] of Object.entries({client_id:cfg.client,redirect_uri:cfg.redirect,response_type:'code',scope:SCOPE,state,access_type:'online',prompt:'select_account',include_granted_scopes:'false',code_challenge:challenge(verifier),code_challenge_method:'S256'}))url.searchParams.set(k,v);
    return send(res,200,{authorizationUrl:url.href})
   }
   await rate(owner,action,action==='key'?10:30,60);
   const entry=await recordFor(owner,cfg);if(!entry)throw new YtError(401,'YouTube hesabını Google ile bağlayın.');
   const result=action==='streams'?await listOwnedStreams(fetchImpl,entry.record):await getOwnedKey(fetchImpl,entry.record,req.body?.streamId);
   // Disconnect/reconnect/logout during a Google request revokes this response.
   if(await redis('GET',tokenKey(owner))!==entry.raw||!await redis('GET',sessionKey(owner)))throw new YtError(401,'YouTube oturumu sona erdi.');
   return send(res,200,result)
  }catch(e){
   if(req.method==='GET'){try{flowCookie(res,'',0);return callbackDone(res)}catch{}}
   return e instanceof YtError?send(res,e.status,{error:e.message}):send(res,503,{error:'YouTube bağlantısı şu anda kullanılamıyor.'})
  }
 }
}
export default createCastYouTubeHandler();
