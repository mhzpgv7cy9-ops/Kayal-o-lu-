import {broadcast,redis} from './push.js';
import {timingSafeEqual} from 'node:crypto';
import {configuredClubOrigin} from '../lib/club-origin.js';
import {automaticCandidates} from '../public/match-core.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const secret=process.env.CRON_SECRET,auth=typeof req.headers.authorization==='string'?req.headers.authorization:'';
 if(req.method!=='GET'||!secret||Buffer.byteLength(auth)!==Buffer.byteLength('Bearer '+secret)||!timingSafeEqual(Buffer.from(auth),Buffer.from('Bearer '+secret)))return res.status(401).json({error:'Unauthorized'});
 let feed;
 try{const origin=configuredClubOrigin();if(!origin)throw Error('Invalid club origin');const r=await fetch(origin+'/api/live',{signal:AbortSignal.timeout(15000)});feed=await r.json();if(!r.ok||!feed.available||!Array.isArray(feed.rows)||!Number.isFinite(Date.parse(feed.checkedAt))||Date.now()-Date.parse(feed.checkedAt)>120000)throw Error('feed unavailable')}
 catch{console.warn('Automatic match feed unavailable; no notifications sent');return res.status(200).json({ok:false,degraded:true,sent:0,reason:'Live feed unavailable; retained manual records'})}
 try{
  const raw=await redis('GET','kayaliogluspor:content:v1');
  const saved=raw?JSON.parse(raw).matches||[]:[];
  let sent=0,failed=0;
  for(const m of automaticCandidates(feed.rows,saved)){
   if(!/^\d+$/.test(String(m.id)))continue;
   const key='ks:push:match:'+m.id,state=JSON.stringify([m.status,m.homeScore,m.awayScore]);
   const old=await redis('GET',key);if(old===state)continue;
   const previous=old?JSON.parse(old):null;
   if(!previous&&m.status==='finished'){await redis('SET',key,state,'EX',604800);continue}
   const lock=key+':'+state;if(!await redis('SET',lock,'1','NX','EX',604800))continue;
   try{
    // Recheck manual override after acquiring lock. Never announce a stale or removed fixture.
    const latest=await redis('GET','kayaliogluspor:content:v1');
    if(!automaticCandidates([m],latest?JSON.parse(latest).matches||[]:[]).length){await redis('DEL',lock);continue}
    const title=m.status==='finished'?'Maç sonucu':!previous?'Canlı maç':m.homeScore+m.awayScore>previous[1]+previous[2]?'Gol!':'Skor güncellendi';
    const result=await broadcast(title,m.home+' '+m.homeScore+' – '+m.awayScore+' '+m.away,'matches',m.matchId);
    sent+=result.sent;failed+=result.failed||0;await redis('SET',key,state,'EX',604800);
   }catch(e){await redis('DEL',lock);throw e}
  }
  return res.json({ok:true,sent,failed,matched:automaticCandidates(feed.rows,saved).length})
 }catch{console.error('Automatic match processing failed');return res.status(503).json({error:'Match check failed'})}
}
