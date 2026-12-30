// Admin-session-only Google OAuth and bounded HTTPS DASH ingestion. No public credentials or media storage.
import {randomBytes,createHash,createCipheriv,createDecipheriv,hkdfSync,timingSafeEqual} from 'node:crypto';
import {configuredClubOrigin} from '../lib/club-origin.js';
const SCOPE='https://www.googleapis.com/auth/youtube.force-ssl';
const DASH_TTL=6*3600,DASH_MAX_BYTES=2900000;
const DASH_BITRATES=Object.freeze({'720-30':1200000,'720-60':3000000,'1080-30':2800000,'1080-60':5000000});
const AUTH='https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN='https://oauth2.googleapis.com/token';
const YT='https://youtube.googleapis.com/youtube/v3/';
const FLOW_TTL=600, MAX_TOKEN_TTL=3600, REMEMBER_TTL=30*86400;
const ID=/^[A-Za-z0-9_-]{1,128}$/, HEX=/^[a-f0-9]{64}$/;
const validPrivacy=v=>['private','unlisted','public'].includes(v);
const sha=x=>createHash('sha256').update(x).digest('hex');
const challenge=x=>createHash('sha256').update(x).digest('base64url');
const sessionKey=owner=>'kayaliogluspor:session:'+owner;
const flowKey=state=>'ks:yt:flow:'+sha(state);
const launchKey=ticket=>'ks:yt:launch:'+sha(ticket);
const activeKey=owner=>'ks:yt:active:'+owner;
const tokenKey=owner=>'ks:yt:token:'+owner;
const resultKey=owner=>'ks:yt:result:'+owner;
const rememberKey=value=>'ks:yt:remember:'+sha(value);
const constantEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const cookie=(req,name)=>String(req.headers?.cookie||'').match(new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{64})(?:;|$)'))?.[1]||'';
const rememberCookie=(res,value,max)=>res.setHeader('Set-Cookie','ks_yt_remember='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+max);
const flowCookie=(res,value,max)=>res.setHeader('Set-Cookie','ks_youtube_flow='+value+'; Path=/api/cast-youtube; HttpOnly; Secure; SameSite=Lax; Max-Age='+max);
const text=x=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,160):'';
class YtError extends Error{constructor(status,message,diagnostic=''){super(message);this.status=status;this.diagnostic=diagnostic}}
function configFields(env){
 const client=String(env.GOOGLE_YOUTUBE_CLIENT_ID||'').trim(),secret=String(env.GOOGLE_YOUTUBE_CLIENT_SECRET||'').trim(),redirect=String(env.GOOGLE_YOUTUBE_REDIRECT_URI||'').trim();
 const issues=[];
 if(!client)issues.push('GOOGLE_YOUTUBE_CLIENT_ID eksik.');
 else if(!/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(client))issues.push('GOOGLE_YOUTUBE_CLIENT_ID biçimi hatalı. Google Clients ekranından .apps.googleusercontent.com ile biten tam Client ID’yi kopyalayın.');
 if(!secret)issues.push('GOOGLE_YOUTUBE_CLIENT_SECRET eksik.');
 else if(secret.length<12||/\s/.test(secret))issues.push('GOOGLE_YOUTUBE_CLIENT_SECRET biçimi hatalı. Google’ın Client Secret değerini yeniden kopyalayın.');
 if(!redirect)issues.push('GOOGLE_YOUTUBE_REDIRECT_URI eksik.');
 else {try{const u=new URL(redirect);if(!configuredClubOrigin(env)||u.href!==configuredClubOrigin(env)+'/api/cast-youtube'||u.username||u.password)throw Error('redirect')}catch{issues.push('GOOGLE_YOUTUBE_REDIRECT_URI biçimi hatalı. Tam /api/cast-youtube yönlendirme adresini girin.')}}
 return {client,secret,redirect,issues};
}
// This runs only for a signed-in administrator after Google's client-auth failure.
 // Show the same four-character mask as Google's client screen; never expose a whole credential,
 // arbitrary env value, OAuth code, provider description, or Redis record.
function clientFailureDetail(cfg){
 const modern=/^GOCSPX-[A-Za-z0-9_-]{20,100}$/.test(cfg.secret);
 if(!modern)return ' Vercel’de çalışan Client Secret, yeni Google OAuth gizli anahtarı (GOCSPX- ile başlayan) biçiminde değil. Doğru anahtarı Production değişkenine girin.';
 const suffix=cfg.secret.slice(-4);
 return ' Vercel’de çalışan gizli anahtar sonu: ****'+suffix+'. Google Clients ekranında Enabled olan yeni anahtarın son dört hanesiyle karşılaştırın. Eşleşiyorsa Google değişikliğinin etkinleşmesini bekleyin; eşleşmiyorsa Production gizli anahtarını güncelleyin.';
}
function config(env){
 const {client,secret,redirect,issues}=configFields(env);
 if(issues.length)return null;
 try{const u=new URL(redirect);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/api/cast-youtube'||u.origin!==configuredClubOrigin(env))return null;return {client,secret,redirect:u.href,origin:u.origin,host:u.host}}
 catch{return null}
}
function authorizationURL(cfg,state,verifier){
 const url=new URL(AUTH);for(const [k,v] of Object.entries({client_id:cfg.client,redirect_uri:cfg.redirect,response_type:'code',scope:SCOPE,state,access_type:'offline',prompt:'consent select_account',include_granted_scopes:'false',code_challenge:challenge(verifier),code_challenge_method:'S256'}))url.searchParams.set(k,v);
 return url.href;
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
function callbackDone(res,handoff=false){res.setHeader('Location','/cast-youtube-result.html'+(handoff?'#connected':''));return res.status(303).end()}
const RATE="-- ks-yt-rate\nlocal n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],tonumber(ARGV[1])) end;return n";
const START="-- ks-yt-start\nif not redis.call('GET',KEYS[1]) then return 0 end;redis.call('SET',KEYS[2],ARGV[1],'EX',ARGV[3]);redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3]);redis.call('DEL',KEYS[4]);return 1";
const LAUNCH="-- ks-yt-launch\nif redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('GET',KEYS[2])~=ARGV[2] or not redis.call('GET',KEYS[3]) or not redis.call('GET',KEYS[4]) then return 0 end;redis.call('DEL',KEYS[1]);return 1";
const CONSUME="-- ks-yt-consume\nif redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('GET',KEYS[2])~=ARGV[2] or not redis.call('GET',KEYS[3]) then return 0 end;redis.call('DEL',KEYS[1]);return 1";
const FINISH="-- ks-yt-finish\nif redis.call('GET',KEYS[1])~=ARGV[1] or not redis.call('GET',KEYS[2]) then return 0 end;redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3]);redis.call('DEL',KEYS[1],KEYS[4]);return 1";
const FAILURE="-- ks-yt-failure\nif redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end;redis.call('DEL',KEYS[1]);redis.call('SET',KEYS[2],ARGV[2],'EX',600);return 1";
const ERRORS={denied:'Google erişimine izin verilmedi.',authorization:'Google bağlantısı tamamlanamadı. Yeniden deneyin.',channel:'Bu Google hesabında erişilebilen YouTube kanalı bulunamadı.',cancelled:'Bağlantı iptal edildi.',
 client_invalid:'Google istemci kimliğini veya gizli anahtarı kabul etmedi (invalid_client).',
 client_unauthorized:'Google bu OAuth istemcisine yetkilendirme kodu değişimi izni vermedi (unauthorized_client). Web uygulaması türünü ve Google Auth Platform istemci ayarlarını kontrol edin.',
 grant_invalid:'Google yetkilendirme kodunu kabul etmedi (invalid_grant). Yönetim paneline dönüp yeni bağlantı başlatın.',
 redirect_invalid:'Google yönlendirme adresini kabul etmedi (redirect_uri_mismatch). Google ve Vercel adreslerinin tam eşleştiğini kontrol edin.',
 token_request:'Google erişim belirtecini veremedi. Google OAuth istemci ayarlarını kontrol edin.',
 token_scope:'Google beklenen YouTube yayın yönetimi iznini vermedi. Data Access bölümünde youtube.force-ssl kapsamını ve onay ekranını kontrol edin.',
 token_format:'Google erişim belirteci eksik veya geçersiz döndü. Yeniden bağlanın.',
 token_refresh:'Google yenileme belirtecini vermedi. Google hesap izinlerinden KayalıCast bağlantısını kaldırıp tekrar bağlayın.',
 channel_api:'Google izni alındı fakat YouTube kanal listesi okunamadı. YouTube Data API v3 etkinliğini ve hesabı kontrol edin.',
 channel_forbidden:'Google izni alındı fakat YouTube API kanal bilgisine erişimi reddetti. YouTube Data API v3 ve kanal yönetici hesabını kontrol edin.',
 channel_quota:'Google izni alındı fakat YouTube API kotası dolu. Daha sonra tekrar deneyin.',
 storage:'Google bağlantısı alındı ancak yönetim oturumuna kaydedilemedi. Yönetimden tekrar giriş yapıp bağlanın.'};
async function jsonRequest(fetchImpl,url,options={}){
 let response,body;try{response=await fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});body=await response.json()}catch{throw new YtError(502,'Google veya YouTube şu anda yanıt vermiyor.')}
 if(!response.ok){const reason=body?.error?.errors?.[0]?.reason;
  if(url===TOKEN){const code=body?.error;const diagnostic=({invalid_client:'client_invalid',unauthorized_client:'client_unauthorized',invalid_grant:'grant_invalid',redirect_uri_mismatch:'redirect_invalid'})[code]||'token_request';throw new YtError(502,ERRORS[diagnostic],diagnostic)}
  if(reason==='quotaExceeded'||reason==='dailyLimitExceeded')throw new YtError(429,ERRORS.channel_quota,'channel_quota');
  if(['accessNotConfigured','insufficientPermissions','forbidden','youtubeSignupRequired'].includes(reason)||response.status===403)throw new YtError(403,ERRORS.channel_forbidden,'channel_forbidden');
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

// Google operates both the original upload host and lettered ingestion hosts.
 // Accept only YouTube upload hosts and the safe path supplied by the verified owned DASH stream API response.
 // Endpoint path is provider-defined (older documentation used /dash_upload); do not manufacture a path.
 // Do not allow arbitrary destination hosts, redirect targets, paths or credential disclosure.
function dashBaseInfo(value,streamName=''){
 try{
  const u=new URL(value);
  if(!['http:','https:'].includes(u.protocol)||!['upload.youtube.com','a.upload.youtube.com','b.upload.youtube.com'].includes(u.hostname)||u.port||u.username||u.password||u.hash)return {reason:'sunucu'};
  if(!/^\/(?:[A-Za-z0-9_-]{1,64}\/){0,3}[A-Za-z0-9_-]{1,64}\/?$/.test(u.pathname)||/hls/i.test(u.pathname))return {reason:'adres yolu'};
  const q=u.searchParams,validKey=x=>typeof x==='string'&&/^[A-Za-z0-9_.~-]{4,256}$/.test(x);
  if([...q.keys()].some(k=>!['cid','copy','file','staging'].includes(k))||['cid','copy','file','staging'].some(k=>q.getAll(k).length>1))return {reason:'adres parametreleri'};
  if(!q.get('cid')&&validKey(streamName))q.set('cid',streamName);
  if(!validKey(q.get('cid')))return {reason:'yayın anahtarı'};
  if(!q.has('copy'))q.set('copy','0');
  if(!['0','1'].includes(q.get('copy'))||q.has('staging')&&!['0','1'].includes(q.get('staging')))return {reason:'adres parametreleri'};
  if(q.has('file')&&q.get('file')!=='')return {reason:'dosya şablonu'};
  q.set('file','');u.protocol='https:';return {base:u.href}
 }catch{return {reason:'adres eksik'}}
}
function dashBase(value){return dashBaseInfo(value).base||''}
const dashKey=(owner,id)=>'ks:yt:dash:'+owner+':'+id;
const dashActive=owner=>'ks:yt:dash-active:'+owner;
const dashStopped=(owner,id)=>'ks:yt:dash-stopped:'+owner+':'+id;
function dashURL(base,file){const u=new URL(base);u.searchParams.set('file',file);return u.href}
function dashPayload(value,max){
 if(typeof value!=='string'||value.length>Math.ceil(max/3)*4||value.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))throw new YtError(400,'Medya parçası geçersiz.');
 const bytes=Buffer.from(value,'base64');if(bytes.toString('base64')!==value||!bytes.length||bytes.length>max)throw new YtError(413,'Medya parçası çok büyük.');return bytes
}
function dashManifest(r,b,stamp){
 const start=Number(b.startNumber??1);
 const time=new Date(b.availabilityStartTime??r.createdAt);
 if(!Number.isSafeInteger(start)||start<1||start>20000||!Number.isFinite(time.getTime())||time.getTime()<r.createdAt-60000||time.getTime()>stamp+10000)throw new YtError(400,'DASH zaman bilgisi geçersiz.');
 const relative=x=>{const u=new URL(x);return (u.pathname+u.search).replace(/&/g,'&amp;').replace(/"/g,'&quot;')};
 const initURL=dashURL(r.base,'init.'+r.ext),mediaURL=dashURL(r.base,'mediaPLACEHOLDER.'+r.ext).replace('PLACEHOLDER','$Number$');
 const initValue=b.initialization==null?relative(initURL):'data:video/'+r.ext+';base64,'+dashPayload(b.initialization,75000).toString('base64');
 return Buffer.from('<?xml version="1.0" encoding="UTF-8"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" type="dynamic" profiles="urn:mpeg:dash:profile:isoff-live:2011" minimumUpdatePeriod="PT30S" minBufferTime="PT12S" availabilityStartTime="'+time.toISOString()+'"><Period start="PT0S" id="1"><AdaptationSet mimeType="video/'+r.ext+'" codecs="'+r.codecs+'"><ContentComponent contentType="video" id="1"/><ContentComponent contentType="audio" id="2"/><SegmentTemplate timescale="1000" duration="2000" startNumber="'+start+'" initialization="'+initValue+'" media="'+relative(mediaURL)+'"/><Representation id="1" width="'+r.width+'" height="'+r.height+'" bandwidth="'+((r.videoBitrate??(DASH_BITRATES[r.height+'-'+r.frameRate]||1200000))+(r.audioBitrate??100000))+'" frameRate="'+r.frameRate+'"><SubRepresentation contentComponent="1"/><SubRepresentation contentComponent="2"/></Representation></AdaptationSet></Period></MPD>');
}
function ytPost(fetchImpl,access,resource,params,body){
 const u=new URL(resource,YT);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 return jsonRequest(fetchImpl,u.href,{method:'POST',headers:{Authorization:'Bearer '+access,Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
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
 // This cookie is not an admin credential. It only recovers an encrypted
 // YouTube grant in the same browser after a fresh authenticated admin login.
 // A live session belonging to another owner is never moved.
 async function restoreRemembered(req,owner,cfg){
  const value=cookie(req,'ks_yt_remember');if(!value||await redis('GET',tokenKey(owner)))return;
  const key=rememberKey(value),old=await redis('GET',key);
  if(typeof old!=='string'||!HEX.test(old)||old===owner||await redis('GET',sessionKey(old)))return;
  const raw=await redis('GET',tokenKey(old)),record=unseal(cfg.secret,old,raw);
  if(!record?.refresh||!Array.isArray(record.channels))return;
  await redis('EVAL',"-- ks-yt-restore\nif redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('GET',KEYS[2]) or not redis.call('GET',KEYS[3]) or redis.call('GET',KEYS[4])~=ARGV[2] or redis.call('GET',KEYS[5]) then return 0 end;redis.call('SET',KEYS[5],ARGV[3],'EX',ARGV[5]);redis.call('SET',KEYS[1],ARGV[4],'EX',ARGV[5]);redis.call('DEL',KEYS[4],KEYS[6]);return 1",6,key,sessionKey(old),sessionKey(owner),tokenKey(old),tokenKey(owner),activeKey(old),old,raw,seal(cfg.secret,owner,record),owner,String(REMEMBER_TTL));
 }
 async function remember(req,res,owner,entry){
  if(!entry?.record.refresh)return;
  const prior=cookie(req,'ks_yt_remember'),value=prior&&await redis('GET',rememberKey(prior))===owner?prior:randomBytes(32).toString('hex');
  const key=rememberKey(value);
  // Existing v198 grants are extended transparently on the first status call.
  const ok=await redis('EVAL',"-- ks-yt-remember\nif not redis.call('GET',KEYS[1]) or redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end;local bound=redis.call('GET',KEYS[3]);if bound and bound~=ARGV[2] then return 0 end;redis.call('EXPIRE',KEYS[2],ARGV[3]);redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3]);return 1",3,sessionKey(owner),tokenKey(owner),key,entry.raw,owner,String(REMEMBER_TTL));
  if(ok)rememberCookie(res,value,REMEMBER_TTL);
 }
 async function recordFor(owner,cfg){
  const raw=await redis('GET',tokenKey(owner)),record=unseal(cfg.secret,owner,raw);
  if(!record||typeof record.access!=='string'||!Array.isArray(record.channels))return null;
  if(record.expiresAt>now()+60000)return {raw,record};
  if(!record.refresh)return record.expiresAt>now()+5000?{raw,record}:null;
  const lock='ks:yt:refresh-lock:'+owner,lease=randomBytes(16).toString('hex');
  if(!await redis('SET',lock,lease,'NX','EX',20))throw new YtError(429,'Google oturumu yenileniyor; yeniden deneyin.');
  try{
   const params=new URLSearchParams({client_id:cfg.client,client_secret:cfg.secret,refresh_token:record.refresh,grant_type:'refresh_token'});
   let token;try{token=await jsonRequest(fetchImpl,TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:params.toString()})}catch(e){if(e?.diagnostic==='grant_invalid'){await redis('EVAL',"-- ks-yt-expired\nif redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end;return 0",1,tokenKey(owner),raw);return null}throw e}
   const ttl=Math.min(MAX_TOKEN_TTL,Math.floor(Number(token?.expires_in)));
   if(typeof token?.access_token!=='string'||!token.access_token||token.access_token.length>4096||!Number.isFinite(ttl)||ttl<30)throw new YtError(401,'Google hesabını yeniden bağlayın.');
   const next={...record,access:token.access_token,refresh:typeof token.refresh_token==='string'&&token.refresh_token.length<=4096?token.refresh_token:record.refresh,expiresAt:now()+ttl*1000};
   const encrypted=seal(cfg.secret,owner,next);
   if(!await redis('EVAL',"-- ks-yt-refresh\nif redis.call('GET',KEYS[1])~=ARGV[1] or not redis.call('GET',KEYS[2]) then return 0 end;redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]);return 1",2,tokenKey(owner),sessionKey(owner),raw,encrypted,String(REMEMBER_TTL)))throw new YtError(401,'YouTube oturumu sona erdi.');
   return {raw:encrypted,record:next};
  }finally{await unlock(lock,lease)}

 }

 async function unlock(key,lease){try{await redis('EVAL',"-- ks-yt-unlock\nif redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end;return 0",1,key,lease)}catch{}}
 async function dashRecord(owner,cfg,id){
  if(typeof id!=='string'||!HEX.test(id)||await redis('GET',dashActive(owner))!==id)throw new YtError(404,'Yayın oturumu bulunamadı.');
  const raw=await redis('GET',dashKey(owner,id)),r=unseal(cfg.secret,owner+id,raw);
  if(!r||!dashBase(r.base)||r.expiresAt<=now())throw new YtError(404,'Yayın oturumu sona erdi.');return r
 }
 async function saveDash(owner,cfg,id,r){const ttl=Math.max(1,Math.floor((r.expiresAt-now())/1000));await redis('SET',dashKey(owner,id),seal(cfg.secret,owner+id,r),'EX',ttl)}
 async function health(access,r,stopOnly=false,{acceptLiveVisibility=false}={}){
  const broadcasts=await ytGet(fetchImpl,access,'liveBroadcasts',{part:'id,snippet,status,contentDetails',id:r.broadcastId});
  const broadcast=broadcasts?.items?.find(x=>x.id===r.broadcastId);
  if(broadcast?.snippet?.channelId!==r.channelId)throw new YtError(409,'YouTube yayın kimliği veya sahibi doğrulanamadı.');
  // YouTube can detach or remove a non-reusable stream during automatic or
  // manual shutdown. For explicit stop, the authenticated, server-recorded
  // exact broadcast ID and channel are sufficient; do not depend on the
  // media stream still existing. Start/status retain strict signal checks.
  if(stopOnly)return {streamStatus:'',lifecycleStatus:text(broadcast.status?.lifeCycleStatus),healthStatus:'',signalReady:false,issues:[],canStart:false,privacy:text(broadcast.status?.privacyStatus)||r.privacy,broadcastId:r.broadcastId};
  const streams=await ytGet(fetchImpl,access,'liveStreams',{part:'id,snippet,status',id:r.streamId});
  const stream=streams?.items?.find(x=>x.id===r.streamId);
  const actualPrivacy=broadcast.status?.privacyStatus,lifecycleStatus=text(broadcast.status?.lifeCycleStatus);
  // A privacy change made in Studio while already live is metadata, not a new
  // media session. Keep owner/bound-stream validation strict and do not allow
  // unconfirmed visibility drift before transitioning a prepared broadcast live.
  if(stream?.snippet?.channelId!==r.channelId||!validPrivacy(actualPrivacy)||actualPrivacy!==r.privacy&&!(acceptLiveVisibility&&lifecycleStatus==='live')||broadcast.contentDetails?.boundStreamId!==r.streamId)throw new YtError(409,'YouTube kanal, yayın bağlantısı veya görünürlüğü doğrulanamadı.');
  const streamStatus=text(stream.status?.streamStatus),healthStatus=text(stream.status?.healthStatus?.status);
  const signalReady=streamStatus==='active'&&['good','ok'].includes(healthStatus);
  const issues=(Array.isArray(stream.status?.healthStatus?.configurationIssues)?stream.status.healthStatus.configurationIssues:[]).filter(x=>typeof x?.type==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(x.type)).map(x=>x.type).slice(0,5);
  return {streamStatus,lifecycleStatus,healthStatus,signalReady,issues,canStart:signalReady&&['ready','testing'].includes(lifecycleStatus),privacy:actualPrivacy,broadcastId:r.broadcastId};
 }
 async function safelyDeleteNew(access,channelId,broadcastId,streamId){
  // Only resources created by this prepare call, still owned by its channel
  // and verified not live, may be deleted. Ambiguous Google responses leave
  // resources alone for operator review in Studio.
  async function remove(resource,id){
   const u=new URL(resource,YT);u.searchParams.set('id',id);
   const res=await fetchImpl(u.href,{method:'DELETE',headers:{Authorization:'Bearer '+access},redirect:'error',signal:AbortSignal.timeout(5000),cache:'no-store'});
   return res.ok&&res.status===204
  }
  try{
   if(broadcastId){
    const rows=await ytGet(fetchImpl,access,'liveBroadcasts',{part:'id,snippet,status',id:broadcastId});
    const row=rows?.items?.find(x=>x.id===broadcastId);
    if(!row||row.snippet?.channelId!==channelId||!['created','ready'].includes(row.status?.lifeCycleStatus))return;
    if(!await remove('liveBroadcasts',broadcastId))return;
   }
   if(streamId){
    const rows=await ytGet(fetchImpl,access,'liveStreams',{part:'id,snippet,status,contentDetails',id:streamId});
    const row=rows?.items?.find(x=>x.id===streamId);
    if(row?.snippet?.channelId===channelId&&row?.contentDetails?.isReusable===false&&['created','ready','inactive'].includes(row.status?.streamStatus))await remove('liveStreams',streamId)
   }
   return true;
  }catch{/* Fail closed; never delete an unverified resource or leak upstream details. */}
 }
 async function handleDash(owner,cfg,action,b){
  if(action==='dashPrepare'){
   await rate(owner,action,10,3600);
   const e=await recordFor(owner,cfg);if(!e?.record.refresh)throw new YtError(401,'Uzun yayın için Google hesabını yeniden bağlayın ve çevrimdışı erişime izin verin.');
   const {record}=e,channelId=b.channelId,privacy=b.privacy??'private',ext=b.container??'webm',title=text(b.title),width=b.width??1280,height=b.height??720,frameRate=b.frameRate??30,codecs=b.codecs??'vp8,opus',audioBitrate=b.audioBitrate,videoBitrate=b.videoBitrate;
   if(videoBitrate!==undefined&&![DASH_BITRATES[height+'-'+frameRate],...(height===1080?[6800000]:height===720&&frameRate===30?[2500000]:[])].includes(videoBitrate))throw new YtError(400,'Geçersiz görüntü bit hızı.');
   if(audioBitrate!==undefined&&![96_000,128_000,160_000].includes(audioBitrate))throw new YtError(400,'Geçersiz ses bit hızı.');
   if(b.confirm!==true||channelId!=='UC5hDAWoPiNP-qc9fmiwo7CA'||!record.channels.some(c=>c.id===channelId)||!['private','unlisted','public'].includes(privacy)||!title||!['webm','mp4'].includes(ext)||!(((width===1280&&height===720)||(width===1920&&height===1080))&&[30,60].includes(frameRate))||!(ext==='webm'?/^(?:vp8|vp9|vp09[.0-9]+),opus$/:/^avc1\.[0-9a-fA-F]{6},mp4a\.40\.2$/).test(codecs))throw new YtError(400,'Kanal, yayın başlığı, görünürlük, codec ve açık onay gerekli.');
   const id=randomBytes(32).toString('hex'),createdAt=now();
   if(!await redis('SET',dashActive(owner),id,'NX','EX',120))throw new YtError(409,'Bu oturumda başka bir yayın açık. Önce durdurun.');
   let madeBroadcast='',madeStream='';
   try{
    const broadcast=await ytPost(fetchImpl,record.access,'liveBroadcasts',{part:'id,snippet,status,contentDetails'},{snippet:{title,scheduledStartTime:new Date(createdAt+60000).toISOString()},status:{privacyStatus:privacy},contentDetails:{enableAutoStart:false,enableAutoStop:true,monitorStream:{enableMonitorStream:false}}});
    if(ID.test(broadcast?.id||'')&&broadcast?.snippet?.channelId===channelId)madeBroadcast=broadcast.id;
    if(!ID.test(broadcast?.id||'')||broadcast?.snippet?.channelId!==channelId||broadcast?.status?.privacyStatus!==privacy)throw new YtError(409,'Yayın kanalı veya görünürlüğü doğrulanamadı.');
    const stream=await ytPost(fetchImpl,record.access,'liveStreams',{part:'id,snippet,cdn,contentDetails'},{snippet:{title},cdn:{ingestionType:'dash',resolution:height===1080?'1080p':'720p',frameRate:frameRate===60?'60fps':'30fps'},contentDetails:{isReusable:false}});
    if(ID.test(stream?.id||'')&&stream?.snippet?.channelId===channelId)madeStream=stream.id;
    if(!ID.test(stream?.id||''))throw new YtError(409,'YouTube yayın akışı kimliği doğrulanamadı.');
    if(stream?.snippet?.channelId!==channelId)throw new YtError(409,'YouTube yayın akışı kanalı doğrulanamadı.');
    if(stream?.cdn?.ingestionType!=='dash')throw new YtError(409,'YouTube DASH yayın türünü doğrulamadı.');
    const ingest=dashBaseInfo(stream?.cdn?.ingestionInfo?.ingestionAddress,stream?.cdn?.ingestionInfo?.streamName),base=ingest.base;
    if(!base)throw new YtError(409,'Güvenli YouTube DASH adresi doğrulanamadı ('+ingest.reason+').');
    const bound=await ytPost(fetchImpl,record.access,'liveBroadcasts/bind',{part:'id,snippet,status,contentDetails',id:broadcast.id,streamId:stream.id});
    if(bound?.id!==broadcast.id||bound?.contentDetails?.boundStreamId!==stream.id)throw new YtError(409,'Yayın akışı bağlanamadı.');
    const r={channelId,privacy,ext,title,width,height,frameRate,codecs,...(audioBitrate===undefined?{}:{audioBitrate}),...(videoBitrate===undefined?{}:{videoBitrate}),streamId:stream.id,broadcastId:broadcast.id,base,createdAt,expiresAt:createdAt+DASH_TTL*1000,phase:'prepared'};
    const verified=await health(record.access,r);await saveDash(owner,cfg,id,r);
    if(!await redis('EVAL',"-- ks-yt-dash-promote\nif redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end;redis.call('SET',KEYS[1],ARGV[1],'EX',ARGV[2]);return 1",1,dashActive(owner),id,String(DASH_TTL)))throw new YtError(409,'Yayın açılışı sona erdi.');
    return {sessionId:id,broadcastId:broadcast.id,privacy,status:'prepared',...verified}
   }catch(e){await safelyDeleteNew(record.access,channelId,madeBroadcast,madeStream);await unlock(dashActive(owner),id);throw e}
  }
  const id=b.sessionId;
  if(['dashStatus','dashStop'].includes(action)&&typeof id==='string'&&HEX.test(id)){
   const stopped=unseal(cfg.secret,owner+id,await redis('GET',dashStopped(owner,id)));
   if(stopped?.status==='stopped')return stopped
  }
  const r=await dashRecord(owner,cfg,id);
  if(action==='dashUpload'){
   await rate(owner,'dash-upload',80,60);
   if(!['prepared','starting','live'].includes(r.phase)||!await redis('GET',tokenKey(owner)))throw new YtError(409,'Yayın artık medya kabul etmiyor.');
   let file,data;
   if(b.kind==='manifest'){file='dash.mpd';data=dashManifest(r,b,now())}
   else if(b.kind==='init'){file='init.'+r.ext;data=dashPayload(b.base64,100000)}
   else if(b.kind==='media'&&Number.isSafeInteger(b.number)&&b.number>=1&&b.number<=20000){file='media'+b.number+'.'+r.ext;data=dashPayload(b.base64,DASH_MAX_BYTES)}
   else throw new YtError(400,'Geçersiz DASH parçası.');
   let response;try{response=await fetchImpl(dashURL(r.base,file),{method:'PUT',body:data,headers:{'Content-Type':file.endsWith('.mpd')?'application/dash+xml':'video/'+r.ext},redirect:'error',signal:AbortSignal.timeout(12000),cache:'no-store'})}catch{throw new YtError(502,'YouTube medya yüklemesi başarısız; parçayı yeniden deneyin.')}
   if(![200,202].includes(response.status))throw new YtError(response.status===409?409:[401,403,404,410].includes(response.status)?410:502,'YouTube medya yüklemesini kabul etmedi ('+response.status+').');
   return {ok:true,upstreamStatus:response.status}
  }
  await rate(owner,action,action==='dashStatus'?12:8,60);
  const e=await recordFor(owner,cfg);if(!e?.record.channels.some(x=>x.id===r.channelId))throw new YtError(401,'YouTube hesabını yeniden bağlayın.');
  const access=e.record.access;
  if(action==='dashStatus'){const h=await health(access,r,false,{acceptLiveVisibility:true});return {...h,sessionId:id,status:h.lifecycleStatus==='live'&&h.signalReady?'live':r.phase==='live'?'starting':r.phase}}
  const lock=dashKey(owner,id)+':lock',lease=randomBytes(16).toString('hex');
  if(!await redis('SET',lock,lease,'NX','EX',action==='dashPrivacy'?60:30))throw new YtError(409,'Yayın işlemi sürüyor; tekrar deneyin.');
  try{
   const current=await dashRecord(owner,cfg,id),h=await health(access,current,action==='dashStop',{acceptLiveVisibility:true});
   if(action==='dashPrivacy'){
    if(b.confirm!==true||!validPrivacy(b.privacy))throw new YtError(400,'Geçerli yayın görünürlüğü ve açık onay gerekli.');
    if(h.lifecycleStatus!=='live'||!['prepared','starting','live'].includes(current.phase))throw new YtError(409,'Görünürlük yalnızca doğrulanmış canlı yayında değiştirilebilir.');
    // Only the owner-bound, server-recorded broadcast can be updated. YouTube
    // allows live metadata updates; never create, bind, transition or stop here.
    if(h.privacy!==b.privacy){
     if(!await redis('GET',sessionKey(owner))||await redis('GET',dashActive(owner))!==id||await redis('GET',lock)!==lease)throw new YtError(401,'Yönetici yayın oturumu sona erdi.');
     const url=new URL('liveBroadcasts',YT);url.searchParams.set('part','status');
     const result=await jsonRequest(fetchImpl,url.href,{method:'PUT',headers:{Authorization:'Bearer '+access,Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({id:current.broadcastId,status:{privacyStatus:b.privacy}})});
     if(result?.id!==current.broadcastId||result?.status?.privacyStatus!==b.privacy)throw new YtError(409,'YouTube yeni görünürlüğü doğrulamadı.');
    }
    const verified=await health(access,current,false,{acceptLiveVisibility:true});
    if(verified.lifecycleStatus!=='live'||verified.privacy!==b.privacy)throw new YtError(409,'YouTube canlı yayın görünürlüğü henüz doğrulanmadı.');
    if(!await redis('GET',sessionKey(owner))||await redis('GET',dashActive(owner))!==id||await redis('GET',lock)!==lease)throw new YtError(409,'Aktif yayın oturumu değişti; YouTube görünürlüğünü kontrol edin.');
    current.privacy=verified.privacy;await saveDash(owner,cfg,id,current);
    return {...verified,sessionId:id,ok:true,status:verified.signalReady?'live':'starting'};
   }
   if(action==='dashStart'){
    if(b.confirm!==true)throw new YtError(400,'Yayını başlatma onayı gerekli.');
    if(h.lifecycleStatus==='live'){current.phase=h.signalReady?'live':'starting';current.privacy=h.privacy;await saveDash(owner,cfg,id,current);return {...h,status:current.phase};}
    if(h.lifecycleStatus==='liveStarting')return {...h,status:'starting'};
    if(!h.canStart||current.phase!=='prepared')throw new YtError(409,'YouTube akışı aktif ve yayın hazır olmalı.');
    const result=await ytPost(fetchImpl,access,'liveBroadcasts/transition',{part:'id,status',id:current.broadcastId,broadcastStatus:'live'});
    if(result?.id!==current.broadcastId||result?.status?.privacyStatus!==current.privacy)throw new YtError(409,'YouTube görünürlüğü doğrulanamadı.');
    current.phase=result.status.lifeCycleStatus==='live'&&h.signalReady?'live':'starting';await saveDash(owner,cfg,id,current);return {...h,lifecycleStatus:text(result.status.lifeCycleStatus),status:current.phase};
   }
   if(action==='dashStop'){
    current.phase='stopping';await saveDash(owner,cfg,id,current);

    let life=h.lifecycleStatus,draftRemaining=false;
    if(['liveStarting','testStarting','completeStarting'].includes(life)){
     return {...h,ok:false,status:'stopping',canStart:false,message:'YouTube geçişi sürüyor. Medya durduruldu; yeniden durum kontrolü ve durdurma gerekiyor.'}
    }
    if(['live','testing'].includes(life)){
     const result=await ytPost(fetchImpl,access,'liveBroadcasts/transition',{part:'id,status',id:current.broadcastId,broadcastStatus:'complete'});
     life=result?.status?.lifeCycleStatus;
     if(result?.id!==current.broadcastId||!['complete','completeStarting'].includes(life))throw new YtError(409,'YouTube yayını sonlandırmayı doğrulamadı.');
     if(life==='completeStarting')return {...h,lifecycleStatus:life,ok:false,status:'stopping',canStart:false,message:'YouTube yayını sonlandırıyor. Tekrar kontrol edin.'};
    }else if(['ready','created'].includes(life)){
     const cleared=await safelyDeleteNew(access,current.channelId,current.broadcastId,current.streamId);
     if(cleared)life='cancelled';else draftRemaining=true;
    }else if(life!=='complete')throw new YtError(409,'YouTube yayın durumunu kontrol edin.');
    const result={ok:true,status:'stopped',lifecycleStatus:life,draftRemaining,canStart:false,broadcastId:current.broadcastId,privacy:h.privacy,sessionId:id};
    await redis('SET',dashStopped(owner,id),seal(cfg.secret,owner+id,result),'EX',3600);
    await redis('DEL',dashKey(owner,id));await unlock(dashActive(owner),id);return result;
   }
   throw new YtError(400,'Geçersiz işlem.');
  }finally{await unlock(lock,lease)}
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
  let stage='token_request';try{
   const params=new URLSearchParams({client_id:cfg.client,client_secret:cfg.secret,code:req.query.code,code_verifier:saved.verifier,grant_type:'authorization_code',redirect_uri:cfg.redirect});
   const token=await jsonRequest(fetchImpl,TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:params.toString()});
   const access=token?.access_token,ttl=Math.min(MAX_TOKEN_TTL,Math.floor(Number(token?.expires_in)));
   if(typeof access!=='string'||!access||access.length>4096||!Number.isFinite(ttl)||ttl<30){await fail(owner,stateHash,'token_format');return callbackDone(res)}
   if(token.scope&&String(token.scope).split(/\s+/).indexOf(SCOPE)===-1){await fail(owner,stateHash,'token_scope');return callbackDone(res)}
   stage='channel_api';const channels=await channelList(fetchImpl,access);
   if(!channels.length){await fail(owner,stateHash,'channel');return callbackDone(res)}
   const refresh=typeof token?.refresh_token==='string'&&token.refresh_token.length<=4096?token.refresh_token:'';
   stage='storage';const encrypted=seal(cfg.secret,owner,{access,refresh,expiresAt:now()+ttl*1000,channels});
   const stored=await redis('EVAL',FINISH,4,activeKey(owner),sessionKey(owner),tokenKey(owner),resultKey(owner),stateHash,encrypted,String(refresh?REMEMBER_TTL:ttl));if(!stored)throw Error('storage');
   return callbackDone(res,saved.browserHandoff===true);
  }catch(e){await fail(owner,stateHash,Object.prototype.hasOwnProperty.call(ERRORS,e?.diagnostic)?e.diagnostic:stage)}
  return callbackDone(res)
 }
 return async function handler(req,res){
  headers(res);const cfg=config(env),action=typeof req.query?.action==='string'?req.query.action:'';
  try{
   if(req.method==='GET'&&(!action||action==='callback'))return await callback(req,res,cfg);
   if(req.method!=='POST'||!sameOrigin(req,cfg))return send(res,403,{error:'Geçersiz kaynak.'});
   if(!['status','start','launch','streams','key','disconnect','dashProbe','dashPrepare','dashUpload','dashStatus','dashStart','dashStop','dashPrivacy'].includes(action))return send(res,404,{error:'İşlem bulunamadı.'});
   // One-use browser handoff: the initiating admin is verified at start. The fresh
   // browser redeems only a high-entropy ticket, tied atomically to that still-valid session and flow.
   if(action==='launch'){
    const ticket=req.body?.ticket;if(!cfg||typeof ticket!=='string'||!HEX.test(ticket))throw new YtError(400,'Geçersiz bağlantı.');
    const key=launchKey(ticket),raw=await redis('GET',key),saved=unseal(cfg.secret,sha(ticket),raw);
    if(!saved||!HEX.test(saved.owner)||!HEX.test(saved.state)||!HEX.test(saved.nonce)||typeof saved.verifier!=='string'||saved.expiresAt<now())throw new YtError(410,'Bağlantının süresi doldu. Uygulamadan yeni bağlantı oluşturun.');
    const ok=Number(await redis('EVAL',LAUNCH,4,key,activeKey(saved.owner),sessionKey(saved.owner),flowKey(saved.state),raw,sha(saved.state)));
    if(!ok)throw new YtError(410,'Bu bağlantı kullanılmış veya iptal edilmiş. Uygulamadan yeniden bağlanın.');
    flowCookie(res,saved.nonce,Math.max(1,Math.ceil((saved.expiresAt-now())/1000)));
    return send(res,200,{authorizationUrl:authorizationURL(cfg,saved.state,saved.verifier)});
   }
   const owner=await requireAdmin(req);
   if(action==='dashProbe'){await rate(owner,action,8,60);const data=dashPayload(req.body?.base64,req.body?.quality===true?1024*1024:384*1024);return send(res,200,{bytes:data.length})}
   if(action==='disconnect'){
    if(await redis('GET',dashActive(owner)))throw new YtError(409,'Önce açık YouTube yayınını durdurun.');
    const value=cookie(req,'ks_yt_remember');if(value){const key=rememberKey(value),bound=await redis('GET',key);if(typeof bound==='string'&&HEX.test(bound))await redis('EVAL',"-- ks-yt-forget\nif redis.call('GET',KEYS[1])~=ARGV[1] or (ARGV[1]~=ARGV[2] and redis.call('GET',KEYS[2])) then return 0 end;redis.call('DEL',KEYS[1],KEYS[3],KEYS[4]);return 1",4,key,sessionKey(bound),tokenKey(bound),activeKey(bound),bound,owner)}await redis('DEL',tokenKey(owner),activeKey(owner),resultKey(owner));rememberCookie(res,'',0);
    return send(res,200,{connected:false,configured:!!cfg})
   }
   if(action==='status'){
    if(!cfg){const {issues}=configFields(env);return send(res,422,{configured:false,connected:false,error:issues.join(' ')+' Düzeltip Production için yeniden dağıtın.'});}

    const id=await redis('GET',dashActive(owner));let activeDash=null;
    if(typeof id==='string'&&HEX.test(id)){try{const r=await dashRecord(owner,cfg,id);activeDash={sessionId:id,broadcastId:r.broadcastId,privacy:r.privacy,status:r.phase}}catch{}}
    let entry=null;try{await restoreRemembered(req,owner,cfg);entry=await recordFor(owner,cfg);if(entry)await remember(req,res,owner,entry)}catch(e){if(!activeDash)throw e}
    const result=await redis('GET',resultKey(owner));
    return send(res,200,{configured:true,...(env.CLUB_BROWSER_DASH_DISABLED==='1'?{transport:'native'}:{}),connected:!!entry,channels:entry?.record.channels||[],expiresAt:entry?.record.expiresAt||null,authorizationPending:!!await redis('GET',activeKey(owner)),message:(ERRORS[result]||'')+(result==='client_invalid'?clientFailureDetail(cfg):''),activeDash})

   }
   if(!cfg)return send(res,503,{error:'Google OAuth henüz yapılandırılmadı.',configured:false});
   if(action==='start'){
    await rate(owner,'start',5,600);
    const state=randomBytes(32).toString('hex'),nonce=randomBytes(32).toString('hex'),verifier=randomBytes(32).toString('base64url');
    const browserHandoff=req.body?.browserHandoff===true,expiresAt=now()+FLOW_TTL*1000;const encrypted=seal(cfg.secret,sha(state),{owner,nonceHash:sha(nonce),verifier,expiresAt,browserHandoff});
    if(!Number(await redis('EVAL',START,4,sessionKey(owner),flowKey(state),activeKey(owner),resultKey(owner),encrypted,sha(state),String(FLOW_TTL))))throw new YtError(401,'Yönetici oturumu gerekli.');
    if(browserHandoff){
     const ticket=randomBytes(32).toString('hex');await redis('SET',launchKey(ticket),seal(cfg.secret,sha(ticket),{owner,state,nonce,verifier,expiresAt}),'EX',FLOW_TTL);
     return send(res,200,{launchUrl:cfg.origin+'/cast-youtube-connect.html#ticket='+ticket});
    }
    flowCookie(res,nonce,FLOW_TTL);
    return send(res,200,{authorizationUrl:authorizationURL(cfg,state,verifier)})
   }
   if(action.startsWith('dash'))return send(res,200,await handleDash(owner,cfg,action,req.body||{}));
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
