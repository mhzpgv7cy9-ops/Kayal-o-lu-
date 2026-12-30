import {showcaseSlot} from './cast-showcase.js?v=217';
import {magazinePages,magazinePage,presentationMode,scoreSize,scoreOpacity,drawMagazine,turkeyClock} from './cast-magazine.js?v=231';
import {CAST_NEWS_LOGO,castNewsOffset} from './cast-news.js?v=231';
import {sameFixture,mergeFixtures} from './match-core.js?v=162';
import {officialMatchRows} from './official-scores-ui.js?v=162';
import {canonicalTeamKey,crestFor} from './team-crests.js?v=162';
import {teamShort,safeKitColor,kitTextColor,parseRoster,lineupVisibleColumns,lineupHeading,lineupBenchPage,lineupMotion,lineupEase} from './cast-match.js?v=180';
import {sponsorRotationAt} from './cast-media.js?v=183';
import {broadcastScore,matchPhaseGraphic,goalBallPose} from './broadcast-studio.js?v=217';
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
 return {...v,home:shortTeam(match?.home),away:shortTeam(match?.away),addedMinutes:Math.max(0,Math.min(30,Math.floor(Number(state.addedMinutes)||0))),time:lostAt?remoteClock(state,lostAt):remoteClock(state,now),stale:!!lostAt,goal:!lostAt&&Number(state.eventUntil)>now?state.goalText||'':'',event:!lostAt&&Number(state.eventUntil)>now?state.eventText||'':''};
}
export function clubGoalActive(state,now=Date.now(),lostAt=0){
 if(lostAt||!state?.goalText||!['home','away'].includes(state.goalSide)||Number(state.eventUntil)-2000<=now||!Number.isFinite(Number(state.eventUntil)))return false;
 return canonicalTeamKey(state.match?.[state.goalSide])==='kayalioglu';
}
export function lineupColumns(match){
 const legacySide=canonicalTeamKey(match?.away)==='kayalioglu'&&canonicalTeamKey(match?.home)!=='kayalioglu'?'away':'home';
 return ['home','away'].map(side=>({side,team:match?.[side]||'',players:parseRoster(match?.[side+'Lineup']??(side===legacySide?match?.lineup:'')).slice(0,11)}));
}
export function imageURL(value,origin){if(typeof value!=='string'||!value.trim())return '';try{const u=new URL(value,origin);return u.origin===origin&&/^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function teamCrestURL(name,explicit,origin){return imageURL(explicit,origin)||imageURL(crestFor(name),origin)}
export function sponsorOnly(state,origin,now=Date.now()){const row=sponsorRotationAt(state?.sponsorRotation,state?.sponsorRotationStartedAt,now);return state?.showSponsor?imageURL(row?.image||state.sponsorImage,origin):''}
// The browser source may feed a third-party platform: do not transmit commercial
// clips or full-screen ad cards. Sponsor acknowledgements remain bounded over the live picture.
export function outputScene(value){return ['camera','ready','lineup','half','end'].includes(value)?value:'camera'}

if(typeof document!=='undefined'&&document.getElementById('stage')){
 const q=new URLSearchParams(location.search),room=remoteRoom(location.hash),$=id=>document.getElementById(id);
 const scale=()=>{$('stage').style.transform='scale('+Math.min(innerWidth/1280,innerHeight/720)+')'};
 scale();addEventListener('resize',scale);
 let saved=[],feed={},lastFeed=0,lastSuccess=0,lastMatch=null,busy=false,first=true,state=null,lostAt=0,revision=-1,lastLineup='',lastGoal='',lineupSince=0,lastPhaseScene='';
 let pages=magazinePages(),magPage=null,magSponsor='',magSponsorName='',magImg=null,lastPaintMag=0,wasScore=false;const tvImage=new Image();tvImage.src=CAST_NEWS_LOGO;
 const imageFailures=new WeakMap();
 const setImage=(el,url,fallback='')=>{let failed=imageFailures.get(el);if(!failed){failed=new Set();imageFailures.set(el,failed)}
  const valid=[imageURL(url,location.origin),imageURL(fallback,location.origin)].find(u=>u&&!failed.has(u));
  if(!valid){el.hidden=true;return false}
  if(el.getAttribute('src')!==valid){el.onerror=()=>{failed.add(valid);el.hidden=true};el.src=valid}
  el.hidden=false;return true
 };
 function colorTeam(id,c){const el=$(id);el.style.backgroundColor=c+"db";el.style.color=readableKitText(c)}
 function hideAll(){for(const id of ['score','tv','event','scene','sponsor','lowerThird','clubGoal','phaseGraphic','castIncident','homeRed','awayRed','newsTicker','magazineOverlay','newsClock'])$(id).hidden=true;lastGoal='';lastPhaseScene=''}
 function paintScore(v,m,homeColor,awayColor,stale=false,homeCrest='',awayCrest='',redCards=null){
  $('score').hidden=false;$('home').textContent=shortTeam(m?.home);$('away').textContent=shortTeam(m?.away);$('points').textContent=v.score;$('time').textContent=v.time;const add=Number(v.addedMinutes||m?.addedMinutes)||0;$('addedTime').hidden=add<=0;$('addedTime').textContent=add>0?'+'+add:'';$('time').classList.toggle('long-time',String(v.time||'').length>6);
  $('quality').textContent=stale?'BAĞLANTI YOK':'';for(const [id,side] of [['homeRed','home'],['awayRed','away']]){const n=Math.max(0,Math.min(11,Number(redCards?.[side])||0));$(id).hidden=!n;$(id).textContent=n>1?'×'+n:''}
  colorTeam('homeTeam',kitColor(homeColor));colorTeam('awayTeam',kitColor(awayColor));
  $('home').title=m?.home||'';$('away').title=m?.away||'';
  setImage($('homeLogo'),teamCrestURL(m?.home,homeCrest,location.origin),crestFor(m?.home));setImage($('awayLogo'),teamCrestURL(m?.away,awayCrest,location.origin),crestFor(m?.away));
 }
 function renderLineup(match,state,scene){
  const holder=$('sceneLineup'),lineup=scene==='lineup';
  $('scene').classList.toggle('lineup-scene',lineup);$('sceneClubLogo').hidden=lineup;$('sceneTeams').hidden=lineup;holder.hidden=!lineup;
  if(!lineup){lastLineup='';$('sceneTitle').style.opacity='';holder.replaceChildren();return}
  const columns=lineupVisibleColumns(match),elapsed=Date.now()-(state.lineupStartedAt||lineupSince),pages=columns.map(c=>lineupBenchPage(c.bench,elapsed)),signature=JSON.stringify([columns,pages,state.homeCrest,state.awayCrest,state.homeColor,state.awayColor]);
  if(signature===lastLineup)return;lastLineup=signature;holder.replaceChildren();
  for(const [index,column] of columns.entries()){const card=document.createElement('article'),header=document.createElement('header'),img=document.createElement('img'),name=document.createElement('span'),grid=document.createElement('div'),starters=document.createElement('section'),bench=document.createElement('section');
   card.className='lineup-card lineup-'+column.side;card.style.setProperty('--kit',kitColor(state[column.side+'Color']));header.style.color=readableKitText(kitColor(state[column.side+'Color']));img.alt='';name.textContent=column.team||'Kadro';
   setImage(img,teamCrestURL(column.team,state[column.side+'Crest'],location.origin),crestFor(column.team));header.append(img,name);card.append(header);grid.className='lineup-inner';starters.className='lineup-starters';bench.className='lineup-bench';
   const group=(el,title,rows,empty)=>{const h=document.createElement('h3');h.textContent=title;el.append(h);const list=document.createElement('ol');for(const [i,player] of rows.entries()){const li=document.createElement('li');li.textContent=player;li.style.setProperty('--row-delay',i*28+'ms');list.append(li)}if(rows.length)el.append(list);else{const p=document.createElement('p');p.textContent=empty;el.append(p)}};
   group(starters,column.players.length===11?'İLK 11':column.players.length+'/11 · EKSİK KADRO',column.players,'Kadro henüz girilmedi');
   const page=pages[index];group(bench,'YEDEKLER'+(page.total>1?' '+page.page+'/'+page.total:''),page.players,'Henüz girilmedi');grid.append(starters,bench);card.append(grid);holder.append(card);
  }
 }
 function renderPhase(scene,match,state){
  const graphic=matchPhaseGraphic(scene,match),el=$('phaseGraphic');el.hidden=!graphic;
  if(!graphic){lastPhaseScene='';return false}
  if(lastPhaseScene!==scene){lastPhaseScene=scene;el.dataset.scene=scene;el.style.animation='none';void el.offsetWidth;el.style.animation=''}
  el.style.setProperty('--phase-accent',graphic.accent);$('phaseTitle').textContent=graphic.title;$('phaseCaption').textContent=graphic.caption;
  $('phaseScore').textContent=graphic.score;$('phaseScore').classList.toggle('phase-vs',graphic.ready);
  $('phaseHomeName').textContent=graphic.home;$('phaseAwayName').textContent=graphic.away;
  for(const side of ['Home','Away']){
   const key=side.toLowerCase(),c=kitColor(state[key+'Color']),team=match?.[key];
   $('phase'+side).style.setProperty('--kit',c);$('phase'+side).style.color=readableKitText(c);
   setImage($('phase'+side+'Logo'),teamCrestURL(team,state[key+'Crest'],location.origin),crestFor(team));
  }
  return true;
 }
 function paintRemote(){
  const v=remoteDisplay(state,Date.now(),lostAt);if(!v){hideAll();lastLineup='';lineupSince=0;return}
  const m=state.match,rawScene=outputScene(state.scene);if(rawScene==='lineup'){if(!lineupSince)lineupSince=state.lineupStartedAt||Date.now()}else lineupSince=0;const motion=rawScene==='lineup'?lineupMotion(state.lineupStartedAt||lineupSince,state.lineupCloseAt):null,scene=motion?.done?'camera':rawScene,sponsorURL=sponsorOnly(state,location.origin),titles={ready:'BİRAZDAN',lineup:lineupHeading(m),half:'DEVRE ARASI',end:'MAÇ SONU'};
  const layout=presentationMode({running:state.running,phase:state.phase,scene,magazine:state.magazineEnabled!==false,score:state.score});const panel=layout.panel&&!lostAt; $('magazineOverlay').hidden=!panel;
  const phaseVisible=!panel&&state.magazineEnabled!==false&&renderPhase(scene,m,state);if(panel||state.magazineEnabled===false)$('phaseGraphic').hidden=true;$('scene').hidden=panel||phaseVisible||!titles[scene]||(state.magazineEnabled===false&&scene!=='lineup');$('sceneTitle').textContent=titles[scene]||'';$('sceneTeams').textContent=m?m.home+' – '+m.away:'';
  renderLineup(m,state,scene);if(motion&&!motion.done)paintLineupMotion(motion);
  paintScore(v,m,state.homeColor,state.awayColor,v.stale,state.homeCrest,state.awayCrest,state.redCards);$('points').style.backgroundColor=state.graphic==='light'?'#f5f5f5db':'#3d174fdb';$('points').style.color=state.graphic==='light'?'#222':'#fff';$('score').hidden=phaseVisible||!layout.score||!m;const shown=!$('score').hidden;$('score').style.transform='scale('+scoreSize(state.scoreScale)/100+')';const alpha=Math.round(scoreOpacity(state.scoreAlpha)*2.55).toString(16).padStart(2,'0');for(const [id,c] of [['homeTeam',kitColor(state.homeColor)],['awayTeam',kitColor(state.awayColor)],['points',state.graphic==='light'?'#f5f5f5':'#3d174f'],['clock','#3d174f']])$(id).style.backgroundColor=c+alpha;if(shown&&!wasScore){$('score').classList.remove('score-entrance');void $('score').offsetWidth;$('score').classList.add('score-entrance')}wasScore=shown;
  $('tv').hidden=!state.showLogo;
  const clubGoal=scene==='camera'&&clubGoalActive(state,Date.now(),lostAt),goalKey=clubGoal?[state.goalSide,state.eventUntil,state.goalText,v.score].join('|'):'';
  $('clubGoal').hidden=!clubGoal;
  if(goalKey&&goalKey!==lastGoal){$('clubGoal').style.animation='none';void $('clubGoal').offsetWidth;$('clubGoal').style.animation=''}
  lastGoal=goalKey;if(clubGoal)paintGoalBalls();$('event').classList.toggle('club-goal-event',clubGoal);

  const incident=!lostAt&&scene==='camera'&&!v.goal&&v.event&&state.eventGraphic&&['yellow','secondYellow','red','substitution'].includes(state.eventGraphic.kind)?state.eventGraphic:null;
  $('castIncident').hidden=!incident;if(incident){const sub=incident.kind==='substitution';$('incidentTeam').textContent=shortTeam(m?.[incident.side]);$('incidentFirstIcon').className='cast-incident-icon '+(sub?'cast-incident-in':incident.kind==='yellow'?'cast-incident-yellow':incident.kind==='red'?'cast-incident-red':'cast-incident-second-yellow');$('incidentFirstName').textContent=sub?incident.incoming||'Giren oyuncu':incident.player||'Oyuncu henüz belli değil';$('incidentSecond').hidden=!sub;$('incidentSecondIcon').className='cast-incident-icon cast-incident-out';$('incidentSecondName').textContent=sub?incident.outgoing||'Çıkan oyuncu':''}
  const text=v.goal||v.event;$('event').hidden=!text||scene!=='camera'||!!incident;
  $('eventTitle').textContent=v.goal?(clubGoal?'GOOOOOL  ':'GOL!  ')+v.score:'MAÇ OLAYI';$('eventText').textContent=v.goal?(text.replace(/^GOL[! ]*·\s*/i,'')+' • '+(state.goalSide==='home'?m?.home||'':m?.away||'')):text;
  $('lowerThird').hidden=!state.lowerThird||scene!=='camera';$('lowerThird').textContent=state.lowerThird||'';
  paintSponsorRotation(sponsorURL);if(panel){magPage=magazinePage(pages,state.magazineStartedAt||state.updatedAt);updateMagazineSponsor(sponsorURL)}paintNewsTicker(scene);
 }
 let lastNewsKey='',newsCycleWidth=0;
 function paintNewsTicker(scene){
  const items=state?.newsTicker?.items||[],shown=!lostAt&&items.length>0;
  $('newsTicker').hidden=!shown;$('newsClock').hidden=!shown;if(!shown)return;
  const tag=$('newsTicker').querySelector('b');if(tag)tag.textContent=!$('magazineOverlay').hidden&&state.bulletinStartedAt?'GÜNDEM':'HABER';
  const key=JSON.stringify(items);if(key!==lastNewsKey||!newsCycleWidth){
   const track=$('newsTrack'),cycle=document.createElement('div');cycle.className='cast-news-cycle';
   for(const item of items){const span=document.createElement('span');span.textContent=item;const logo=document.createElement('img');logo.src=CAST_NEWS_LOGO;logo.alt='Kayalıoğluspor TV';cycle.append(span,logo)}
   track.replaceChildren(cycle);newsCycleWidth=cycle.offsetWidth;
   const copies=Math.min(20,Math.ceil(975/Math.max(1,newsCycleWidth))+2);
   for(let i=1;i<copies;i++)track.append(cycle.cloneNode(true));
   lastNewsKey=key;
  }
  animateNewsTicker();
 }
 function animateNewsTicker(){if(!$('newsTicker').hidden&&newsCycleWidth>0)$('newsTrack').style.transform='translateX('+(-castNewsOffset(state.newsTicker.startedAt,newsCycleWidth))+'px)'}
 function updateMagazineSponsor(url,now=Date.now()){const row=state?.showcaseEnabled?showcaseSlot(state.showcaseImages,state.showcaseStartedAt,now)?.row:sponsorRotationAt(state?.sponsorRotation,state?.sponsorRotationStartedAt,now);if(state?.showcaseEnabled)url=state.showSponsor?imageURL(row?.image,location.origin):'';magSponsorName=row?.name||state?.sponsorName||'';if(magSponsor===url)return;magSponsor=url;magImg=null;if(url){const im=new Image();im.onload=()=>{if(magSponsor===url)magImg=im};im.src=url}}
 let lastSponsorURL='';
 function paintSponsorRotation(url=sponsorOnly(state,location.origin)){
  const visible=!lostAt&&!!url&&!state?.running&&$('magazineOverlay').hidden;if(url!==lastSponsorURL){lastSponsorURL=url;if(visible)setImage($('sponsorLogo'),url)}
  $('sponsor').classList.toggle('sponsor-halftime',visible&&outputScene(state?.scene)==='half');$('sponsor').hidden=!visible;$('tv').hidden=!$('magazineOverlay').hidden||!(state?.showLogo||visible);$('tv').classList.remove('sponsor-visible');
 }
 function paintLineupMotion(motion){
  const a=lineupEase(motion.animationMs/420),title=$('sceneTitle');
  title.style.opacity=String(a);
  for(const card of $('sceneLineup').querySelectorAll('.lineup-card')){
   const sign=card.classList.contains('lineup-away')?1:-1;
   card.style.opacity=String(a);card.style.transform='translateX('+Math.round(sign*(1-a)*85)+'px)';
   for(const [i,row] of [...card.querySelectorAll('.lineup-starters li')].entries())row.style.opacity=String(lineupEase((motion.animationMs-100-i*32)/380));
   for(const [i,row] of [...card.querySelectorAll('.lineup-bench li')].entries())row.style.opacity=String(lineupEase((motion.animationMs-220-i*23)/380));
  }
 }
 function paintGoalBalls(){
  const elapsed=7000-Math.max(0,Number(state?.eventUntil||0)-Date.now());
  [...$('clubGoal').querySelectorAll('.cast-goal-ball')].forEach((ball,i)=>{const p=goalBallPose(elapsed,i);ball.style.opacity=String(p.opacity);ball.style.transform='translateY('+p.y*.72+'px) rotate('+p.rotation+'rad) scale('+p.scale+')'});
 }
 function animateRemoteLineup(){
  if(state&&!$('clubGoal').hidden){if(clubGoalActive(state,Date.now(),lostAt))paintGoalBalls();else paintRemote()}

  if(state&&!lostAt&&(state.sponsorRotation?.length||state.showcaseEnabled)){const url=sponsorOnly(state,location.origin);if(url!==lastSponsorURL)paintSponsorRotation(url);if(!$('magazineOverlay').hidden)updateMagazineSponsor(url)}
  if(state?.scene==='lineup'&&lineupSince&&!$('scene').hidden){
   const motion=lineupMotion(state.lineupStartedAt||lineupSince,state.lineupCloseAt);
   if(motion.done)paintRemote();else paintLineupMotion(motion);
  }
  const now=Date.now();if(state&&!$('magazineOverlay').hidden&&now-lastPaintMag>=100){lastPaintMag=now;const c=$('magazineOverlay').getContext('2d');c.clearRect(0,0,1280,720);drawMagazine(c,{overlay:true,logo:tvImage,sponsor:state.magazineSponsors!==false&&state.showSponsor?magImg:null,sponsorName:magSponsorName,match:state.match,phase:presentationMode({running:state.running,phase:state.phase,scene:state.scene}).phase,page:magazinePage(pages,state.magazineStartedAt||state.updatedAt,now),now,startedAt:state.magazineStartedAt||state.updatedAt,caption:state.magazineCaption,title:state.magazineTitle,showLogo:state.showLogo,news:!!state.newsTicker?.items?.length,pages,tvStats:!!state.bulletinStartedAt})}if(!$('newsClock').hidden)$('newsClock').textContent=turkeyClock(now)+' TSİ';animateNewsTicker();requestAnimationFrame(animateRemoteLineup);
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
 const draw=(m,stale=false)=>{$('clubGoal').hidden=true;if(!m||m.status!=='live'){$('score').hidden=true;return}const c=n=>canonicalTeamKey(n)==='kayalioglu'?'#b21131':'#3d174f';paintScore(broadcastScore(m),m,c(m.home),c(m.away),stale)};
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
 if(room){hideAll();fetch('/api/cast-leagues').then(r=>r.ok?r.json():null).then(d=>{if(d?.groups?.length===9)pages=magazinePages(d)}).catch(()=>{});requestAnimationFrame(animateRemoteLineup);updateRemote();setInterval(updateRemote,3000);setInterval(paintRemote,1000)}else{update();setInterval(update,15000)}
}
