import {createPublicKey,verify,createHash} from 'node:crypto';

export const BRIDGE_AUDIENCE='https://kayaliogluspor.vercel.app/api/push#assistant';
const ISSUER='https://token.actions.githubusercontent.com';
const REPOSITORY='mhzpgv7cy9-ops/Kayal-o-lu-';
const REPO_ID='1508953359';
const OWNER_ID='372828444';
const WORKFLOW=REPOSITORY+'/.github/workflows/assistant-notification.yml@refs/heads/main';
const parse=part=>JSON.parse(Buffer.from(part,'base64url').toString('utf8'));

export async function verifyBridgeToken(auth,{fetcher=globalThis.fetch,now=Math.floor(Date.now()/1000)}={}){
  if(typeof auth!=='string'||auth.length>16000||!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))return false;
  try{
    const [h,p,s]=auth.slice(7).split('.');
    const header=parse(h),claims=parse(p);
    if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>256)return false;
    if(claims.iss!==ISSUER||claims.aud!==BRIDGE_AUDIENCE||
      claims.repository!==REPOSITORY||String(claims.repository_id)!==REPO_ID||
      String(claims.repository_owner_id)!==OWNER_ID||String(claims.actor_id)!==OWNER_ID||
      claims.workflow_ref!==WORKFLOW||claims.ref!=='refs/heads/main'||claims.event_name!=='issues'||
      claims.runner_environment!=='github-hosted'||String(claims.run_attempt)!=='1'||
      !Number.isInteger(claims.iat)||!Number.isInteger(claims.nbf)||!Number.isInteger(claims.exp)||
      claims.iat>now+30||claims.nbf>now+30||claims.exp<=now||claims.exp-claims.iat>900||claims.exp<=claims.iat)return false;
    const response=await fetcher(ISSUER+'/.well-known/jwks',{signal:AbortSignal.timeout(5000),redirect:'error'});
    if(!response.ok)return false;
    const jwks=await response.json();
    const key=jwks.keys?.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
    if(!key)return false;
    return verify('RSA-SHA256',Buffer.from(h+'.'+p),createPublicKey({key,format:'jwk'}),Buffer.from(s,'base64url'));
  }catch{return false}
}

export async function assistantNotification(req,{redis,broadcast,verifyToken=verifyBridgeToken}){
  if(process.env.KS_ASSISTANT_PUSH_DISABLED==='1')return {status:503,error:'Bildirim bağlantısı devre dışı.'};
  if(!await verifyToken(req.headers?.authorization))return {status:401,error:'Geçersiz bildirim yetkisi.'};
  const data=req.body;
  if(!data||typeof data.requestId!=='string'||!/^\d{1,12}$/.test(data.requestId))return {status:400,error:'Geçersiz istek kimliği.'};
  if(data.dryRun===true)return {status:200,ok:true,dryRun:true};
  if(typeof data.title!=='string'||!data.title.trim()||data.title.length>100||
     typeof data.body!=='string'||!data.body.trim()||data.body.length>700||
     !['home','news','tv','matches'].includes(data.page))return {status:400,error:'Geçersiz bildirim.'};
  const key='ks:push:assistant:'+data.requestId;
  const digest=createHash('sha256').update(JSON.stringify([data.title,data.body,data.page])).digest('hex');
  const prior=await redis('GET',key);
  if(prior){
    const row=JSON.parse(prior);
    if(row.digest!==digest||row.state!=='completed')return {status:409,error:'İstek işlendi veya sonucu belirsiz; tekrar gönderilmedi.'};
    return {status:200,ok:true,duplicate:true,...row.result};
  }
  const locked=await redis('SET',key,JSON.stringify({digest,state:'pending'}),'NX','EX',30*86400);
  if(locked!=='OK')return {status:409,error:'İstek işleniyor; tekrar gönderilmedi.'};
  // A failure may occur after archiving or partly sending; retain the lock rather than retrying a broadcast.
  const result=await broadcast(data.title,data.body,data.page);
  await redis('SET',key,JSON.stringify({digest,state:'completed',result}),'EX',30*86400);
  return {status:200,ok:true,...result};
}
