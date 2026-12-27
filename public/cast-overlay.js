import {sameFixture,mergeFixtures} from './match-core.js?v=148';
import {officialMatchRows} from './official-scores-ui.js?v=148';
import {canonicalTeamKey} from './team-crests.js?v=148';
import {teamShort,safeKitColor,kitTextColor} from './cast-match.js?v=148';
import {broadcastScore} from './broadcast-studio.js?v=148';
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
export const remoteRoom=hash=>{const v=new URLSearchParams(String(hash||'').replace(/^#/, '')).get('room');return /^[a-f0-9]{32}$/.test(v||'')?v:''};
export const shortTeam=teamShort;
export const kitColor=(color,fallback='#3d174f')=>safeKitColor(color,fallback);
export const readableKitText=color=>kitTextColor(color);
export function remoteClock(state,now=Date.now()){
 if(state.phase==='half')return 'DEVRE ARASI';if(state.phase==='end')return 'MAÇ SONU';if(state.phase==='ready')return 'MAÇ ÖNCESİ';
 const elapsed=state.running?Math.max(0,(now-Number(state.updatedAt||now))/1000):0;
 const sec=Math.max(0,Math.min(10800,Math.floor((Number(state.seconds)||0)+elapsed)));
 return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
}
export function remoteDisplay(state,now=Date.now(),lostAt=0){
 if(!state||lostAt&&now-lostAt>=15000)return null;
 const match=state.match;
 const v=broadcastScore(match);
 return {...v,home:shortTeam(match?.home),away:shortTeam(match?.away),time:lostAt?remoteClock(state,lostAt):remoteClock(state,now),stale:!!lostAt,goal:!lostAt&&Number(state.eventUntil)>now?state.goalText||'':'',event:!lostAt&&Number(state.eventUntil)>now?state.eventText||'':''};
}
function imageURL(value,origin){try{const u=new URL(value,origin);return u.origin===origin&&/^https?:$/.test(u.protocol)?u.href:''}catch{return ''}}
if(typeof document!=='undefined'&&document.getElementById('stage')){
 const q=new URLSearchParams(location.search),room=remoteRoom(location.hash),$=id=>document.getElementById(id);
 const scale=()=>{$('stage').style.transform='scale('+Math.min(innerWidth/1280,innerHeight/720)+')'};
 scale();addEventListener('resize',scale);
 let saved=[],feed={},lastFeed=0,lastSuccess=0,lastMatch=null,busy=false,first=true,state=null,lostAt=0,revision=-1;
 const setImage=(el,url)=>{const valid=imageURL(url,location.origin);el.hidden=!url||!valid;if(valid&&url&&el.getAttribute('src')!==valid)el.src=valid};
 function colorTeam(id,c){const el=$(id);el.style.backgroundColor=c;el.style.color=readableKitText(c)}
 function hideAll(){for(const id of ['score','tv','event','scene','sponsor','lowerThird'])$(id).hidden=true}
 function paintScore(v,m,homeColor,awayColor,stale=false){
  $('score').hidden=false;$('home').textContent=shortTeam(m?.home);$('away').textContent=shortTeam(m?.away);$('points').textContent=v.score;$('time').textContent=v.time;
  $('quality').textContent=stale?'BAĞLANTI YOK':'';
  colorTeam('homeTeam',kitColor(homeColor));colorTeam('awayTeam',kitColor(awayColor));
  $('home').title=m?.home||'';$('away').title=m?.away||'';
 }
 function paintRemote(){
  const v=remoteDisplay(state,Date.now(),lostAt);if(!v){hideAll();return}
  const m=state.match,scene=state.scene||'camera',titles={ready:'BİRAZDAN',lineup:'İLK 11',half:'DEVRE ARASI',sponsor:'DESTEKÇİLERİMİZ',end:'MAÇ SONU'};
  $('scene').hidden=!titles[scene];$('sceneTitle').textContent=titles[scene]||'';$('sceneTeams').textContent=m?m.home+' – '+m.away:'';
  $('sceneLineup').replaceChildren();
  if(scene==='lineup'){const list=String(m?.lineup||'').split('\n').filter(Boolean).slice(0,22);for(let i=0;i<list.length;i+=11){const p=document.createElement('p');p.textContent=list.slice(i,i+11).join('\n');$('sceneLineup').append(p)}}
  setImage($('sceneSponsor'),scene==='sponsor'?state.sponsorImage:'');$('sceneSponsorName').textContent=scene==='sponsor'?state.sponsorName||'':'';
  paintScore(v,m,state.homeColor,state.awayColor,v.stale);$('points').style.backgroundColor=state.graphic==='light'?'#f5f5f5':'#3d174f';$('points').style.color=state.graphic==='light'?'#222':'#fff';$('score').hidden=!state.score||!m;
  $('tv').hidden=!state.showLogo;
  const text=v.goal||v.event;$('event').hidden=!text||scene!=='camera';
  $('eventTitle').textContent=v.goal?'GOL!  '+v.score:'MAÇ OLAYI';$('eventText').textContent=v.goal?(text.replace(/^GOL[! ]*·\s*/i,'')+' • '+(state.goalSide==='home'?m?.home||'':m?.away||'')):text;
  $('lowerThird').hidden=!state.lowerThird||scene!=='camera';$('lowerThird').textContent=state.lowerThird||'';
  $('sponsor').hidden=!state.showSponsor||!(state.sponsorName||state.sponsorImage)||scene!=='camera';
  $('sponsorName').textContent=state.sponsorName||'';setImage($('sponsorLogo'),state.sponsorImage);
 }
 async function updateRemote(){
  if(busy)return;busy=true;
  try{const r=await fetch('/api/club?action=castRead&room='+encodeURIComponent(room),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(4000)});
   if(r.status===404||r.status===410){state=null;revision=-1;lostAt=Date.now();hideAll();return}
   if(!r.ok)throw Error('connection');
   const body=await r.json();if(body.room!==room||!body.state||!Number.isInteger(body.revision)||body.revision<revision)throw Error('invalid state');
   state=body.state;revision=body.revision;lostAt=0;paintRemote();
  }catch{if(!lostAt)lostAt=Date.now();paintRemote()}finally{busy=false}
 }
 const draw=(m,stale=false)=>{if(!m){$('score').hidden=true;return}const c=n=>canonicalTeamKey(n)==='kayalioglu'?'#b21131':'#3d174f';paintScore(broadcastScore(m),m,c(m.home),c(m.away),stale)};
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
 if(room){hideAll();updateRemote();setInterval(updateRemote,3000);setInterval(paintRemote,1000)}else{update();setInterval(update,15000)}
}
