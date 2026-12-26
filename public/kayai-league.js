// Current public league questions. Explicitly distinguish national leagues
// from the club's regional amateur group; do not imply past/future results.
const norm=v=>String(v||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
const FIRST=/\b(?:trendyol\s+)?1\.?\s*lig/;
const SL=/\b(?:trendyol\s+)?super\s*lig/;
const PROCLUB=/(?:galatasaray|fenerbahce|besiktas|trabzonspor|goztepe|kocaelispor|amedspor|amed sportif faaliyetler|samsunspor|genclerbirligi|kasimpasa|caykur rizespor|rizespor|basaksehir|alanyaspor|konyaspor|corum fk|erzurumspor|eyupspor|gaziantep fk)/;
const STANDINGS=/(?:\blider|\bliser|\bbirinci|zirve|puan|siralama|kacinci|kac[ .-]*inci|[1-9]\.\s*sira|\bsira)/;
export function externalLeagueContext(q){
 const n=norm(q);return FIRST.test(n)||SL.test(n)||PROCLUB.test(n)||/\b(?:liverpool|arsenal|chelsea|manchester|barcelona|real madrid|atletico madrid|bayern|dortmund|juventus|inter milan|ac milan|psg|paris saint germain|messi|ronaldo|haaland|mbappe|neymar|arda guler|kenan yildiz)\b/.test(n)||/\b(?:trendyol\s*1\.?\s*lig|tff\s*[123]\.?\s*lig|premier\s*lig|premier league|la liga|bundesliga|serie a|ligue 1|sampiyonlar ligi|avrupa ligi|konferans ligi|dunya kupasi|uefa|fifa|var sistemi|ofsayt)\b/.test(n);
}
export function leagueIntent(question){
 const q=norm(question).trim().replace(/[?!.]+$/,'');
 if(/(?:\bpremier\s*(?:lig|league)|\bla liga|\bbundesliga|\bserie a|\bligue 1|\bsampiyonlar ligi|\bavrupa ligi|\bkonferans ligi|\btff\s*[23]\.?\s*lig|\bkadin|\bu\d{2}\b|\bpaf\b|\besuper|\bgecen sezon|\bonceki sezon|\bgelecek sezon|\b20\d{2}\b|\b\d{1,2}\.?\s*hafta|\bsampiyon oldu|\bhangi yil|\btarihte|\bic saha|\bdis saha|\bgol kral|\btransfer|\bdeplasman\s+puan)/.test(q))return null;
 const first=FIRST.test(q),named=PROCLUB.test(q);
 if(first){if(/(?:\blider|\bliser|\bbirinci|zirve|\b1\.\s*sira)/.test(q))return {type:'leader',league:'first'};if(/(?:puan|siralama|\bsira)/.test(q)||/^(?:trendyol\s+)?1\.?\s*lig(?:i)?$/.test(q))return {type:'table',league:'first'};return null}
 if(!SL.test(q)&&!named)return null;
 if(named&&STANDINGS.test(q))return {type:'team',query:q};
 if(!SL.test(q))return null;
 if(/(?:\blider|\bliser|\bbirinci|zirve|\b1\.\s*sira)/.test(q))return {type:'leader'};
 if(/(?:puan|siralama|\bsira)/.test(q)||/^(?:trendyol\s+)?super\s*lig(?:i)?$/.test(q))return {type:'table'};
 return null;
}
const teamNames={galatasaray:'Galatasaray',besiktas:'Beşiktaş',trabzonspor:'Trabzonspor',fenerbahce:'Fenerbahçe',amed:'Amed Sportif Faaliyetler'};
function displayName(t){const n=norm(t);return Object.entries(teamNames).find(([k])=>n.startsWith(k))?.[1]||t;}
export const SUPERLIG_URL='https://www.tff.org/?pageID=198';
export const FIRSTLIG_URL='https://www.tff.org/?pageID=142';
export function officialLeagueAnswer(intent,table){
 if(!intent||!table||!Array.isArray(table.rows)||!table.rows.length)return null;
 const rows=table.rows,league=table.league==='first'?'Trendyol 1. Lig':'Trendyol Süper Lig',header=league+' '+table.season;
 let answer;
 if(intent.type==='leader'){const row=rows[0];answer='TFF’nin son yayımlanan puan cetveline göre '+displayName(row.team)+', '+row.points+' puanla '+league+'’in lideri. '+row.played+' maç oynadı.';}
 else if(intent.type==='team'){
  const q=norm(intent.query);
  const requested=rows.filter(r=>{
   const team=norm(r.team).replace(/\s+a\.s\.$/,'').trim();
   const alias=team.includes('amed sportif')?'amed':team.includes('basaksehir')?'basaksehir':team.includes('rizespor')?'rizespor':team.includes('alanyaspor')?'alanyaspor':team.includes('konyaspor')?'konyaspor':team.includes('corum')?'corum':team.includes('erzurumspor')?'erzurumspor':team.includes('gaziantep')?'gaziantep':team;
   return q.includes(team)||q.includes(alias);
  });
  if(requested.length!==1)return null;
  const row=requested[0];answer=displayName(row.team)+', '+header+' sezonunda '+row.points+' puanla '+row.rank+'. sırada. '+row.played+' maçta '+row.wins+' galibiyet, '+row.draws+' beraberlik, '+row.losses+' mağlubiyet aldı.';
 }else if(intent.type==='table'){answer=header+' puan durumu:\n'+rows.map(r=>r.rank+'. '+displayName(r.team)+' — '+r.points+' puan').join('\n');}
 else return null;
 return {mode:'official',answer,checkedAt:table.checkedAt,sources:[{title:'TFF · '+league+' Puan Cetveli',url:table.league==='first'?FIRSTLIG_URL:SUPERLIG_URL}]};
}
