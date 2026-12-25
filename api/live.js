import {getOfficialScores} from '../lib/official-scores.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
 if(req.method!=='GET')return res.status(405).end();
 const official=await getOfficialScores();
 // Federation data is a fixture/result publication, never a minute-by-minute feed.
 // Existing cron interprets available:false as no live upstream; no automatic pushes.
 return res.json({available:false,rows:[],checkedAt:official.checkedAt,official});
}
