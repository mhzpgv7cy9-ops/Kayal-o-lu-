import {sameFixture,mergeFixtures} from './match-core.js?v=145';
import {officialMatchRows} from './official-scores-ui.js?v=145';
import {crestFor} from './team-crests.js?v=145';
import {broadcastScore} from './broadcast-studio.js?v=145';
export function selectCastMatch(saved,feed,params){
 const rows=officialMatchRows(mergeFixtures(saved||[],[],feed?.rows||[]),feed?.official);
 const id=params.get('match')||'';
 if(!/^[A-Za-z0-9-]{1,80}$/.test(id))return null;
 const exact=rows.find(m=>m.id===id);
 if(exact)return exact;
 const date=params.get('date'),home=params.get('home'),away=params.get('away');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!home||!away)return null;
 return rows.find(m=>sameFixture(m,{date,home,away}))||null;
}
if(typeof document!=='undefined'&&document.getElementById('stage')){
 const q=new URLSearchParams(location.search),$=id=>document.getElementById(id);
 const scale=()=>{$('stage').style.transform='scale('+Math.min(innerWidth/1280,innerHeight/720)+')'};
 scale();addEventListener('resize',scale);
 let saved=[],feed={},lastFeed=0,lastSuccess=0,lastMatch=null,busy=false,first=true;
 const draw=(m,stale=false)=>{
  if(!m){$('score').hidden=true;return}
  const v=broadcastScore(m);
  $('score').hidden=false;$('home').textContent=v.home;$('away').textContent=v.away;$('points').textContent=v.score;$('time').textContent=v.time;
  $('quality').textContent=stale?'SON KAYIT • BAĞLANTI YOK':'';
  for(const [id,name] of [['homeLogo',m.home],['awayLogo',m.away]]){const el=$(id),url=crestFor(name);el.hidden=!url;if(url&&el.getAttribute('src')!==url)el.src=url}
 };
 async function update(){
  if(busy)return;busy=true;
  try{
   if(first||Date.now()-lastFeed>120000){lastFeed=Date.now();try{const r=await fetch('/api/live',{cache:'default',signal:AbortSignal.timeout(9000)});if(r.ok)feed=await r.json()}catch{}}
   first=false;
   const r=await fetch('/api/club?public=1',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(9000)});
   if(!r.ok)throw Error('connection');
   const body=await r.json();saved=body.data?.matches||[];
   lastMatch=selectCastMatch(saved,feed,q);lastSuccess=Date.now();draw(lastMatch);
  }catch{draw(lastMatch,lastSuccess>0)}finally{busy=false}
 }
 update();setInterval(update,15000);
}
