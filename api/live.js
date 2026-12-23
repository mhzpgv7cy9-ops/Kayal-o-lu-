const TEAM=1041445;
let cache=null,until=0;
const valid=n=>Number.isInteger(n)&&n>=0&&n<=99;
export default async function handler(req,res){
 res.setHeader('Cache-Control','public, s-maxage=45, stale-while-revalidate=60');
 if(req.method!=='GET')return res.status(405).end();
 if(cache&&Date.now()<until)return res.json(cache);
 try{
 const results=await Promise.allSettled(['last/0','next/0'].map(async p=>{const r=await fetch('https://www.sofascore.com/api/v1/team/'+TEAM+'/events/'+p,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(6500)});if(!r.ok)throw Error('feed');return (await r.json()).events||[]}));
 if(results.every(r=>r.status==='rejected'))throw Error('feed');
 const rows=results.flatMap(r=>r.status==='fulfilled'?r.value:[]).filter(e=>e.homeTeam?.id===TEAM||e.awayTeam?.id===TEAM).map(e=>{const status=e.status?.type==='finished'?'finished':e.status?.type==='inprogress'?'live':null;const h=e.homeScore?.current,a=e.awayScore?.current;if(!status||!valid(h)||!valid(a)||!Number.isFinite(e.startTimestamp))return null;return {id:e.id,date:new Date(e.startTimestamp*1000+10800000).toISOString().slice(0,10),home:e.homeTeam.name,away:e.awayTeam.name,status,homeScore:h,awayScore:a,minute:'',events:''}}).filter(Boolean);
 await Promise.allSettled(rows.filter(r=>r.status==='live').slice(0,2).map(async row=>{const r=await fetch('https://www.sofascore.com/api/v1/event/'+row.id+'/incidents',{signal:AbortSignal.timeout(4000)});if(!r.ok)return;const j=await r.json();row.events=(j.incidents||[]).filter(i=>['goal','card','substitution'].includes(i.incidentType)&&Number.isFinite(i.time)).reverse().map(i=>i.time+"' "+({goal:'Gol',card:'Kart',substitution:'Oyuncu değişikliği'}[i.incidentType])+' '+(i.player?.name||i.playerIn?.name||'')).join('\n')}));
 cache={available:true,rows,checkedAt:new Date().toISOString()};until=Date.now()+45000;return res.json(cache);
 }catch{return res.status(200).json({available:false,rows:[]})}
}