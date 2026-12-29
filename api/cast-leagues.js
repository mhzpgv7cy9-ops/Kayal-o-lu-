import {readCastLeagues,mergeCastLeagueSnapshot} from '../lib/cast-leagues.js';
import {CAST_LEAGUE_SNAPSHOT} from '../public/cast-league-snapshot.js';
let cached=null,inflight=null,attemptedAt=0;
export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({error:'GET required'});
 if(!cached||Date.now()-attemptedAt>900000){
  inflight||=(async()=>{attemptedAt=Date.now();try{const next=await readCastLeagues();cached=mergeCastLeagueSnapshot(cached||CAST_LEAGUE_SNAPSHOT,next)}catch{cached=mergeCastLeagueSnapshot(cached||CAST_LEAGUE_SNAPSHOT,{groups:[]})}})().finally(()=>{inflight=null});
  await inflight;
 }
 res.setHeader('Cache-Control','public, s-maxage=900, stale-while-revalidate=3600');return res.status(200).json(cached||CAST_LEAGUE_SNAPSHOT);
}
