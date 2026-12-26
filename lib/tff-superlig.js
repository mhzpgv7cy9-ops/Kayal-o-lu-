import {SUPERLIG_URL,FIRSTLIG_URL} from '../public/kayai-league.js';
const MAX_BYTES=2*1024*1024,TTL=5*60*1000;
const cached=new Map(),inflight=new Map();
function decodeEntities(v){
 return v.replace(/&(#x[\da-f]+|#\d+|amp|nbsp|quot|apos);/gi,(all,x)=>{
  const k=x.toLowerCase();if(k==='amp')return '&';if(k==='nbsp')return ' ';if(k==='quot')return '"';if(k==='apos')return "'";
  const code=k.startsWith('#x')?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return Number.isInteger(code)&&code>0&&code<=0x10ffff?String.fromCodePoint(code):'';
 });
}
const clean=s=>decodeEntities(s.replace(/<[^>]*>/g,'')).replace(/\s+/g,' ').trim();
export function parseSuperLig(html,now=Date.now(),league='super'){
 if(typeof html!=='string'||html.length>MAX_BYTES)return null;
 const title=html.match(league==='first'?/Trendyol\s+1\.\s+Lig\s+(20\d{2})\s*[-–]\s*(20\d{2})\s+Sezonu\s+Puan\s+Cetveli/i:/Trendyol\s+Süper\s+Lig\s+(20\d{2})\s*[-–]\s*(20\d{2})\s+Sezonu\s+Puan\s+Cetveli/i);
 if(!title||Number(title[2])!==Number(title[1])+1)return null;
 // Use source's general table, not the fixture or selected home/away view.
 const after=html.slice(title.index),table=after.match(/<table\b[^>]*\bclass\s*=\s*["'][^"']*\bs-table\b[^"']*["'][^>]*>([\s\S]*?)<\/table\s*>/i);
 if(!table)return null;
 const rows=[];
 for(const entry of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)){
  const cells=[...entry[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td\s*>/gi)].map(m=>clean(m[1]));
  if(cells.length!==9)continue;
  const team=cells[0].match(/^(\d{1,2})\.\s*([\p{L}\p{N} .&'’()-]{2,120})$/u);
  if(!team||!cells.slice(1).every(s=>/^-?\d{1,3}$/.test(s)))continue;
  const [played,wins,draws,losses,scored,conceded,difference,points]=cells.slice(1).map(Number);
  if(played!==wins+draws+losses||played<0||played>46||[wins,draws,losses,scored,conceded].some(n=>n<0)||difference!==scored-conceded||points>played*3)return null;
  rows.push({rank:Number(team[1]),team:team[2],played,wins,draws,losses,points});
 }
 // Reject partial/malformed standings rather than guess a leader.
 const expected=title[1]==='2026'?(league==='first'?20:18):null;
 if((expected!==null&&rows.length!==expected)||rows.length<16||rows.length>24||rows.some((r,i)=>r.rank!==i+1)||(new Set(rows.map(r=>r.team))).size!==rows.length)return null;
 return {league,season:title[1]+'-'+title[2],checkedAt:new Date(now).toISOString(),rows};
}
export async function fetchSuperLig({fetcher=fetch,now=Date.now,league='super'}={}){
 const r=await fetcher(league==='first'?FIRSTLIG_URL:SUPERLIG_URL,{headers:{Accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(6500)});
 if(!r.ok)return null;
 const length=Number(r.headers?.get?.('content-length')||0);if(length>MAX_BYTES)return null;
 const ct=r.headers?.get?.('content-type')||'';
 if(ct&&!/text\/html/i.test(ct))return null;
 const bytes=await r.arrayBuffer();if(bytes.byteLength>MAX_BYTES)return null;
 const encoding=/charset\s*=\s*["']?(?:windows-1254|iso-8859-9)/i.test(ct)?'windows-1254':'utf-8';
 const html=new TextDecoder(encoding).decode(bytes);
 return parseSuperLig(html,now(),league);
}
export async function getSuperLig(league='super'){
 league=league==='first'?'first':'super';
 const entry=cached.get(league);if(entry&&Date.now()-entry.at<TTL)return entry.table;
 if(inflight.has(league))return inflight.get(league);
 const loading=fetchSuperLig({league}).then(table=>{if(table)cached.set(league,{table,at:Date.now()});return table}).catch(()=>null).finally(()=>inflight.delete(league));
 inflight.set(league,loading);return loading;
}
