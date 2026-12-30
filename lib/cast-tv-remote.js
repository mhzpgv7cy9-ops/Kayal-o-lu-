// TV programme commands are narrow, opt-in, expiring and tied to one station.
// Neither stream credentials nor YouTube start/stop operations belong here.
import {randomBytes} from 'node:crypto';
export const TV_REMOTE_ACTIONS=['tvRemotePulse','tvRemoteStatus','tvRemoteNext','tvRemoteClose'];
export const TV_REMOTE_TTL=90, TV_COMMAND_TTL=45000;
export const TV_REMOTE_CAS="-- ks-tv-remote-cas\nlocal prior=redis.call('GET',KEYS[1]); if (prior or '')~=ARGV[1] then return 0 end; if ARGV[2]=='' then redis.call('DEL',KEYS[1]); return 1 end; redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]); return 1";
export class TvRemoteError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new TvRemoteError(status,message)};
const hex=(s,n)=>typeof s==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(s);
const keyFor=code=>'ks:tv:remote:'+code;
const title=s=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,180):'';
const validKey=s=>typeof s==='string'&&/^tv:[0-9]{1,10}:[a-zA-Z0-9_-]{1,100}$/.test(s);
function view(row,now){return {current:row.current,next:row.next,ready:row.ready,live:row.live,updatedAt:row.updatedAt,lastAck:row.lastAck||null,pending:!!(row.pending&&row.pending.expiresAt>now)}}
export function createTvRemoteService({redis,now=Date.now,token=()=>randomBytes(16).toString('hex')}){
 return async function handle(owner,action,body={}){
  if(!body||typeof body!=='object')fail(400,'Geçersiz kumanda isteği.');
  if(!hex(owner,64))fail(401,'Yönetici oturumu gerekli.');
  if(!TV_REMOTE_ACTIONS.includes(action)||!hex(body.code,32))fail(400,'Geçerli TV kumanda kodunu gir.');
  const key=keyFor(body.code);
  for(let attempt=0;attempt<4;attempt++){
   const stamp=now(),raw=await redis('GET',key),previous=raw?JSON.parse(raw):null;
   // An expired code cannot act on a newly started program. Only station owner
   // may report program or close; other signed-in admins can request one skip.
   const row=previous&&stamp-previous.updatedAt<TV_REMOTE_TTL*1000?previous:null;
   if(action==='tvRemoteStatus'){if(!row)fail(404,'TV kumandası bağlı değil.');return view(row,stamp)}
   if(action==='tvRemoteClose'){
    if(!row)return {ok:true};
    if(row.owner!==owner)fail(403,'Yalnızca yayıncı kumandayı kapatabilir.');
    if(await redis('EVAL',TV_REMOTE_CAS,1,key,raw,'',String(TV_REMOTE_TTL)))return {ok:true};continue;
   }
   if(action==='tvRemoteNext'){
    if(!row)fail(404,'TV kumandası bağlı değil.');
    if(!row.ready||!validKey(body.currentKey)||row.current.key!==body.currentKey)fail(409,'Program değişti veya hazır değil. Durumu yenile.');
    if(row.pending?.expiresAt>stamp)fail(409,'Önceki geçiş komutu bekleniyor.');
    const pending={id:token(),action:'next',currentKey:body.currentKey,expiresAt:stamp+TV_COMMAND_TTL};
    const next={...row,pending};
    if(await redis('EVAL',TV_REMOTE_CAS,1,key,raw,JSON.stringify(next),String(TV_REMOTE_TTL)))return {ok:true,id:pending.id};continue;
   }
   if(!validKey(body.current?.key)||typeof body.ready!=='boolean')fail(400,'Geçerli yayın durumu gerekli.');
   if(row&&row.owner!==owner)fail(403,'Bu kod başka bir yayıncıya ait.');
   let pending=row?.pending?.expiresAt>stamp?row.pending:null,lastAck=row?.lastAck||null;
   if(pending&&body.ack?.id===pending.id&&['applied','stale'].includes(body.ack.status)){
    lastAck={id:pending.id,status:body.ack.status};pending=null;
   }else if(pending&&pending.currentKey!==body.current.key){lastAck={id:pending.id,status:'stale'};pending=null}
   const next={owner,current:{key:body.current.key,title:title(body.current.title)},next:title(body.next),ready:body.ready,live:body.live===true,updatedAt:stamp,pending,lastAck};
   if(await redis('EVAL',TV_REMOTE_CAS,1,key,raw||'',JSON.stringify(next),String(TV_REMOTE_TTL)))return {...view(next,stamp),command:pending};
  }
  fail(409,'Kumanda eşzamanlı işlemde; tekrar dene.');
 }
}
