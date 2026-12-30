import {createTvRemotePanel} from './cast-tv-remote.js?v=233';
import {createTvQueue,loadTvAsset,createTvStandby,stageTvFeature,createTvStallGuard} from './tv-continuous.js?v=230';
import {fetchHourlyFeed} from './tv-hourly-feed.js?v=230';
import {TV_LIBRARY,TV_PROGRAM_SOURCES} from './tv-program-library.js?v=224';
import {HEADLINES,initialNewsTicker} from './tv-schedule.js?v=224';
import {CAST_BULLETIN_URL,bulletinAllowed,createCastBulletin} from './cast-bulletin.js?v=230';
import {showcaseSlot,showcasePlaylist} from './cast-showcase.js?v=217';
import {defaultMagazineData,magazinePages,magazinePage,presentationMode,scoreSize,scoreOpacity,drawMagazine,drawMagazineClock} from './cast-magazine.js?v=234';
import {parseCastNews,castNewsState,drawCastNews} from './cast-news.js?v=231';
import {sourceGeometry,probeCast4KCodecs,probeCast4KCamera,benchmarkCastVideo,CAST_TRANSPORT_LIMIT} from './cast-device.js?v=211';
import {CAST_VOICE_DEFAULT,normalizeCastVoice,castVoiceEnabled,castRoomVoice} from './cast-voice.js?v=211';
import {mergeCastChanges,hybridJoinSeed,CAST_EVENT_KEYS,CAST_DESK_KEYS,castDeskKey} from './cast-hybrid.js?v=219';
import {createCastYouTubeControl} from './cast-youtube.js?v=236';
import {createCastZoomControl,cameraZoomPresets,createLatestZoom,bindCastZoomSlider} from './cast-zoom.js?v=211';
import {drawCastQr,scanCastQrFrame,castPairingTarget,castPairingPayload} from './cast-qr.js?v=171';
import {createCastMultiPeer} from './cast-peer.js?v=219';
import {createCastReplay,createEventReplayPanel,IMPORTANT_CAST_EVENTS,INSTANT_REPLAY_MS,replayWindow} from './cast-replay.js?v=192';
import {CAST_CAMERA_SLOTS,cameraSlot,selectProgramCamera,sourceReady,drawCleanCamera} from './cast-program.js?v=162';
import {readEsamePhoto,readFullEsamePhoto,normalizeKnownEsame} from './cast-lineup-ocr.js?v=178';
import {castOverlayURL,makeLocalClip,youtubeVideoID} from './cast-tools.js?v=162';
import {FootballBroadcastControl} from './broadcast-control.js?v=191';
import {PRIVACY_OPTIONS,privacyMode,safeCastCrest,prepareArchiveSponsor,prepareCastSponsor,prepareSponsorImage,sponsorRotationAt} from './cast-media.js?v=183';
import {CAST_EVENTS,safeKitColor,kitTextColor,teamShort,clubSide,parseRoster,playerName,rosterForMatch,substituteRoster,roomCode,mergeRosterPool,rosterIdentity,lineupVisibleColumns,lineupHeading,lineupBenchPage,lineupMotion,lineupEase} from './cast-match.js?v=180';
// Program preview and authenticated cameras; explicit YouTube control encodes the composed program.
export function broadcastScore(match,now=Date.now()){
 const score=v=>v===null||v===undefined||v===''?'–':Number.isInteger(Number(v))&&Number(v)>=0?String(v):'–';
 if(!match)return {home:'EV SAHİBİ',away:'DEPLASMAN',score:'–  :  –',time:'MAÇ SEÇİN'};
 const status=match.status==='finished'?'MAÇ SONU':match.status==='scheduled'?'MAÇ ÖNCESİ':String(match.minute||'CANLI');
 return {home:String(match.home||'Ev sahibi'),away:String(match.away||'Deplasman'),score:score(match.homeScore)+'  :  '+score(match.awayScore),time:status,addedMinutes:Math.max(0,Math.min(30,Math.floor(Number(match.addedMinutes)||0)))};
}
export function localCameraConstraints(quality='720'){
 const high=quality==='1080'||quality==='1080-60',fps=quality.endsWith('-60')?60:30;return {video:{facingMode:{ideal:'environment'},width:{ideal:high?1920:1280},height:{ideal:high?1080:720},frameRate:{ideal:fps,max:fps}},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}};
}
// Mobile studio opens as a dedicated landscape workspace. No other page rotates.
export function studioLayout(state, action){
 const next={...state};
 if(action.type==='enter'){next.phone=!!action.phone;next.landscape=!!action.landscape;next.full=next.phone||next.landscape}
 if(action.type==='orientation'){next.landscape=!!action.landscape}
 if(action.type==='toggle')next.full=!next.full;
 next.rotated=!!(next.full&&next.phone&&!next.landscape);
 return next;
}
export function stopMedia(stream){for(const track of stream?.getTracks?.()||[])track.stop()}
const node=(doc,tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function button(doc,text,act,cls='outline'){const b=node(doc,'button',cls,text);b.type='button';b.addEventListener('click',act);return b}
function label(doc,text,child){const e=node(doc,'label','field',text);e.append(child);return e}
export function castDialogOpen(dialog){return !!(dialog?.open||dialog?.hasAttribute?.('open'))}
function option(doc,value,text){const o=node(doc,'option','',text);o.value=value;return o}
function naturalImage(url,ImageClass,origin){
 return new Promise(resolve=>{try{if(!url)return resolve(null);const u=new URL(url,origin);if(u.origin!==origin||!['http:','https:'].includes(u.protocol))return resolve(null);const i=new ImageClass();i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src=u.href}catch{resolve(null)}});
}
function contain(ctx,img,x,y,w,h){if(!img)return;const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)return;const ratio=Math.min(w/iw,h/ih);ctx.drawImage(img,x+(w-iw*ratio)/2,y+(h-ih*ratio)/2,iw*ratio,ih*ratio)}
function text(ctx,str,x,y,size,color='#fff',align='left',maxWidth=1000){ctx.font='800 '+size+'px system-ui, sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(str||''),x,y,maxWidth)}
// Original TV-style phase bumper, independent from the lineup and all camera controls.
export function matchPhaseGraphic(scene,match){
 const phases={ready:{title:'MAÇ ÖNCESİ',caption:'KARŞILAŞMA BAŞLAMAK ÜZERE',accent:'#ffcd27'},half:{title:'DEVRE ARASI',caption:'İLK YARI SKORU',accent:'#ffcd27'},end:{title:'MAÇ SONU',caption:'KARŞILAŞMA SONUCU',accent:'#e94b58'}};
 const phase=phases[scene];if(!phase)return null;
 const v=broadcastScore(match);
 return {...phase,home:v.home,away:v.away,score:scene==='ready'?'VS':v.score,ready:scene==='ready'};
}
export function drawMatchPhaseGraphic(ctx,graphic,{homeCrest,awayCrest,homeColor,awayColor,elapsed=2000}={}){
 if(!graphic)return;
 const enter=lineupEase(elapsed/560),teams=lineupEase((elapsed-90)/540),result=lineupEase((elapsed-250)/450),y=490+Math.round((1-enter)*90);
 const hc=safeKitColor(homeColor),ac=safeKitColor(awayColor);
 // The cards occupy only the lower quarter of the live picture.
 ctx.globalAlpha=enter;ctx.fillStyle='rgba(9,13,24,.82)';ctx.fillRect(120,y,1040,150);
 ctx.fillStyle=graphic.accent;ctx.fillRect(120,y,1040,4);ctx.fillRect(120,y+146,1040,4);
 ctx.fillStyle='rgba(16,22,38,.76)';ctx.fillRect(120,y+4,1040,38);
 ctx.fillStyle=graphic.accent;ctx.fillRect(126,y+12,8,21);text(ctx,graphic.title,146,y+23,22,'#fff','left',368);
 text(ctx,graphic.caption,1147,y+23,16,'#f1f1f1','right',420);
 // Team ribbons slide from the two sides into the score block.
 const hx=132-Math.round((1-teams)*45),ax=810+Math.round((1-teams)*45);
 ctx.globalAlpha=.80*teams;ctx.fillStyle=hc;ctx.fillRect(hx,y+54,338,81);ctx.fillStyle=ac;ctx.fillRect(ax,y+54,338,81);
 ctx.globalAlpha=teams;contain(ctx,homeCrest,hx+10,y+62,65,65);contain(ctx,awayCrest,ax+263,y+62,65,65);
 text(ctx,graphic.home,hx+(homeCrest?85:15),y+94,26,kitTextColor(hc),'left',homeCrest?243:310);
 text(ctx,graphic.away,ax+(awayCrest?253:322),y+94,26,kitTextColor(ac),'right',awayCrest?243:310);
 ctx.globalAlpha=.94*result;ctx.fillStyle='rgba(12,16,29,.93)';ctx.fillRect(480,y+54,320,81);
 ctx.globalAlpha=result;ctx.fillStyle=graphic.accent;ctx.fillRect(480,y+54,320,4);
 text(ctx,graphic.score,640,y+96,graphic.ready?36:53,'#fff','center',300);
 ctx.globalAlpha=1;
}
// One shared five-ball timeline for the program canvas and remote OBS graphics.
export function goalBallPose(elapsed,index){
 const t=Math.max(0,Number(elapsed)||0)-280-index*105;
 if(t<=0)return {opacity:0,y:18,scale:.72,rotation:0};
 const p=Math.min(1,t/850),entry=18*(1-p)-16*Math.abs(Math.sin(p*Math.PI*2))*(1-p*.55);
 const settle=t>850?-8*Math.abs(Math.sin((t-850+index*45)/850*Math.PI)):0;
 return {opacity:Math.min(1,t/130),y:entry+settle,scale:.72+.28*p,rotation:t*.004};
}
function drawGoalFootball(ctx,x,y,pose){
 if(pose.opacity<=0)return;
 ctx.save();ctx.translate(x,y+pose.y);ctx.rotate(pose.rotation);ctx.scale(pose.scale,pose.scale);ctx.globalAlpha=pose.opacity;
 ctx.fillStyle='#fdfbf4';ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#17181c';ctx.lineWidth=1.6;ctx.stroke();
 const pentagon=(cx,cy,r,angle)=>{ctx.beginPath();for(let j=0;j<5;j++){const a=angle+j*Math.PI*2/5;const px=cx+Math.cos(a)*r,py=cy+Math.sin(a)*r;if(j)ctx.lineTo(px,py);else ctx.moveTo(px,py)}ctx.closePath();ctx.fill()};
 ctx.fillStyle='#17181c';pentagon(0,0,6.5,-Math.PI/2);
 for(let j=0;j<5;j++){const a=-Math.PI/2+j*Math.PI*2/5;const x=Math.cos(a)*12,y=Math.sin(a)*12;pentagon(x,y,4,a);ctx.beginPath();ctx.moveTo(Math.cos(a)*6,Math.sin(a)*6);ctx.lineTo(x*.75,y*.75);ctx.stroke()}
 ctx.restore();
}
function drawEventArrow(ctx,x,y,inward){ctx.save();ctx.translate(x,y);if(!inward)ctx.scale(-1,1);ctx.fillStyle=inward?'#40d884':'#ff445b';ctx.fillRect(-15,-4,18,8);ctx.beginPath();ctx.moveTo(2,-11);ctx.lineTo(16,0);ctx.lineTo(2,11);ctx.closePath();ctx.fill();ctx.restore()}
export function drawBroadcastFrame(canvas,{video,match,logo,sponsor,scene='camera',score=true,showSponsor=true,showLogo=true,sponsorName='',test=true,goal='',homeCrest=null,awayCrest=null,eventBanner='',eventGraphic=null,redCards=null,lowerThird='',newsTicker=null,newsNow=Date.now(),graphic='classic',homeColor='#a91c37',awayColor='#efc523',goalText='',adMode='',adVideo=null,goalRemaining=0,previewLabel='',replayFrame=null,replayKind='position',lineupElapsed=2000,lineupAnimationMs=lineupElapsed,phaseElapsed=2000,clockRunning=null,clockPhase='ready',magazineEnabled=true,magazineSponsors=true,showcase=null,bulletin=null,tvStats=false,magazineCaption='',magazineTitle='',magazinePagesData=[],magazineStartedAt=0,scoreScale=100,scoreAlpha=70,scoreElapsed=1000}={}){
 const ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height,s=w/1280;ctx.save();ctx.scale(s,s);ctx.fillStyle='#15171a';ctx.fillRect(0,0,1280,720);
 // Traditional ad breaks are confined to the local rehearsal. Never sent to the room.
 if(adMode){
  if(adMode==='media'&&adVideo?.readyState>=2&&adVideo.videoWidth){const f=Math.min(1280/adVideo.videoWidth,720/adVideo.videoHeight),vw=adVideo.videoWidth*f,vh=adVideo.videoHeight*f;ctx.drawImage(adVideo,(1280-vw)/2,(720-vh)/2,vw,vh)}
  else if(adMode==='media'&&sponsor){contain(ctx,sponsor,100,100,1080,510)}
  else{text(ctx,'REKLAMLAR',640,315,64,'#fff','center');text(ctx,adMode==='out'?'YAYINA DÖNÜYORUZ':'REKLAM ARASI',640,395,25,'#ffcd27','center')}
  ctx.globalAlpha=.45;contain(ctx,logo,1170,24,76,76);ctx.globalAlpha=1;
  ctx.fillStyle='#17191d';ctx.fillRect(32,28,150,39);text(ctx,'REKLAM',107,48,23,'#fff','center',140);
  ctx.fillStyle='#611022';ctx.fillRect(32,632,265,30);text(ctx,'DENEME • YAYIN YOK',45,647,19,'#fff');if(clockRunning!==null&&drawCastNews(ctx,newsTicker,logo,newsNow,{x:0,y:672,w:1090,h:48,label:115}))drawMagazineClock(ctx,newsNow);ctx.restore();return;
 }
 const modern=clockRunning!==null,layout=modern?presentationMode({running:clockRunning,phase:clockPhase,scene,magazine:magazineEnabled,score}):null;
 if(modern){score=layout.score;if(clockRunning&&['ready','half','end','sponsor'].includes(scene))scene='camera';if(clockRunning)showSponsor=false;}
 if(layout?.panel&&!replayFrame){drawMagazine(ctx,{video,logo,sponsor:showSponsor&&magazineSponsors&&!showcase?sponsor:null,sponsorName,showcase:showSponsor&&magazineSponsors&&(!showcase?.rehearsal||test)?showcase:null,bulletin,match,phase:layout.phase,page:magazinePage(magazinePagesData,magazineStartedAt,newsNow),now:newsNow,startedAt:magazineStartedAt,caption:magazineCaption,title:magazineTitle,showLogo,test,news:!!newsTicker?.items?.length,pages:magazinePagesData,tvStats});drawCastNews(ctx,newsTicker,logo,newsNow,{x:0,y:672,w:1090,h:48,label:115,tag:tvStats||bulletin?.media?'GÜNDEM':'HABER'});ctx.restore();return;}
 if(replayFrame){scene='camera';goal='';eventBanner='';eventGraphic=null;lowerThird=''}
 if(scene==='sponsor')scene='camera';
 if(modern&&!magazineEnabled&&['ready','half','end'].includes(scene))scene='camera';
 const phaseGraphic=matchPhaseGraphic(scene,match);
 if(replayFrame){const rw=replayFrame.width,rh=replayFrame.height,f=Math.min(1280/rw,720/rh);if(rw&&rh)ctx.drawImage(replayFrame,(1280-rw*f)/2,(720-rh*f)/2,rw*f,rh*f)}
 else if((scene==='camera'||scene==='lineup'||phaseGraphic)&&video?.readyState>=2&&video.videoWidth&&video.videoHeight){const f=Math.min(1280/video.videoWidth,720/video.videoHeight),vw=video.videoWidth*f,vh=video.videoHeight*f;ctx.drawImage(video,(1280-vw)/2,(720-vh)/2,vw,vh)}
 else if(scene==='lineup'||phaseGraphic){text(ctx,previewLabel||'KAMERA BEKLENİYOR',640,360,30,'#d8dbe4','center')}

 else{ctx.fillStyle='#631023';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#eec527';ctx.fillRect(0,0,1280,9);ctx.fillRect(0,711,1280,9);contain(ctx,logo,530,104,220,150);text(ctx,scene==='half'?'DEVRE ARASI':scene==='end'?'MAÇ SONU':scene==='ready'?'BİRAZDAN':(previewLabel||'KAMERA ÖNİZLEMESİ'),640,310,54,'#ffcd27','center',1100);text(ctx,match?match.home+'  –  '+match.away:'Maç seçin',640,385,34,'#fff','center',1120)}
 if(scene==='lineup'){
  const ease=lineupEase;
  const cols=lineupVisibleColumns(match),heading=lineupHeading(match),base=ease(lineupAnimationMs/420);
  // Live pixels remain visible through translucent graphics and the open center.
  ctx.globalAlpha=base;ctx.fillStyle='rgba(14,17,25,.82)';ctx.fillRect(480,32,320,46);ctx.fillStyle='#ffcd27';ctx.fillRect(480,32,5,46);
  text(ctx,heading,640,55,26,'#fff','center',290);
  for(const c of cols){
   const away=c.side==='away',color=safeKitColor(away?awayColor:homeColor),crest=away?awayCrest:homeCrest;
   const x=(away?708:32)+(away?1:-1)*Math.round((1-base)*85),y=126,width=540;
   ctx.globalAlpha=base;ctx.fillStyle='rgba(12,15,23,.74)';ctx.fillRect(x,y,width,500);ctx.fillStyle=color;ctx.fillRect(x,y,width,54);
   ctx.fillStyle='#ffcd27';ctx.fillRect(x,y,5,54);contain(ctx,crest,x+10,y+5,44,44);text(ctx,c.team||(away?'DEPLASMAN':'EV SAHİBİ'),x+67,y+27,25,kitTextColor(color),'left',460);
   const left=x+12,right=x+328,top=y+80;ctx.fillStyle='rgba(255,255,255,.15)';ctx.fillRect(x+318,y+64,1,421);
   text(ctx,c.players.length===11?'İLK 11':c.players.length+'/11 · EKSİK KADRO',left,y+68,17,'#ffda4b','left',302);
   if(!c.players.length)text(ctx,'Onaylı ilk 11 henüz girilmedi',left,top+27,18,'#fff','left',300);
   c.players.forEach((row,i)=>{const a=ease((lineupAnimationMs-100-i*32)/380);ctx.globalAlpha=.66*a;ctx.fillStyle=i%2?'#1e2534':'#293246';ctx.fillRect(left,top+i*36,302,32);ctx.globalAlpha=a;text(ctx,row,left+7,top+16+i*36,21,'#fff','left',288)});
   const page=lineupBenchPage(c.bench,lineupElapsed);ctx.globalAlpha=base;text(ctx,'YEDEKLER'+(page.total>1?' '+page.page+'/'+page.total:''),right,y+68,16,'#ffda4b','left',200);
   if(!c.bench.length)text(ctx,'Henüz girilmedi',right,top+14,15,'#e6e8eb','left',200);
   page.players.forEach((row,i)=>{const a=ease((lineupAnimationMs-220-i*23)/380);ctx.globalAlpha=.58*a;ctx.fillStyle=i%2?'#17202d':'#283345';ctx.fillRect(right,top+i*25,200,22);ctx.globalAlpha=a;text(ctx,row,right+5,top+11+i*25,15.5,'#fff','left',190)});
   ctx.globalAlpha=1;
  }
  ctx.globalAlpha=1;
 }
 if(phaseGraphic)drawMatchPhaseGraphic(ctx,phaseGraphic,{homeCrest,awayCrest,homeColor,awayColor,elapsed:phaseElapsed});
 if(modern&&score&&!phaseGraphic){ctx.save();const percent=scoreSize(scoreScale)/100;ctx.translate(32-32*percent,28-28*percent-Math.max(0,1-scoreElapsed/500)*110);ctx.scale(percent,percent)}
 if(score&&!phaseGraphic){
  const v=broadcastScore(match),hc=safeKitColor(homeColor),ac=safeKitColor(awayColor),purple=graphic==='light'?'#f5f5f5':'#39144c',ink=graphic==='light'?'#222':'#fff';
  ctx.globalAlpha=modern?scoreOpacity(scoreAlpha)/100:.86;ctx.fillStyle=hc;ctx.fillRect(32,28,135,48);ctx.fillStyle=purple;ctx.fillRect(167,28,132,48);ctx.fillStyle=ac;ctx.fillRect(299,28,135,48);ctx.globalAlpha=1;if(modern){ctx.fillStyle='#ffce27';ctx.fillRect(167,28,132,3);ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(32,75,402,1)}
  contain(ctx,homeCrest,38,32,40,40);text(ctx,teamShort(v.home),homeCrest?121:99,52,25,kitTextColor(hc),'center',homeCrest?78:126);text(ctx,v.score,233,52,30,ink,'center',125);text(ctx,teamShort(v.away),awayCrest?342:366,52,25,kitTextColor(ac),'center',awayCrest?78:126);contain(ctx,awayCrest,388,32,40,40);
  ctx.globalAlpha=modern?scoreOpacity(scoreAlpha)/100:.86;ctx.fillStyle='#39144c';ctx.fillRect(167,76,132,30);ctx.globalAlpha=1;text(ctx,v.time,233,91,17,'#fff','center',128);if(v.addedMinutes){ctx.fillStyle='#ffcd27';ctx.fillRect(299,76,55,30);text(ctx,'+'+v.addedMinutes,326,91,17,'#24132a','center',50)}
 }
 if(score&&!phaseGraphic){for(const [side,x] of [['home',99],['away',366]]){const count=Math.max(0,Math.min(11,Number(redCards?.[side])||0));if(count){ctx.fillStyle='#ef3048';ctx.fillRect(x-7,8,14,17);if(count>1)text(ctx,'×'+count,x+13,16,12,'#fff','left',40)}}}
 if(score&&goal&&clubSide(match?.[goal])&&goalRemaining>2000&&goalRemaining<=7000&&scene==='camera'){
  const elapsed=7000-goalRemaining,progress=Math.min(1,elapsed/420),width=402*progress;
  ctx.fillStyle='#b20d2e';ctx.fillRect(32,28,width,78);
  if(progress>.55){ctx.fillStyle='#ffce22';ctx.fillRect(32,28,width,7);ctx.fillRect(32,99,width,7)}
  if(progress>=1){text(ctx,'G',67,65,36,'#ffce22','center',46);text(ctx,'L',399,65,36,'#ffce22','center',46);for(let i=0;i<5;i++)drawGoalFootball(ctx,125+i*54,65,goalBallPose(elapsed,i))}
 }
 if(modern&&score&&!phaseGraphic)ctx.restore();
 if(showLogo||(showSponsor&&sponsor)){ctx.globalAlpha=1;contain(ctx,logo,1170,24,76,76)}
 if(showSponsor&&sponsor){
  // The halftime sponsor acknowledgement is bounded and transparent: the
  // camera and phase score remain visible. Live play keeps the corner logo.
  if(scene==='half'){
   ctx.fillStyle='rgba(18,21,30,.78)';ctx.fillRect(536,240,208,28);
   text(ctx,'YAYIN SPONSORUMUZ',640,254,15,'#fff','center',198);
   contain(ctx,sponsor,445,274,390,172);
  }else contain(ctx,sponsor,1050,648,198,64);
 }
 if(modern&&score){ctx.save();ctx.translate(0,Math.max(0,(scoreSize(scoreScale)/100-1)*78))}
 if(goal&&scene==='camera'){
  const gc=goal==='home'?safeKitColor(homeColor):safeKitColor(awayColor);
  ctx.fillStyle=gc;ctx.fillRect(32,116,402,42);text(ctx,goalText||('GOL! · '+(goal==='home'?match?.home:match?.away)),47,137,23,kitTextColor(gc),'left',372);
  ctx.fillStyle='#39144c';ctx.fillRect(32,158,402,39);text(ctx,broadcastScore(match).score+'  •  '+(goal==='home'?match?.home:match?.away),47,177,21,'#fff','left',372);
 }
 if(eventBanner&&scene==='camera'&&!goal){
  if(eventGraphic&&['yellow','secondYellow','red','substitution'].includes(eventGraphic.kind)){
   const g=eventGraphic,team=teamShort(match?.[g.side]);ctx.fillStyle='rgba(12,17,26,.76)';ctx.fillRect(32,116,510,g.kind==='substitution'?94:64);
   text(ctx,team,47,130,14,'#e9e9ee','left',95);
   if(g.kind==='substitution'){drawEventArrow(ctx,65,150,true);text(ctx,g.incoming||'Giren oyuncu',91,150,23,'#fff','left',438);drawEventArrow(ctx,65,184,false);text(ctx,g.outgoing||'Çıkan oyuncu',91,184,23,'#fff','left',438)}
   else{if(g.kind==='secondYellow'){ctx.fillStyle='#ffdb38';ctx.fillRect(48,142,20,30);ctx.fillStyle='#ef3048';ctx.fillRect(58,145,20,30)}else{ctx.fillStyle=g.kind==='yellow'?'#ffdb38':'#ef3048';ctx.fillRect(51,140,23,32)}text(ctx,g.player||'Oyuncu henüz belli değil',91,155,24,'#fff','left',438)}
  }else{ctx.fillStyle='rgba(57,20,76,.82)';ctx.fillRect(32,116,510,54);ctx.fillStyle='#ffcd27';ctx.fillRect(32,116,7,54);text(ctx,eventBanner,48,143,23,'#fff','left',479)}
 }
 if(modern&&score)ctx.restore();
 if(lowerThird&&scene==='camera'){ctx.fillStyle='#18191e';ctx.fillRect(32,555,766,78);ctx.fillStyle='#b3102a';ctx.fillRect(32,555,12,78);text(ctx,lowerThird,62,594,29,'#fff','left',718)}
 if(replayFrame){ctx.fillStyle='#521428';ctx.fillRect(995,116,253,45);ctx.fillStyle='#ffcd27';ctx.fillRect(995,116,6,45);text(ctx,(replayKind==='goal'?'↶ GOL TEKRARI':'↶ POZİSYON TEKRARI'),1120,139,21,'#ffcd27','center',235)}
 const newsVisible=modern?drawCastNews(ctx,newsTicker,logo,newsNow,{x:0,y:672,w:1090,h:48,label:115}):!replayFrame&&scene==='camera'&&drawCastNews(ctx,newsTicker,logo,newsNow);
 if(modern&&newsVisible)drawMagazineClock(ctx,newsNow);
 if(test){const y=modern&&newsVisible?634:newsVisible?690:656;ctx.fillStyle='#611022';ctx.fillRect(32,y,265,26);text(ctx,'DENEME • YAYIN YOK',45,y+13,16,'#fff')}
 ctx.restore();
}
export function broadcastStudioView({document:doc=globalThis.document,matches=[],getMatches=()=>matches,sponsors=[],players=[],crestFor=()=>null,videoID='',openTVSettings=()=>{},onExit=()=>{},cameraOnly=false,initialPairing='',media=navigator.mediaDevices,ImageClass=globalThis.Image,origin=location.origin}={}){
 const root=node(doc,'section','card broadcast-studio'),select=node(doc,'select',''),quality=node(doc,'select',''),sponsorSelect=node(doc,'select',''),scene=node(doc,'select','');
 let hiddenSponsors=[];try{const saved=JSON.parse(localStorage.getItem('ks-cast-hidden-sponsors')||'[]');if(Array.isArray(saved))hiddenSponsors=saved.filter(x=>typeof x==='string')}catch{};let sponsorLibrary=[...sponsors].filter(x=>!hiddenSponsors.includes(x.id)).map(x=>({...x,kind:'club',sourceId:x.id}));
 // Temporary sponsor assets are public broadcast graphics, not merchandise nor published sponsor entries.
 try{const kept=JSON.parse(sessionStorage.getItem('ks-cast-sponsors')||'[]');sponsorLibrary.push(...kept.filter(x=>x?.expiresAt>Date.now()&&!hiddenSponsors.includes(x.id)&&typeof x.image==='string'&&typeof x.name==='string').slice(0,15).map(x=>({...x,kind:'legacy'})))}catch{}
 const ordered=[...matches].sort((a,b)=>(a.status==='live'?-1:b.status==='live'?1:a.status==='scheduled'&&b.status!=='scheduled'?-1:b.status==='scheduled'&&a.status!=='scheduled'?1:String(a.date).localeCompare(String(b.date))));
 select.append(option(doc,'','Maç seç'));for(const m of ordered)select.append(option(doc,m.id,m.home+' – '+m.away+' · '+String(m.date||'').slice(0,10)));if(ordered.length)select.value=ordered[0].id;
 for(const [v,t] of [['720','720p / 30 FPS (önerilen)'],['720-60','720p / 60 FPS (spor)'],['1080','1080p / 30 FPS'],['1080-60','1080p / 60 FPS (destekleyen kamera)']])quality.append(option(doc,v,t));
 sponsorSelect.append(option(doc,'','Sponsor yok'));for(const s of sponsorLibrary)sponsorSelect.append(option(doc,s.id,s.name));
 for(const [v,t] of [['camera','Kamera'],['ready','Birazdan'],['lineup','İlk 11'],['half','Devre arası'],['sponsor','Sponsor logosu'],['end','Maç sonu']])scene.append(option(doc,v,t));
 const checkbox=(title,on=true)=>{const e=node(doc,'input');e.type='checkbox';e.checked=on;return {e,l:label(doc,title,e)}};
 const score=checkbox('Skor tabelası'),logoToggle=checkbox('TV logosu'),sponsorToggle=checkbox('Sponsor logosu');const video=node(doc,'video','broadcast-source');video.muted=true;video.autoplay=true;video.playsInline=true;video.setAttribute('playsinline','');video.setAttribute('aria-hidden','true');
 const canvas=node(doc,'canvas','broadcast-canvas');canvas.width=1280;canvas.height=720;canvas.setAttribute('aria-label','Canlı yayın prova görüntüsü');let stream=null,active=true,request=0,logo=null,sponsor=null,sponsorName='',animation=0,loaded=false,homeCrest=null,awayCrest=null,manual=true,muted=false,lastDraw=0,lastClock='',eventBanner='',eventUntil=0,eventVisual=null,goalText='',goalDeadline=0,lowerThird='',newsTicker=castNewsState([]),clip=null,clipURL='',wakeLock=null,wakePending=false;const control=new FootballBroadcastControl();
 let yt=null,ytTool=null,livePhase='idle',programProfile=null,programVolume=100,programMuted=false,headsetStream=null,headsetRequest=0;let voiceSettings=CAST_VOICE_DEFAULT;const zoom=createCastZoomControl(doc);let detachedWindow=null,detachedVideo=null,detachedNote=null,detachedAnimation=0;
 let selectedCamera=0,cameraNumber=1,lastControllerRenewal=0,cleanAttached=false,localDirectorFallback=false,publishingCamera=false,hybridRoom=false,hybridBase=null,hybridPending=null,hybridApplying=false,roomNoticePending=false,programPreviewStream=null,programPreviewCanvas=null,programPreviewAudio=null,programPreviewAudioBusy=false,lastProgramPreviewDraw=-Infinity;
 const hybridPhone=()=>hybridRoom&&role==='camera'&&publishingCamera;
 const hybridDesk=()=>hybridRoom&&role==='director';
 const captureOnly=()=>role==='camera'&&!hybridPhone();
 let facing='environment',videoEnabled=true,flipping=false,controlledCamera=1,micRequest=0,micBusy=false;
 const remoteConsent=checkbox('Reji bu kamerayı kontrol edebilir',false),audioConsent=checkbox('Mikrofon sesini rejide paylaş',false),monitorSound=checkbox('Seçili kamera sesini dinle',false);
 const cameraPeerStatus=node(doc,'p','cast-peer-status','Reji bağlantısı bekleniyor.'),cameraDevicePanel=node(doc,'div','cast-device-controls'),directorDevicePanel=node(doc,'div','cast-device-controls cast-director-devices');directorDevicePanel.hidden=true;
 const statesBySlot={},deviceRows={};
 const remoteSelect=node(doc,'select','cast-device-select');remoteSelect.setAttribute('aria-label','Kontrol edilecek kamera');
 for(const slot of CAST_CAMERA_SLOTS)remoteSelect.append(option(doc,String(slot),'Kamera '+slot));
 remoteSelect.addEventListener('change',()=>{controlledCamera=cameraSlot(remoteSelect.value);paintControlSelection()});
 function paintControlSelection(){for(const slot of CAST_CAMERA_SLOTS){if(deviceRows[slot])deviceRows[slot].root.hidden=slot!==controlledCamera}remoteSelect.value=String(controlledCamera)}
 directorDevicePanel.append(remoteSelect);
 function publishDeviceState(){if(role==='camera'){peerPreview.pushState(cameraNumber);if(hybridPhone())void refreshProgramPreviewAudio()}}
 function audioCaptureOnly(){return role==='camera'&&!publishingCamera}
 function liveMic(source){return source?.getAudioTracks?.().find(t=>t.readyState==='live')||null}
 function localMic(){return ((role!=='camera'||publishingCamera)&&liveMic(headsetStream))||liveMic(stream)}
 function readDeviceState(){const track=stream?.getVideoTracks?.()[0],audio=localMic(),z=zoom.controller.state();return {program:hybridPhone(),programLive:livePhase==='live',bulletinAudio:!!bulletinAudioTrack(),replayReady:hybridPhone()&&replay.status().ready,goalReady:hybridPhone()&&!!lastGoalClip(),replaying:hybridPhone()&&replay.status().active,remote:remoteConsent.e.checked,audio:(hybridPhone()||audioConsent.e.checked)&&!!audio&&audio.readyState==='live',video:!!track&&track.enabled===true&&track.readyState==='live',mic:!!audio&&audio.enabled===true&&audio.readyState==='live',facing:track?.getSettings?.().facingMode||facing,zoom:z.actual,min:z.range?.min,max:z.range?.max,zoomStep:z.range?.step}}
 async function flipCamera(target){
  if(flipping||deviceTestBusy||!['user','environment'].includes(target))return false;if(!stream){facing=target;paintLocalDevice();msg.textContent=(target==='user'?'Ön':'Arka')+' kamera seçildi. Kamerayı açın.';return true}
  flipping=true;const token=request,old=stream.getVideoTracks()[0];let incoming=null;
  try{
   const cfg=localCameraConstraints(quality.value).video;cfg.facingMode={exact:target};cfg.width={ideal:quality.value.startsWith('1080')?1920:1280};cfg.height={ideal:quality.value.startsWith('1080')?1080:720};
   try{incoming=await media.getUserMedia({video:cfg,audio:false})}catch(e){if(!active||token!==request)throw e;/* Never discard a working camera merely because this device lacks another lens. */if(!['NotReadableError','AbortError'].includes(e?.name))throw e;throw Error('Bu cihaz aynı anda ikinci kamera erişimine izin vermiyor. Mevcut görüntü korunuyor.')}
   if(!active||token!==request){stopMedia(incoming);return false}
   const next=incoming.getVideoTracks()[0];if(!next)throw Error('Kamera bulunamadı');next.enabled=videoEnabled;
   if(role==='camera'&&!hybridPhone()&&peerPreview.active&&!(await peerPreview.replaceVideo(cameraNumber,next)))throw Error('Reji bağlantısında lens değişmedi');
   if(!active||token!==request||!stream){stopMedia(incoming);return false}
   stream.removeTrack(old);stream.addTrack(next);old?.stop();facing=next.getSettings?.().facingMode||target;zoom.attach(stream);video.srcObject=stream;await video.play().catch(()=>{});publishDeviceState();paintLocalDevice();return true;
  }catch(e){stopMedia(incoming);msg.textContent='Ön/arka kamera değiştirilemedi; mevcut kamera korunuyor. '+(e?.name==='OverconstrainedError'||e?.name==='NotFoundError'?'Bu lens cihazda bulunmuyor.':'Kamerayı kapatıp lensi seçerek yeniden açmayı deneyin.');if(old?.readyState==='ended')closeCamera();return false}
  finally{flipping=false}
 }
 function setLocalVideo(value){const t=stream?.getVideoTracks?.()[0];if(!t||t.readyState==='ended')return false;videoEnabled=value;t.enabled=value;paintLocalDevice();publishDeviceState();return t.enabled===value}
 function setLocalMic(value){if(value&&audioCaptureOnly()&&!audioConsent.e.checked){msg.textContent='Mikrofon paylaşımı için önce izin verin.';return false}const t=localMic();if(!t)return false;muted=!value;for(const source of [stream,headsetStream])for(const audio of source?.getAudioTracks?.()||[])if(audio.readyState==='live')audio.enabled=value;paintLocalDevice();publishDeviceState();return t.enabled===value}
 // A video-only fallback must never strand the microphone button. Request sound
 // separately on an explicit tap, leaving the running video/encoder untouched.
 async function recoverMic(){
  if(micBusy||!media?.getUserMedia||hybridDesk()||(!stream&&role!=='director'))return false;
  if(audioCaptureOnly()&&!audioConsent.e.checked){msg.textContent='Rejiye ses göndermek için mikrofon paylaşımına izin verin.';return false}
  const seq=++micRequest,priorStream=stream,priorRole=role;micBusy=true;paintLocalDevice();
  let incoming;
  try{incoming=await media.getUserMedia({video:false,audio:localCameraConstraints().audio});
   if(!active||seq!==micRequest||stream!==priorStream||role!==priorRole){stopMedia(incoming);return false}
   const track=liveMic(incoming);if(!track)throw Error('Mikrofon bulunamadı.');
   if(priorStream&&priorRole!=='director'){for(const old of priorStream.getAudioTracks()){priorStream.removeTrack(old);old.stop()}priorStream.addTrack(track)}
   else{stopMedia(headsetStream);headsetStream=incoming}
   setLocalMic(true);if(!audioCaptureOnly()&&programMuted){programMuted=false;paintProgramVolume();schedulePublish()}
   headsetStatus.textContent=(track.label||'Mikrofon')+' · Yayın mikrofonu bağlı.';
   msg.textContent='Mikrofon bağlandı, görüntü kesilmeden devam ediyor.';
   if(audioCaptureOnly()&&room)await connectPreview();else if(hybridPhone())await refreshProgramPreviewAudio();
   return true;
  }catch(e){if(seq===micRequest){msg.textContent='Mikrofon açılamadı. Tarayıcı mikrofon iznini ve seçili ses girişini kontrol edin.';headsetStatus.textContent=msg.textContent}return false}
  finally{if(seq===micRequest){micBusy=false;paintLocalDevice();paintHeadset();publishDeviceState()}}
 }
 function programMic(){if(audioCaptureOnly())return null;const headset=liveMic(headsetStream);if(headset)return headset;const remote=role==='director'?directorVideos[selectedCamera]?.srcObject:null;if(remote){if(statesBySlot[selectedCamera]?.audio!==true)return null;return liveMic(remote)}return role!=='director'||localDirectorFallback?liveMic(stream):null}
 function micButtonState(){
  if(hybridDesk()){const p=statesBySlot[1];return {available:true,off:programMuted||p?.mic!==true,missing:!p?.audio}}
  if(role==='director'){const t=programMic();return {available:!!t||!!media?.getUserMedia,off:programMuted||!t?.enabled||(t!==localMic()&&statesBySlot[selectedCamera]?.mic===false),missing:!t}}
  const t=localMic();return {available:!micBusy&&!!stream,off:!t?.enabled||(!audioCaptureOnly()&&programMuted),missing:!t}
 }
 function toggleProgramMute(value){programMuted=value;paintProgramVolume();paintLocalDevice();schedulePublish()}
 function toggleMic(){
  const state=micButtonState();if(!state.available)return;if(audioCaptureOnly()&&!audioConsent.e.checked){msg.textContent='Rejiye ses göndermek için önce mikrofon paylaşımına izin verin.';if(previewFull)setPreviewFull(false);audioConsent.e.focus();return}
  if(hybridDesk()){if(state.off){toggleProgramMute(false);if(statesBySlot[1]?.remote&&statesBySlot[1]?.mic!==true)deviceCommand(1,{type:'mic',value:true});else if(state.missing)msg.textContent='Telefonun mikrofonunu açın. Yayın sesi açık.'}else toggleProgramMute(true);return}
  if(role==='director'){if(state.missing){void recoverMic();return}if(state.off){const t=programMic();if(t===localMic())setLocalMic(true);else if(statesBySlot[selectedCamera]?.remote&&statesBySlot[selectedCamera]?.mic===false)deviceCommand(selectedCamera,{type:'mic',value:true});toggleProgramMute(false)}else toggleProgramMute(true);return}
  if(state.missing){void recoverMic();return}
  if(state.off){setLocalMic(true);if(!audioCaptureOnly()&&programMuted)toggleProgramMute(false)}else setLocalMic(false)
 }
 async function remoteDeviceCommand(command){if(!remoteConsent.e.checked||role!=='camera'||!stream)return false;if(command.type==='program'&&hybridPhone()){if(['qualityAuto','qualitySmooth','qualityBalanced','qualityHigh'].includes(command.value))return yt?.setLiveQuality?.(({qualityAuto:'auto',qualitySmooth:'smooth',qualityBalanced:'balanced',qualityHigh:'high'})[command.value])===true;if(command.value==='live'){returnLive.click();return true}const b=command.value==='replay'?replayButton:goalReplayButton;if(b.disabled)return false;b.click();return true}if(command.type==='video')return setLocalVideo(command.value);if(command.type==='mic'){if(!hybridPhone()&&!audioConsent.e.checked)return false;if(command.value&&hybridPhone()&&!localMic())return recoverMic();return setLocalMic(command.value)}if(command.type==='flip')return flipCamera(command.value);if(command.type==='zoom'){const ok=await zoom.controller.request(command.value);publishDeviceState();return ok}return false}
 const flipBtn=button(doc,'Ön/arka kamera',()=>void flipCamera(facing==='environment'?'user':'environment')),videoToggle=button(doc,'Görüntüyü kapat',()=>setLocalVideo(!videoEnabled));
 function paintLocalDevice(){videoToggle.textContent=videoEnabled?'Görüntüyü kapat':'Görüntüyü aç';flipBtn.textContent=facing==='environment'?'Ön kameraya geç':'Arka kameraya geç';const mic=micButtonState();mute.textContent=micBusy?'🎙 Bağlanıyor…':mic.off||mic.missing?'🎙 Mikrofonu aç':'🎙 Mikrofonu kapat';mute.setAttribute('aria-pressed',String(mic.off||mic.missing));flipBtn.disabled=flipping;videoToggle.disabled=!stream;cameraRetry.disabled=!stream||role!=='camera';mute.disabled=!mic.available||micBusy}
 function syncAudioMonitor(){for(const slot of CAST_CAMERA_SLOTS){const v=directorVideos[slot],st=statesBySlot[slot];if(!v)continue;const listen=role==='director'&&monitorSound.e.checked&&slot===selectedCamera&&(st?.mic===true||hybridDesk()&&st?.bulletinAudio===true)&&!replay.status().active&&(hybridDesk()?(!programMuted&&programVolume>0&&!st.replaying):st?.video!==false);v.muted=!listen;v.volume=hybridDesk()?programVolume/100:1;if(listen&&v.paused)void v.play().catch(()=>{})}}
 monitorSound.e.addEventListener('change',()=>{syncAudioMonitor();if(!monitorSound.e.checked)return;const slot=hybridDesk()?1:selectedCamera;if(!slot||!statesBySlot[slot]?.mic&&!statesBySlot[slot]?.bulletinAudio){msg.textContent='Telefonun mikrofonu açıldığında reji sesi de duyulacak.';return}const v=directorVideos[slot];if(v)void v.play().catch(()=>{msg.textContent='Ses için seçili kamera önizlemesine tekrar dokunun.'})});
 function remoteZoomState(slot){const st=statesBySlot[slot],r=st?.remote&&Number.isFinite(st.min)&&Number.isFinite(st.max)&&st.max>st.min?{min:st.min,max:st.max,step:st.zoomStep||null}:null;return {slot,range:r,actual:st?.zoom??null,scope:r?'remote-'+slot+'-'+st.facing:null,busy:deviceRows[slot]?.zoomDispatch?.busy||false,target:deviceRows[slot]?.zoomDispatch?.target??null}}
 function deviceCommand(slot,command){
  if(command.type==='zoom'){const z=remoteZoomState(slot);if(!z.range||!Number.isFinite(command.value))return Promise.resolve(false);return deviceRows[slot].zoomDispatch.request(Math.max(z.range.min,Math.min(z.range.max,command.value)))}
  if(!peerPreview.command(slot,command)){msg.textContent='Kamera '+slot+' kontrol kanalı veya izni henüz hazır değil.';return}deviceRows[slot].status.textContent='Komut gönderildi; kameranın onayı bekleniyor.'
 }
 function paintRemoteDevice(state,ack,slot){
  const row=deviceRows[slot];if(!row)return;const prior=statesBySlot[slot];if(!ack&&JSON.stringify(prior)===JSON.stringify(state))return;
  if(!state?.remote||prior?.facing!==state.facing)row.zoomDispatch.cancel();
  statesBySlot[slot]=state;Promise.resolve().then(()=>{if(active&&role==='director'){paintCameraTiles();syncAudioMonitor();paintLocalDevice();if(hybridDesk())paintReplay(replay.status())}});
  const enabled=!!state?.remote;row.status.textContent=state?(enabled?'İzinli':'İzin yok')+' · '+(state.facing==='user'?'Ön':'Arka')+' · '+(state.video?'Video açık':'Video kapalı')+' · '+(state.mic?'Ses açık':'Ses kapalı'):'K'+slot+' · Bekleniyor';if(ack)row.status.textContent+=' · '+(ack.ok?'Onaylandı':'Uygulanamadı');
  row.flip.disabled=!enabled;row.video.disabled=!enabled;row.mic.disabled=!enabled||(!state?.audio&&!hybridDesk());row.zoomBinding.paint();const z=remoteZoomState(slot),r=z.range;
  row.minus.disabled=!r||z.actual==null||z.actual<=r.min;row.plus.disabled=!r||z.actual==null||z.actual>=r.max;row.one.disabled=!r||r.min>1||r.max<1;
  row.zoomValue.textContent=z.actual==null?'—':Number(z.actual.toFixed(2))+'×';row.video.textContent=state?.video?'Video kapat':'Video aç';row.mic.textContent=state?.mic?'Mikrofon kapat':'Mikrofon aç'
 }
 for(const slot of CAST_CAMERA_SLOTS){
  const row=node(doc,'section','cast-device-row'),status=node(doc,'p','cast-peer-status','K'+slot+' · Bekleniyor'),flip=button(doc,'Ön/arka',()=>deviceCommand(slot,{type:'flip',value:statesBySlot[slot]?.facing==='user'?'environment':'user'})),vid=button(doc,'Video aç/kapat',()=>deviceCommand(slot,{type:'video',value:!statesBySlot[slot]?.video})),mic=button(doc,'Mikrofon aç/kapat',()=>deviceCommand(slot,{type:'mic',value:!statesBySlot[slot]?.mic})),range=node(doc,'input','cast-zoom-range'),zoomValue=node(doc,'span','','—');
  range.type='range';range.min='.5';range.max='20';range.step='any';range.setAttribute('aria-label','Kamera '+slot+' zoom');
  const zoomDispatch=createLatestZoom(async value=>{if(!statesBySlot[slot]?.remote)return false;status.textContent='Zoom komutu gönderildi; kamera onayı bekleniyor.';const ok=await peerPreview.commandWithAck(slot,{type:'zoom',value});if(!ok&&active)status.textContent='Kamera zoom isteğini doğrulamadı; gerçek değer korunuyor.';return ok});
  const zoomBinding=bindCastZoomSlider(range,{getState:()=>remoteZoomState(slot),request:value=>deviceCommand(slot,{type:'zoom',value})});
  const stepZoom=sign=>{const z=remoteZoomState(slot);if(!z.range||z.actual==null)return;const step=z.range.step||Math.max(.1,(z.range.max-z.range.min)/30);void deviceCommand(slot,{type:'zoom',value:(z.target??z.actual)+sign*step})};
  const minus=button(doc,'−',()=>stepZoom(-1)),plus=button(doc,'+',()=>stepZoom(1)),one=button(doc,'1×',()=>deviceCommand(slot,{type:'zoom',value:1}));minus.setAttribute('aria-label','Kamera '+slot+' uzaklaştır');plus.setAttribute('aria-label','Kamera '+slot+' yakınlaştır');one.setAttribute('aria-label','Kamera '+slot+' 1 kat zoom');
  deviceRows[slot]={root:row,status,flip,video:vid,mic,range,zoomValue,minus,plus,one,zoomDispatch,zoomBinding};row.append(status,flip,vid,mic,minus,range,plus,one,zoomValue);directorDevicePanel.append(row);paintRemoteDevice(null,null,slot)
 }
 monitorSound.l.classList.add('cast-monitor-audio');directorDevicePanel.append(monitorSound.l);paintControlSelection();

 let lastCleanDraw=-Infinity;const cleanCanvas=node(doc,'canvas');cleanCanvas.width=854;cleanCanvas.height=480;
 const cameraSwitch=node(doc,'div','cast-camera-switch');cameraSwitch.hidden=true;cameraSwitch.setAttribute('aria-label','Kamera seçimi');
 const directorVideos={},cameraTiles={},cameraKinds={},cameraMessages={},pairedSlots={};let slotCheckAt=0;
 for(const slot of CAST_CAMERA_SLOTS){
  const v=node(doc,'video','cast-angle-preview');v.muted=true;v.playsInline=true;v.autoplay=true;v.setAttribute('playsinline','');v.setAttribute('aria-hidden','true');directorVideos[slot]=v;
  const tile=button(doc,'',()=>chooseCamera(slot));tile.classList.add('cast-angle-button');tile.setAttribute('aria-label','Kamera '+slot+' seç');tile.setAttribute('aria-pressed','false');
  const caption=node(doc,'span','cast-angle-caption','K'+slot+' · Bekliyor');tile.append(v,caption);cameraSwitch.append(tile);cameraTiles[slot]={tile,caption};cameraKinds[slot]='stopped';cameraMessages[slot]='';pairedSlots[slot]=false;
 }
 function availableCameras(){return CAST_CAMERA_SLOTS.filter(n=>sourceReady(directorVideos[n])&&(statesBySlot[n]?.video!==false||statesBySlot[n]?.program))}
 function currentVideo(){if(role!=='director')return videoEnabled?video:null;const remote=directorVideos[selectedCamera];if((statesBySlot[selectedCamera]?.video!==false||statesBySlot[selectedCamera]?.program)&&sourceReady(remote))return remote;return localDirectorFallback&&videoEnabled&&sourceReady(video)?video:null}
 async function chooseCamera(slot){const candidate=directorVideos[slot];if(candidate?.srcObject&&!sourceReady(candidate)){try{await candidate.play()}catch{msg.textContent='Kamera '+slot+' önizlemesi başlatılamadı. Tarayıcı oynatma iznini kontrol edin.';return}}const available=availableCameras();if(!available.includes(slot)){controlledCamera=slot;paintControlSelection();paintCameraTiles();msg.textContent='Kamera '+slot+(pairedSlots[slot]?' eşleşti ama henüz görüntü göndermiyor. Telefon ekranındaki bağlantıyı kontrol edin.':' henüz eşleşmedi. Reji QR koduyla bağlantıyı kontrol edin.');return}
  replay.stop();selectedCamera=slot;controlledCamera=slot;paintControlSelection();syncAudioMonitor();paintCameraTiles();msg.textContent='PROGRAM · Kamera '+slot;syncDetachedMonitor()
 }
 function paintCameraTiles(){
  const available=availableCameras(),next=selectProgramCamera(selectedCamera,available);if(next!==selectedCamera){const prior=selectedCamera;selectedCamera=next;if(next&&localDirectorFallback){localDirectorFallback=false;localFallbackStop.hidden=true;closeCamera()}syncAudioMonitor();if(role==='director'&&prior)msg.textContent=next?'Kamera '+prior+' ayrıldı · Kamera '+next+' seçildi':'Kamera görüntüsü bekleniyor.'}
  for(const slot of CAST_CAMERA_SLOTS){const {tile,caption}=cameraTiles[slot],connected=available.includes(slot),selected=connected&&selectedCamera===slot;tile.classList.toggle('cast-angle-live',connected);tile.classList.toggle('cast-angle-program',selected);tile.setAttribute('aria-pressed',String(selected));const kind=cameraKinds[slot],short=selected?(replay.status().mode==='replay'?'SEÇİLİ':'CANLI'):connected?'Hazır':kind==='connecting'?'Bağlanıyor':kind==='failed'?'Bağlantı hatası':pairedSlots[slot]?'Eşleşti · video yok':'Bekliyor';tile.title='Kamera '+slot+' • '+short+(cameraMessages[slot]?' • '+cameraMessages[slot]:'');caption.textContent='K'+slot+' · '+short}
  const paired=CAST_CAMERA_SLOTS.filter(n=>pairedSlots[n]);if(role==='director')peerStatus.textContent='Eşleşen: '+paired.length+'/4 · Görüntü: '+available.length+'/4'+(cameraMessages[controlledCamera]?' · K'+controlledCamera+': '+cameraMessages[controlledCamera]:'');peerBadge.textContent=available.length+'/4 KAMERA';peerBadge.classList.toggle('active',available.length>0);if(role==='director'){cameraStatus.textContent=hybridDesk()?(statesBySlot[1]?.programLive?'TELEFON · YOUTUBE CANLI':available.length?'TELEFON · PROGRAM':'TELEFON BEKLENİYOR'):available.length+'/4 KAMERA';cameraStatus.classList.toggle('active',available.length>0);peerBadge.hidden=true}
 }
 const peerStatus=node(doc,'p','cast-peer-status','Reji görüntüsü: bağlantı bekleniyor.'),peerBadge=node(doc,'span','cast-camera-chip cast-peer-chip','REJİ GÖRÜNTÜSÜ YOK');peerBadge.hidden=true;
 const peerPreview=createCastMultiPeer({onRoomChanged:slot=>{if(hybridRoom&&slot===1&&active&&room){if(readBusy){roomNoticePending=true;return}clearTimeout(readTimer);readTimer=null;void pollCamera()}},getDeviceState:readDeviceState,onCommand:remoteDeviceCommand,onDeviceState:paintRemoteDevice,onStatus:(message,kind,slot=1)=>{if(!active||role==='camera'&&slot!==cameraNumber)return;cameraKinds[slot]=kind;cameraMessages[slot]=message;if(role!=='director')peerStatus.textContent='Kamera '+slot+' · '+message;if(role==='camera'){cameraPeerStatus.textContent=message;if(kind==='failed')msg.textContent=hybridPhone()?'Bilgisayarın reji görüntüsü kesildi. Telefonun kamerası, yayın ve maç kontrolleri bağımsız çalışır.':'Kamera açık, rejiye görüntü ulaşmadı: '+message}peerBadge.title=message;if(role==='director')paintCameraTiles();else{peerBadge.textContent=kind==='connected'?'REJİ GÖRÜNTÜSÜ BAĞLI':kind==='connecting'?'GÖRÜNTÜ BAĞLANIYOR':'REJİ GÖRÜNTÜSÜ YOK';peerBadge.classList.toggle('active',kind==='connected')}},onStream:(incoming,slot=1)=>{const v=directorVideos[slot];if(!v)return;v.srcObject=incoming||null;if(incoming)void v.play().catch(()=>{});syncAudioMonitor();if(role==='director')paintCameraTiles();syncDetachedMonitor()}});
 for(const v of Object.values(directorVideos)){v.addEventListener('loadeddata',()=>{if(role==='director')paintCameraTiles()});v.addEventListener('playing',()=>{if(role==='director')paintCameraTiles()})}
 let eventArchive=null,lastGoalReplayId=null;
 const replayDock=node(doc,'div','cast-replay-dock'),replayHint=node(doc,'span','cast-replay-indicator','Tekrar · 0/15 sn');
 function lastGoalClip(){const clip=lastGoalReplayId&&eventArchive?.archive.playable(lastGoalReplayId);return clip&&replayWindow(clip.frames,clip.eventMs).length>=2?clip:null}
 const replayButton=button(doc,'↶ Pozisyon 15 sn',async()=>{if(hybridDesk()){deviceCommand(1,{type:'program',value:'replay'});return}if(captureOnly()||adMode||!replay.status().ready)return;try{await replay.play(INSTANT_REPLAY_MS)}catch(e){msg.textContent=e.message||'Tekrar başlatılamadı.'}});
 const goalReplayButton=button(doc,'⚽ Gol tekrarı',async()=>{if(hybridDesk()){deviceCommand(1,{type:'program',value:'goalReplay'});return}if(captureOnly()||adMode||replay.status().active)return;const clip=lastGoalClip();if(!clip){msg.textContent='Önce golü kaydet. Gol anının öncesindeki görüntü gerekli.';return}try{await replay.playClip(clip,{goal:true})}catch(e){msg.textContent=e.message||'Gol tekrarı başlatılamadı.'}});
 const returnLive=button(doc,'▶ Canlıya dön',()=>{if(hybridDesk()){deviceCommand(1,{type:'program',value:'live'});return}replay.stop();msg.textContent='PROGRAM · Canlı görüntüye dönüldü.'});
 replayButton.setAttribute('aria-label','Son 15 saniyeyi pozisyon tekrarı olarak oynat');goalReplayButton.setAttribute('aria-label','Son golün 15 saniye öncesini oynat');returnLive.setAttribute('aria-label','Canlı görüntüye dön');replayDock.append(replayButton,goalReplayButton,returnLive,replayHint);
 function paintReplay(st){if(hybridDesk()){const p=statesBySlot[1];replayButton.disabled=!p?.remote||!p?.replayReady||p.replaying;goalReplayButton.disabled=!p?.remote||!p?.goalReady||p.replaying;returnLive.disabled=!p?.remote||!p?.replaying;replayHint.textContent=p?.replaying?'TELEFON · TEKRAR':'TELEFON · '+(p?.replayReady?'15 sn hazır':'Tekrar bekleniyor');return}if(st.mode==='replay')for(const v of Object.values(directorVideos))v.muted=true;else Promise.resolve().then(()=>{if(active)syncAudioMonitor()});const duration=Math.min(15,Math.floor(st.durationMs/1000));replayButton.disabled=!st.ready||st.active||!!adMode;goalReplayButton.disabled=st.active||!!adMode||!lastGoalClip();returnLive.disabled=!st.active;replayHint.title=st.message||'';replayHint.textContent=st.mode==='replay'?(st.kind==='goal'?'GOL TEKRARI':'POZİSYON TEKRARI')+' · '+Math.ceil(st.remainingMs/1000)+' sn':st.mode==='loading'?'Tekrar hazırlanıyor':duration+'/15 sn hazır';replayDock.classList.toggle('cast-replay-playing',st.mode==='replay');syncDetachedMonitor();if(hybridPhone())publishDeviceState()}
 const replay=createCastReplay({doc,continueCaptureDuringReplay:true,onChange:paintReplay,onFrame:f=>eventArchive?.frame(f),onDetach:()=>eventArchive?.finish()});
 eventArchive=createEventReplayPanel({doc,enabled:!cameraOnly,snapshot:()=>adMode?[]:replay.snapshot(),getMeta:()=>{const m=currentMatch();return {match:m?m.home+' – '+m.away:'',minute:control.clock}},onAir:async clip=>{
  if(hybridDesk()||captureOnly()||adMode)return false;
  const ok=await replay.playClip(clip);if(ok){closeToolDialog();msg.textContent='POZİSYON TEKRARI · '+clip.label+' • Canlıya dön ile bitir.'}return ok
 }});
 function programWindowOpen(){return !!(detachedWindow&&!detachedWindow.closed)}
 function syncDetachedMonitor(){if(!programWindowOpen())return;if(detachedNote){const st=replay.status();detachedNote.textContent=st.mode==='replay'?'PROGRAM · '+(st.kind==='goal'?'GOL TEKRARI':'POZİSYON TEKRARI'):role==='director'&&selectedCamera?'PROGRAM · KAMERA '+selectedCamera:'PROGRAM · Kamera bekleniyor'}}
 function closeDetachedMonitor(){const win=detachedWindow;try{if(win&&!win.closed&&detachedAnimation)win.cancelAnimationFrame(detachedAnimation)}catch{}detachedAnimation=0;detachedWindow=detachedVideo=detachedNote=null;try{if(win&&!win.closed)win.close()}catch{}}
 function openDetachedMonitor(){if(programWindowOpen()){detachedWindow.focus();return}if(role!=='director'){msg.textContent='Bağımsız program penceresi önce reji odası oluşturulduğunda kullanılabilir.';return}try{const win=doc.defaultView?.open('', '_blank','popup,width=960,height=600');if(!win)throw Error('Tarayıcı ayrı pencereyi engelledi. Reji görüntüsü çalışmaya devam eder.');detachedWindow=win;win.addEventListener('pagehide',()=>{if(detachedWindow===win){detachedWindow=detachedVideo=detachedNote=null;detachedAnimation=0;if(doc.hidden&&active)visibility()}},{once:true});const d=win.document;d.title='KayalıCast • Program monitörü';const stylesheet=d.createElement('link');stylesheet.rel='stylesheet';stylesheet.href=new URL('/broadcast-monitor-window.css?v=162',origin).href;d.head.append(stylesheet);const wrapper=d.createElement('main');wrapper.className='cast-independent-monitor';detachedNote=d.createElement('div');detachedNote.className='cast-independent-monitor__status';detachedVideo=d.createElement('canvas');detachedVideo.className='cast-independent-monitor__video';detachedVideo.width=canvas.width;detachedVideo.height=canvas.height;wrapper.append(detachedNote,detachedVideo);d.body.replaceChildren(wrapper);const mirror=()=>{if(!active||!programWindowOpen())return;if(doc.hidden)renderProgramFrame(performance.now());if(detachedVideo.width!==canvas.width||detachedVideo.height!==canvas.height){detachedVideo.width=canvas.width;detachedVideo.height=canvas.height}detachedVideo.getContext('2d')?.drawImage(canvas,0,0);syncDetachedMonitor();detachedAnimation=win.requestAnimationFrame(mirror)};detachedAnimation=win.requestAnimationFrame(mirror);syncDetachedMonitor();win.focus()}catch(e){msg.textContent=e.message||'Ayrı görüntü penceresi bu cihazda desteklenmiyor.';closeDetachedMonitor()}}
 const toolbar=node(doc,'div','broadcast-fullscreen-toolbar');
 const localFallbackStop=button(doc,'Yerel kamerayı kapat',()=>{localDirectorFallback=false;localFallbackStop.hidden=true;closeCamera()});localFallbackStop.hidden=true;
 const cameraStatus=node(doc,'span','cast-camera-chip','KAMERA KAPALI');
 let roomMatch=null,customMatch=null,teamNames=new Map(),teamKits=new Map(),room='',revision=0,role='local',youtubePrivacy='private',remoteState=null,remoteSeen=0,readTimer=null,publishTimer=null,writeBusy=false,publishPaused=false,retryAfter=0,lastSignature='',remoteOperation=0,readBusy=false;
 const sceneStatus=node(doc,'span','cast-camera-chip','PROVA');
 let showcaseEnabled=false,showcaseImages=[],showcaseStartedAt=0;
 let bulletinStartedAt=0,bulletinKind='bundled',bulletinLocalURL='',bulletinVisible=false,bulletinLiveListen=false;
 let magazineEnabled=true,magazineSponsors=true,magazineCaption='',magazineTitle='',magazineStart=Date.now(),leaguePages=magazinePages(defaultMagazineData),scoreScale=100,scoreAlpha=70,scoreStarted=0,wasClockRunning=false;
 try{magazineEnabled=localStorage.getItem('ks-cast-magazine')!=='0';magazineSponsors=localStorage.getItem('ks-cast-magazine-sponsors')!=='0';magazineCaption=localStorage.getItem('ks-cast-magazine-caption')||'';magazineTitle=localStorage.getItem('ks-cast-magazine-title')||'';scoreScale=scoreSize(localStorage.getItem('ks-cast-score-size'));scoreAlpha=scoreOpacity(localStorage.getItem('ks-cast-score-alpha'))}catch{}
 const magPanel=node(doc,'section','cast-section'),magStatus=node(doc,'p','meta','Kaynak: Manisa ASKF · 9 grup · 10 saniyede bir geçiş.'),magToggle=button(doc,'Maç arası grafiğini kapat',()=>{magazineEnabled=!magazineEnabled;magazineStart=Date.now();paintMag();try{localStorage.setItem('ks-cast-magazine',magazineEnabled?'1':'0')}catch{}schedulePublish();closeToolDialog()},'primary');
 const magSponsorToggle=button(doc,'TV sponsorlarını gizle',()=>{const visible=magazineSponsors&&sponsorToggle.e.checked;magazineSponsors=!visible;if(magazineSponsors)sponsorToggle.e.checked=true;try{localStorage.setItem('ks-cast-magazine-sponsors',magazineSponsors?'1':'0')}catch{}paintMag();schedulePublish()},'outline');
 const magCaptionInput=node(doc,'input',''),magTitleInput=node(doc,'input',''),magTextStatus=node(doc,'p','meta','Boş bırakırsan otomatik maç bilgileri gösterilir.');
 magCaptionInput.type=magTitleInput.type='text';magCaptionInput.maxLength=32;magTitleInput.maxLength=120;magCaptionInput.placeholder='BİRAZDAN';magTitleInput.placeholder='Karabulutspor – Kayalıoğluspor';
 const magTextApply=button(doc,'TV yazılarını uygula',()=>{const a=magCaptionInput.value.normalize('NFC').trim(),b=magTitleInput.value.normalize('NFC').trim();if(/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(a+b)){magTextStatus.textContent='Yalnızca düz metin kullanın.';return;}magazineCaption=a;magazineTitle=b;saveMagText();paintMagText();magTextStatus.textContent='TV yazıları güncellendi.';schedulePublish()},'primary');
 const magTextReset=button(doc,'Otomatik maç yazılarına dön',()=>{magazineCaption=magazineTitle='';saveMagText();paintMagText();magTextStatus.textContent='Otomatik maç bilgileri gösteriliyor.';schedulePublish()});
 function saveMagText(){try{localStorage.setItem('ks-cast-magazine-caption',magazineCaption);localStorage.setItem('ks-cast-magazine-title',magazineTitle)}catch{}}
 function paintMagText(){if(doc.activeElement!==magCaptionInput)magCaptionInput.value=magazineCaption;if(doc.activeElement!==magTitleInput)magTitleInput.value=magazineTitle}
 paintMagText();
 function paintMag(){magToggle.textContent=magazineEnabled?'Maç arası grafiğini kapat':'Maç arası grafiğini aç';const visible=magazineSponsors&&sponsorToggle.e.checked;magSponsorToggle.textContent=visible?'TV sponsorlarını gizle':'TV sponsorlarını göster';magSponsorToggle.setAttribute('aria-pressed',String(visible));}
 sponsorToggle.e.addEventListener('change',paintMag);
 let magRefreshBusy=false,magRefreshAt=0;async function refreshLeaguePages(){if(magRefreshBusy||Date.now()-magRefreshAt<900000)return;magRefreshBusy=true;magRefreshAt=Date.now();magStatus.textContent='Manisa ASKF kontrol ediliyor…';try{const r=await fetch('/api/cast-leagues',{signal:AbortSignal.timeout(22000)});if(!r.ok)throw Error();const d=await r.json();if(d.groups?.length!==9)throw Error();leaguePages=magazinePages(d);magStatus.textContent=(d.freshCount===9?'9 grup güncellendi · Manisa ASKF · ':d.freshCount?d.freshCount+'/9 grup güncellendi; diğerleri son doğrulanmış kayıt · ':'ASKF anlık erişilemiyor; son doğrulanan 9 grup · ')+new Date(d.checkedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'});}catch{magStatus.textContent='Güncel sorgu başarısız; son doğrulanan ASKF kayıtları gösteriliyor.'}finally{magRefreshBusy=false}}
 const refreshMag=button(doc,'Lig verilerini yenile',()=>{magRefreshAt=0;void refreshLeaguePages()});magPanel.append(node(doc,'h3','','MAÇ ARASI TV EKRANI'),node(doc,'p','meta','Birazdan, devre arası ve maç sonunda 9 grubun puan durumu, skorları ve fikstürü sırayla gösterilir. Kronometre çalışır çalışmaz normal yayına döner. Haber alt yazısı ayrı çalışır.'),magToggle,magSponsorToggle,node(doc,'p','meta','Sponsorları gizlersen kamera görüntüsü kalır; lig verileri, saat ve haber bandı değişmez. Sponsor arşivi silinmez.'),label(doc,'Birazdan yazısı',magCaptionInput),label(doc,'Maç / yayın başlığı',magTitleInput),magTextApply,magTextReset,magTextStatus,refreshMag,magStatus);paintMag();
 const sizeInput=node(doc,'input',''),alphaInput=node(doc,'input','');for(const [el,min,max,value] of [[sizeInput,65,140,scoreScale],[alphaInput,45,90,scoreAlpha]]){el.type='range';el.min=String(min);el.max=String(max);el.step='5';el.value=String(value);}
 const sizeLabel=node(doc,'span','meta'),alphaLabel=node(doc,'span','meta');function paintScoreSettings(){sizeInput.value=String(scoreScale);alphaInput.value=String(scoreAlpha);sizeLabel.textContent=scoreScale+'%';alphaLabel.textContent=scoreAlpha+'%'}paintScoreSettings();
 for(const el of [sizeInput,alphaInput])el.addEventListener('input',()=>{scoreScale=scoreSize(sizeInput.value);scoreAlpha=scoreOpacity(alphaInput.value);paintScoreSettings();try{localStorage.setItem('ks-cast-score-size',String(scoreScale));localStorage.setItem('ks-cast-score-alpha',String(scoreAlpha))}catch{}schedulePublish()});
 const graphic=node(doc,'select','');graphic.append(option(doc,'classic','Premier tarzı · mor'),option(doc,'light','Açık merkez'));
 const homeColor=node(doc,'input','cast-kit-color'),awayColor=node(doc,'input','cast-kit-color');for(const x of [homeColor,awayColor])x.type='color';homeColor.value='#a91c37';awayColor.value='#efc523';
 const colorRow=node(doc,'div','cast-kit-colors');colorRow.append(label(doc,'Ev sahibi forma rengi',homeColor),label(doc,'Rakip forma rengi',awayColor));
 const homeName=node(doc,'input','cast-team-name'),awayName=node(doc,'input','cast-team-name');for(const [x,caption] of [[homeName,'Ev sahibi takım adı'],[awayName,'Rakip takım adı']]){x.type='text';x.maxLength=120;x.placeholder=caption;x.setAttribute('aria-label',caption)}
 const teamNote=node(doc,'p','meta','Sadece yayın grafikleri değişir; resmî fikstür ve skorlar etkilenmez.');teamNote.setAttribute('role','status');
 const teamApply=button(doc,'Takım bilgilerini uygula',applyTeamSettings);
 const teamEditor=node(doc,'section','cast-section cast-team-editor');teamEditor.append(node(doc,'h3','','TAKIMLAR'),label(doc,'Ev sahibi takım adı',homeName),label(doc,'Rakip takım adı',awayName),colorRow,teamApply,teamNote);
 function syncTeamInputs(m=currentMatch()){homeName.value=m?.home||'';awayName.value=m?.away||''}
 function applyTeamSettings(){if(captureOnly()||cameraOnly)return;const clean=s=>s.normalize('NFC').trim(),home=clean(homeName.value),away=clean(awayName.value);if(!home||!away||/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(home+away)){teamNote.textContent='İki takımın adını düz metin olarak yazın.';return}
  const kit={home:homeColor.value,away:awayColor.value};let m=currentMatch();if(!m){customMatch={id:'cast-manual-'+Date.now(),home,away,homeScore:0,awayScore:0,minute:'',status:'scheduled'};select.append(option(doc,customMatch.id,home+' – '+away+' · Özel yayın'));select.value=customMatch.id;manual=true;mode.value='manual';control.reset(customMatch);resetRosters();m=customMatch}
  teamNames.set(m.id,{home,away});teamKits.set(m.id,kit);homeColor.value=kit.home;awayColor.value=kit.away;const opt=[...select.options].find(o=>o.value===m.id);if(opt)opt.textContent=home+' – '+away+(m.date?' · '+String(m.date).slice(0,10):'');syncTeamInputs();updateBoard();void loadCrests();teamNote.textContent='Takım adları ve forma renkleri yayın grafiğine uygulandı.';msg.textContent=teamNote.textContent
 }

 const lower=node(doc,'input','');lower.maxLength=80;lower.placeholder='Örn. Deniz Kerem Kaçar';
 const bannerBtn=button(doc,'Alt yazıyı göster',()=>{lowerThird=lowerThird?'':lower.value.trim();bannerBtn.textContent=lowerThird?'Alt yazıyı gizle':'Alt yazıyı göster';schedulePublish()},'outline');
 const newsPanel=node(doc,'section','cast-section cast-news-panel'),newsInput=node(doc,'textarea','cast-news-input'),newsStatus=node(doc,'p','meta','Haber alt yazısı kapalı.');
 newsInput.rows=6;newsInput.maxLength=1448;newsInput.placeholder='Her satıra bir haber yazın…';newsInput.setAttribute('aria-label','Haber metinleri');newsStatus.setAttribute('role','status');
 try{const saved=JSON.parse(sessionStorage.getItem('ks-cast-news-active')||'null'),initial=initialNewsTicker(saved,localStorage.getItem('ks-cast-news-draft'));newsInput.value=initial.draft;newsTicker=castNewsState(parseCastNews(initial.items.join('\n')),initial.startedAt)}catch{newsInput.value=HEADLINES.join('\n');newsTicker=castNewsState(HEADLINES)}
 function keepNewsActive(){try{sessionStorage.setItem('ks-cast-news-active',JSON.stringify(newsTicker))}catch{}}
 const paintNewsStatus=()=>{newsStatus.textContent=newsTicker.items.length?newsTicker.items.length+' haber yayında · TV logosu aralarda dönüyor.':'Haber alt yazısı kapalı.';newsStop.disabled=!newsTicker.items.length};
 const newsStart=button(doc,'Haberleri yayına ver',()=>{try{const items=parseCastNews(newsInput.value);if(!items.length)throw Error('Önce en az bir haber yazın.');newsTicker=castNewsState(items);keepNewsActive();try{localStorage.setItem('ks-cast-news-draft',items.join('\n'))}catch{}paintNewsStatus();schedulePublish();closeToolDialog()}catch(e){newsStatus.textContent=e.message}},'primary');
 const newsStop=button(doc,'Haber alt yazısını kapat',()=>{newsTicker=castNewsState([]);keepNewsActive();paintNewsStatus();schedulePublish();closeToolDialog()});
 const newsEdition=button(doc,'30 Aralık spor bültenini yükle',()=>{newsInput.value=HEADLINES.join('\n');newsStart.click()},'outline');
 newsPanel.append(node(doc,'h3','','HABER ALT YAZISI'),node(doc,'p','meta','Her satıra ayrı bir haber yazın. En fazla 8 haber, her biri 180 karakter. Haberler sağdan sola akar; aralarında TV logosu görünür. Siz kapatana kadar, maç ekranı değişse de kalır.'),label(doc,'Haberler',newsInput),newsEdition,newsStart,newsStop,newsStatus);paintNewsStatus();
 function applyNewsTicker(value){const next=castNewsState(value?.items||[],value?.startedAt);if(JSON.stringify(next)===JSON.stringify(newsTicker))return;newsTicker=next;keepNewsActive();if(newsTicker.items.length&&doc.activeElement!==newsInput)newsInput.value=newsTicker.items.join('\n');paintNewsStatus()}
 const settings=node(doc,'section','cast-section');settings.append(node(doc,'h3','','GRAFİK MASASI'),label(doc,'Skor grafik stili',graphic),label(doc,'Skorboard boyutu',sizeInput),sizeLabel,label(doc,'Skorboard opaklığı',alphaInput),alphaLabel,node(doc,'p','meta','Takım adlarını ve forma renklerini Takımlar / Ayar bölümünden değiştirebilirsiniz.'),label(doc,'Alt yazı (isim veya duyuru)',lower),bannerBtn);
 const destination=node(doc,'section','cast-section');
 const overlayURL=node(doc,'input','');overlayURL.readOnly=true;overlayURL.setAttribute('aria-label','OBS tarayıcı kaynağı');
 const links=node(doc,'div','cast-link-row');
 function safeLink(title,url){const a=node(doc,'a','outline',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
 const destStatus=node(doc,'p','meta','');
 const monitorID=youtubeVideoID(videoID);
 const publicTVLink=button(doc,'Herkese açık TV bağlantısını ayarla',openTVSettings);publicTVLink.hidden=true;links.append(safeLink('YouTube Studio','https://studio.youtube.com/'),publicTVLink);
 const privacyButtons=node(doc,'div','cast-privacy-choices'),privacyNote=node(doc,'p','meta',''),privacyControls={};
 function paintPrivacy(){const mode=youtubePrivacy;for(const [v,b] of Object.entries(privacyControls)){b.classList.toggle('cast-privacy-selected',mode===v);b.setAttribute('aria-pressed',String(mode===v));b.disabled=false}publicTVLink.hidden=mode!=='public';privacyNote.textContent=PRIVACY_OPTIONS.find(x=>x[0]===mode)[2]+(yt?.isPublishing?.()?' Aktif yayın görünürlüğü yalnızca YouTube onaylarsa değişir.':' Doğrudan yayın başlatırken YouTube ekranında görünürlüğü doğrulayın.');yt?.syncPrivacy?.()}
 for(const [v,name] of PRIVACY_OPTIONS){const b=button(doc,name,async()=>{if(hybridDesk()){privacyNote.textContent='Yayın görünürlüğünü telefon yayıncısında seçin.';return}if(yt?.isPublishing?.()){if(!yt.canChangePrivacy?.()){privacyNote.textContent='YouTube canlı yayın onayı bekleniyor.';return}if(privacyMode(v)===youtubePrivacy)return;privacyNote.textContent='YouTube görünürlüğü güncelleniyor; yayın devam ediyor…';const ok=await yt.setPrivacy(v);if(!ok)privacyNote.textContent='Görünürlük değişikliği onaylanmadı. YouTube ekranındaki durumu kontrol edin; yayın durdurulmadı.';return}youtubePrivacy=privacyMode(v);paintPrivacy();schedulePublish()});privacyButtons.append(b);privacyControls[v]=b}
 const privacyPanel=node(doc,'section','cast-section cast-privacy-panel');privacyPanel.append(node(doc,'h3','','YOUTUBE YAYIN GÖRÜNÜRLÜĞÜ'),privacyButtons,privacyNote,node(doc,'p','meta','Her yeni oturumda Gizli seçilidir. OBS veya YouTube Studio’dan yayın yaparken görünürlüğü ve otomatik başlatmayı orada da doğrulayın. Gizli ve liste dışı bağlantılar kulüp uygulamasının herkese açık TV bölümüne eklenmez.'));paintPrivacy();
 if(monitorID)links.append(safeLink('Yayın bağlantısını izle','https://www.youtube.com/watch?v='+monitorID));
 const copy=button(doc,'OBS grafiğini kopyala',async()=>{if(!overlayURL.value)return;try{await navigator.clipboard.writeText(overlayURL.value);destStatus.textContent='Bağlantı kopyalandı.'}catch{overlayURL.select();destStatus.textContent='Bağlantıyı seçip kopyala.'}});
 destination.append(node(doc,'h3','','YAYIN ÇIKIŞI'),node(doc,'p','broadcast-note','Görüntüyü ayır düğmesi seçilen kamera, grafikler ve pozisyon tekrarını içeren program monitörünü açar. OBS’de Pencere Yakalama ile bu monitörü seç; varsa ayrı maç sesi kaynağını ekle. Aşağıdaki şeffaf OBS grafiği yalnızca grafik katmanıdır. Rejisör odası açınca bu adres odanın seçili sahnesini ve grafikleri gerçek OBS yayınına taşır. Doğrudan yayın için YouTube düğmesini kullan; OBS isteğe bağlıdır.'),label(doc,'Tarayıcı kaynağı adresi',overlayURL),copy,destStatus,links);
 const clips=node(doc,'section','cast-section'),clipStatus=node(doc,'p','meta','Klipler yalnızca bu cihazda kalır; 30 saniye ile sınırlıdır.'),clipDownload=node(doc,'a','outline','Klibi indir');clipDownload.hidden=true;
 const clipPreview=node(doc,'video','cast-clip-preview');clipPreview.controls=true;clipPreview.playsInline=true;clipPreview.hidden=true;
 const clipBtn=button(doc,'● 30 sn klip kaydet',()=>{if(clip){clip.stop();return}try{if(adMode)throw Error('Reklam provasında kayıt kapalı.');const source=role==='director'?currentVideo()?.srcObject:stream;if(!source)throw Error('Önce kamerayı aç.');clip=makeLocalClip(canvas,role==='director'?[]:source.getAudioTracks(),blob=>{clip=null;clipBtn.textContent='● 30 sn klip kaydet';if(!active)return;if(clipURL)URL.revokeObjectURL(clipURL);clipURL=URL.createObjectURL(blob);clipDownload.href=clipURL;clipDownload.download='KayaliCast-klip.'+(blob.type.includes('mp4')?'mp4':'webm');clipDownload.hidden=false;clipPreview.src=clipURL;clipPreview.hidden=false;clipStatus.textContent='Klip hazır. İstersen kaydet.'},err=>{clip=null;clipBtn.textContent='● 30 sn klip kaydet';clipStatus.textContent=err});clipBtn.textContent='■ Kaydı durdur';clipStatus.textContent='KAYIT • Sadece cihazda.'}catch(e){clipStatus.textContent=e.message||'Bu tarayıcı klip kaydını desteklemiyor.'}});
 const still=button(doc,'▣ Grafikle birlikte kare al',()=>{canvas.toBlob(blob=>{if(!blob||!active)return;const url=URL.createObjectURL(blob);const a=node(doc,'a');a.href=url;a.download='KayaliCast-kare.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)},'image/png')});
 clips.append(node(doc,'h3','','KLİP VE KARE'),clipBtn,still,clipStatus,clipPreview,clipDownload,eventArchive.element);
 function programNeedsAwake(){return !!(stream||role==='director'||bulletinStartedAt||livePhase!=='idle'&&livePhase!=='stopping')}
 async function keepAwake(){if(wakePending||!active||doc.hidden||!programNeedsAwake()||wakeLock&&!wakeLock.released||!navigator.wakeLock)return;wakePending=true;try{const lock=await navigator.wakeLock.request('screen');if(!active||doc.hidden||!programNeedsAwake()){await lock.release();return}wakeLock=lock;lock.addEventListener?.('release',()=>{if(wakeLock===lock)wakeLock=null},{once:true})}catch{}finally{wakePending=false}}
 function releaseAwake(){if(wakeLock){void wakeLock.release().catch(()=>{});wakeLock=null}}

 const portraitHint=node(doc,'span','broadcast-rotate-hint','Yayın masası');
 const fullscreen=button(doc,'⛶ Yatay yayın',()=>applyLayout({type:'toggle'}));
 const exit=button(doc,'✕ Çık',()=>{if(yt?.isPublishing?.()){msg.textContent='Önce YouTube yayınını durdurun.';openTool('youtube');return}cleanup();onExit()});
 exit.setAttribute('aria-label','Yayın stüdyosundan çık');
 const rejiJump=button(doc,'Reji',openRoomDialog),boardJump=button(doc,'Maç',()=>{closeToolDialog();closeRoomDialog()});const adJump=button(doc,'Reklam',()=>openTool('ad'));const detachBtn=button(doc,'▣ Görüntüyü ayır',openDetachedMonitor);detachBtn.hidden=true;toolbar.append(cameraStatus,sceneStatus,peerBadge,portraitHint,localFallbackStop,boardJump,rejiJump,adJump,detachBtn,fullscreen,exit);
 const phoneMedia=doc.defaultView?.matchMedia?.('(pointer: coarse) and (max-width: 650px), (pointer: coarse) and (max-height: 650px) and (max-width: 1000px)');
 const landscapeMedia=doc.defaultView?.matchMedia?.('(orientation: landscape)');
 const screenOrientation=doc.defaultView?.screen?.orientation;
 let layout={phone:false,landscape:false,full:false,rotated:false},orientationRequest=0,ownsLock=false;
 function releaseOrientation(){++orientationRequest;if(ownsLock){ownsLock=false;try{screenOrientation?.unlock?.()}catch{}}}
 async function requestLandscape(){if(!layout.phone||!screenOrientation?.lock)return;const token=++orientationRequest;try{await screenOrientation.lock('landscape');if(token!==orientationRequest||!active||!layout.full){try{screenOrientation.unlock?.()}catch{}return}ownsLock=true}catch{/* iPhone Safari/PWA: dedicated CSS landscape fallback */}}
 function applyLayout(action){
  if(!active)return;
  const wasFull=layout.full;layout=studioLayout(layout,action);
  root.classList.toggle('broadcast-fullscreen',layout.full);root.classList.toggle('cast-desk-full',layout.full);
  root.classList.toggle('broadcast-virtual-landscape',layout.rotated);if(loaded)keyBadge.hidden=cameraOnly||captureOnly()||layout.phone;
  doc.body.classList.toggle('broadcast-fullscreen-active',layout.full&&root.isConnected);
  fullscreen.textContent=layout.full?'Dikey görünüm':'⛶ Yatay yayın';
  fullscreen.setAttribute('aria-pressed',String(layout.full));
  if(layout.full&&!wasFull)void requestLandscape();else if(!layout.full&&wasFull)releaseOrientation();
 }
 function orient(){applyLayout({type:'orientation',landscape:!!landscapeMedia?.matches})}
 const orientationListener=()=>orient();
 landscapeMedia?.addEventListener?.('change',orientationListener);
 if(!landscapeMedia?.addEventListener)landscapeMedia?.addListener?.(orientationListener);
 function key(e){if(e.key!=='Escape'){handleDeskKey(e);return}if(castDialogOpen(roomDialog)){if(roomDialog.classList.contains('cast-dialog-fallback')){e.preventDefault();closeRoomDialog()}return}if(castDialogOpen(toolDialog)){if(toolDialog.classList.contains('cast-dialog-fallback')){e.preventDefault();closeToolDialog()}return}if(previewFull){e.preventDefault();setPreviewFull(false);return}if(layout.full)applyLayout({type:'toggle'})}
 doc.addEventListener('keydown',key);
 const msg=node(doc,'p','broadcast-status','PROVA • YouTube’a görüntü gönderilmez.');msg.setAttribute('role','status');
 let resumeSettings=null,recoveryTimer=null;
 const start=button(doc,'Kamera ve mikrofonu aç (prova)',async()=>{const restore=resumeSettings;resumeSettings=null;if(hybridDesk())return;if(cameraOnly&&role!=='camera'){openRoomDialog();return}if(!media?.getUserMedia){msg.textContent='Kamera erişimi bu tarayıcıda kullanılamıyor.';return}if(role==='local'&&!restore&&!yt?.isPublishing?.()){youtubePrivacy='private';paintPrivacy()}const token=++request;start.disabled=true;try{const legacyIOS=/iPhone/.test(navigator.userAgent||'')&&/OS (?:1[0-5])_/.test(navigator.userAgent||'');if(legacyIOS)quality.value='720';const cfg=localCameraConstraints(quality.value);cfg.video.facingMode={ideal:facing};if(role==='camera'&&!publishingCamera&&!audioConsent.e.checked||restore&&!restore.hadAudio)cfg.audio=false;let incoming;try{incoming=await media.getUserMedia(cfg)}catch(e){if(!active||token!==request)throw e;quality.value='720';incoming=await media.getUserMedia({...localCameraConstraints('720'),video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}},audio:false})}if(!active||token!==request){stopMedia(incoming);return}if(cfg.audio&&!liveMic(incoming)){try{const sound=await media.getUserMedia({video:false,audio:cfg.audio});if(!active||token!==request){stopMedia(sound);stopMedia(incoming);return}const t=liveMic(sound);if(t)incoming.addTrack(t)}catch{}}if(!active||token!==request){stopMedia(incoming);return}stream=incoming;videoEnabled=restore?restore.video:true;muted=restore?restore.muted:role==='camera'&&!publishingCamera&&!audioConsent.e.checked;for(const track of stream.getVideoTracks())track.enabled=videoEnabled;facing=stream.getVideoTracks()[0]?.getSettings?.().facingMode||facing;root.classList.add('cast-camera-active');zoom.attach(stream);canvas.width=programProfile?.width||(quality.value.startsWith('1080')?1920:1280);canvas.height=programProfile?.height||(quality.value.startsWith('1080')?1080:720);for(const track of stream.getAudioTracks())track.enabled=!muted;video.srcObject=stream;paintLocalDevice();let previewBlocked=false;try{await video.play()}catch{previewBlocked=true}if(!active||token!==request)return;resumeVideo.hidden=!previewBlocked;const v=stream.getVideoTracks()[0]?.getSettings?.()||{};msg.textContent='Kamera açık · '+(v.width||'')+'×'+(v.height||'')+' · '+Math.round(v.frameRate||0)+' FPS · mikrofon '+(stream.getAudioTracks().length?'bağlı':'yok')+' · yalnızca bu cihazda.'+(previewBlocked?' Görüntüyü başlat düğmesine dokun.':'');stop.disabled=false;quality.disabled=false;appliedQuality=quality.value;cameraStatus.textContent='KAMERA · '+(v.width||'?')+'×'+(v.height||'?');cameraStatus.classList.add('active');paintLocalDevice();void keepAwake();if(role==='camera'&&room){try{await connectPreview()}catch(e){peerStatus.textContent='Reji görüntüsü açılamadı: '+e.message;cameraPeerStatus.textContent=peerStatus.textContent}}}catch(e){stopMedia(stream);stream=null;root.classList.remove('cast-camera-active');zoom.detach();video.srcObject=null;msg.textContent='Kamera / mikrofon açılamadı. Telefon izinlerini ve tarayıcıyı kontrol edin.';start.disabled=false;stop.disabled=true}});
 const stop=button(doc,'Kamerayı kapat',()=>closeCamera());stop.disabled=true;const resumeVideo=button(doc,'Görüntüyü başlat',async()=>{if(!stream)return;try{await video.play();resumeVideo.hidden=true;msg.textContent='Kamera önizlemesi başladı.'}catch{msg.textContent='Tarayıcı görüntüyü başlatamadı. Kamera iznini kontrol edin.'}});resumeVideo.hidden=true;
 let applyingQuality=false,deviceTestBusy=false,appliedQuality=quality.value;
 async function applyCameraQuality(requested){const track=stream?.getVideoTracks()[0],token=request;if(!track){appliedQuality=requested;return}if(applyingQuality||deviceTestBusy||zoom.controller.state().busy){quality.value=appliedQuality;msg.textContent='Kamera ayarı tamamlanınca tekrar deneyin.';return}applyingQuality=true;quality.disabled=true;try{const cfg=localCameraConstraints(requested).video,old=track.getConstraints?.()||{},settings=track.getSettings?.()||{},zoomValue=settings.zoom;const advanced=Array.isArray(old.advanced)?old.advanced.map(set=>({...set})).map(({zoom,...rest})=>rest).filter(set=>Object.keys(set).length):[];await track.applyConstraints({...old,width:cfg.width,height:cfg.height,frameRate:cfg.frameRate,facingMode:{ideal:settings.facingMode||facing},advanced:[...advanced,...(Number.isFinite(zoomValue)?[{zoom:zoomValue}]:[])]});if(!active||token!==request||track!==stream?.getVideoTracks()[0])return;const v=track.getSettings?.()||{};appliedQuality=requested;canvas.width=programProfile?.width||(requested.startsWith('1080')?1920:1280);canvas.height=programProfile?.height||(requested.startsWith('1080')?1080:720);cameraStatus.textContent='KAMERA · '+(v.width||'?')+'×'+(v.height||'?');msg.textContent='Kameranın bildirdiği kalite: '+(v.width||'?')+'×'+(v.height||'?')}catch{if(active&&token===request){quality.value=appliedQuality;msg.textContent='Bu kamerada seçilen kalite desteklenmiyor. Önceki ayar korundu.'}}finally{applyingQuality=false;if(active&&token===request)quality.disabled=false}}
 quality.addEventListener('change',()=>void applyCameraQuality(quality.value));
 function programSourceInfo(capabilities=false){const source=currentVideo(),track=source?.srcObject?.getVideoTracks?.()[0],v=track?.getSettings?.()||{};if(!track)return bulletinAirActive()?{tvOnly:true,width:1280,height:720,frameRate:30}:{};let c={};try{if(capabilities&&role!=='director')c=track.getCapabilities?.()||{}}catch{}return {width:c.width?.max||v.width||source.videoWidth,height:c.height?.max||v.height||source.videoHeight,frameRate:c.frameRate?.max||v.frameRate||30}}
 async function prepareProgramSource(profile){if(!stream||role==='director')return;const requested=(profile.height===1080?'1080':'720')+(profile.frameRate===60?'-60':'');if(quality.value!==requested){quality.value=requested;await applyCameraQuality(requested)}}

 function closeCamera(){++micRequest;micBusy=false;clearTimeout(recoveryTimer);recoveryTimer=null;if(role!=='director'){replay.detach();cleanAttached=false}root.classList.remove('cast-camera-active');zoom.detach();stopAd(true);if(role==='camera')peerPreview.stop();stopProgramPreview();++request;if(clip){clip.stop();clip=null;clipBtn.textContent='● 30 sn klip kaydet'}if(!active||!bulletinStartedAt&&livePhase==='idle')releaseAwake();cameraStatus.textContent='KAMERA KAPALI';cameraStatus.classList.remove('active');stopMedia(stream);stream=null;video.srcObject=null;resumeVideo.hidden=true;videoEnabled=true;paintLocalDevice();quality.disabled=false;start.disabled=cameraOnly&&role!=='camera';stop.disabled=true;msg.textContent='Deneme modu · kamera ve mikrofon kapalı.'}
 function cleanup(){if(!active)return;tvRemotePanel.dispose();resetShowcaseVideo();bulletinPlayer.dispose();if(bulletinLocalURL)URL.revokeObjectURL(bulletinLocalURL);yt.dispose();replay.dispose();eventArchive.dispose();if(role==='camera'&&room)void roomApi('castLeave',{room,slot:cameraNumber}).catch(()=>{});active=false;releaseOrientation();closeCamera();closeHeadset();closeDetachedMonitor();peerPreview.stop();closeToolDialog();closeRoomDialog();roomDialog.remove();toolDialog.remove();fallbackBackdrop.remove();for(const row of adFiles)URL.revokeObjectURL(row.url);clearTimeout(readTimer);clearTimeout(publishTimer);++remoteOperation;if(clipURL)URL.revokeObjectURL(clipURL);cancelAnimationFrame(animation);observer.disconnect();zoomStateObserver.disconnect();doc.body.classList.remove('broadcast-fullscreen-active');landscapeMedia?.removeEventListener?.('change',orientationListener);if(!landscapeMedia?.removeEventListener)landscapeMedia?.removeListener?.(orientationListener);doc.removeEventListener('keydown',key);doc.removeEventListener('visibilitychange',visibility);globalThis.removeEventListener?.('pagehide',handlePageHide);globalThis.removeEventListener?.('pageshow',visibility)}
 function visibility(){
  if(!active)return;
  if(doc.hidden){clearTimeout(recoveryTimer);recoveryTimer=null;stopQrScan();releaseAwake();if(stream||yt?.isPublishing?.()||role==='director'&&room){msg.textContent='Yayın/kamera oturumu açık tutuluyor. iPhone arka planda kamerayı veya aktarımı duraklatabilir.'}return}
  void keepAwake();
  if(stream){
   const recover=()=>{if(!active||doc.hidden||!stream)return;const tracks=stream.getVideoTracks();if(tracks.some(t=>t.readyState==='live'&&!t.muted))return;const prior={video:videoEnabled,muted,hadAudio:stream.getAudioTracks().length>0};closeCamera();resumeSettings=prior;msg.textContent='Kamera erişimi geri alınıyor; YouTube oturumu korunuyor.';start.click()};
   const tracks=stream.getVideoTracks();
   if(!tracks.some(t=>t.readyState==='live'))recover();
   else{void video.play().catch(()=>{resumeVideo.hidden=false});msg.textContent=tracks.some(t=>t.muted)?'Kamera geçici duraklatıldı; otomatik yeniden bağlanıyor.':'Kamera oturumu korundu.';if(videoEnabled&&tracks.every(t=>t.muted)){clearTimeout(recoveryTimer);recoveryTimer=setTimeout(recover,3000)}}
  }
  if(role!=='local'&&!readTimer)void pollCamera();if(role==='director'&&room&&!peerPreview.active)peerPreview.startDirector(room,hybridDesk()?1:null);
 }
 const observer=new MutationObserver(()=>{if(loaded&&!root.isConnected)cleanup()});observer.observe(doc.body,{childList:true,subtree:true});doc.addEventListener('visibilitychange',visibility);globalThis.addEventListener?.('pagehide',handlePageHide);globalThis.addEventListener?.('pageshow',visibility);
 function handlePageHide(event){if(event.persisted){releaseAwake();return}cleanup()}
 let rotationRows=[],rotationStartedAt=0,rotationEnabled=false,archiveBusy=false,archiveLoaded=false,archivePromise=null;
 const rotationImages=new Map(),preparedSponsors=new Map();
 try{rotationEnabled=localStorage.getItem('ks-cast-sponsor-rotate')==='1'}catch{}
 function archiveRow(r){return {id:'cast-sponsor-'+r.id,archiveId:r.id,name:r.name,sourceId:r.sourceId||'',image:'/api/club?action=image&id='+r.id,kind:'archive'}}
 function rebuildSponsorSelect(){const old=sponsorSelect.value;sponsorSelect.replaceChildren(option(doc,'','Sponsor yok'),...sponsorLibrary.map(s=>option(doc,s.id,s.name)));if(sponsorLibrary.some(s=>s.id===old))sponsorSelect.value=old}
 function saveSponsorList(){try{sessionStorage.setItem('ks-cast-sponsors',JSON.stringify(sponsorLibrary.filter(s=>s.kind==='legacy'&&s.expiresAt>Date.now()).slice(-15).map(({preview,...r})=>r)));localStorage.setItem('ks-cast-hidden-sponsors',JSON.stringify(hiddenSponsors.slice(-200)));localStorage.setItem('ks-cast-sponsor-rotate',rotationEnabled?'1':'0')}catch{}}
 async function prepareExistingSponsor(row){
  if(row.kind==='archive')return null;
  if(preparedSponsors.has(row.id))return preparedSponsors.get(row.id);
  const im=await naturalImage(row.image,ImageClass,origin);if(!im)throw Error(row.name+' logosu açılamadı.');
  const encoded=await prepareSponsorImage(im,{document:doc});
  preparedSponsors.set(row.id,encoded);row.preview='data:'+encoded.type+';base64,'+encoded.base64;
  return encoded;
 }
 async function ensureSponsorPreviews(){
  for(const row of sponsorLibrary.filter(r=>r.kind!=='archive'&&!r.preview))try{await prepareExistingSponsor(row);if(active)paintSponsorThumbs()}catch{}
 }
 function rotationKey(rows){return rows.map(s=>s.image).join('|')}
 async function setRotation(rows,started=Date.now()){
  const old=rotationKey(rotationRows);rotationRows=rows.filter(r=>safeCastCrest(r.image,origin)).map(r=>({id:r.id,name:r.name,image:safeCastCrest(r.image,origin)}));
  rotationStartedAt=started;
  if(old!==rotationKey(rotationRows)||rotationRows.some(r=>!rotationImages.has(r.image)))await Promise.all(rotationRows.map(async r=>{if(!rotationImages.has(r.image)){const im=await naturalImage(r.image,ImageClass,origin);if(im)rotationImages.set(r.image,im)}}));
 }
 const magazineSponsorImages=new Map();
 async function preloadMagazineSponsors(){await Promise.allSettled(sponsorLibrary.slice(0,30).map(async row=>{if(!magazineSponsorImages.has(row.id)){const img=await naturalImage(row.image,ImageClass,origin);if(img)magazineSponsorImages.set(row.id,img)}}))}
 function magazineSponsorRow(at){const rows=sponsorLibrary.filter(r=>magazineSponsorImages.has(r.id));return rows.length?rows[Math.floor(Math.max(0,at-magazineStart)/10000)%rows.length]:null}
 function programSponsor(clockRunning,at=Date.now()){
  if(rotationEnabled&&!(adMode&&role==='local')){const row=sponsorRotationAt(rotationRows,rotationStartedAt,at);return {image:row?rotationImages.get(row.image)||null:null,name:row?.name||''}}
  if(!clockRunning&&magazineEnabled&&!adMode){const row=magazineSponsorRow(at);if(row)return {image:magazineSponsorImages.get(row.id),name:row.name}}
  return {image:sponsor,name:sponsorName};
 }
 async function setSponsor(){const s=sponsorLibrary.find(v=>v.id===sponsorSelect.value);sponsorName=s?.name||'';sponsor=null;if(s?.image){const id=s.id;try{if(s.kind!=='archive'&&!s.preview)await prepareExistingSponsor(s);const im=await naturalImage(s.image,ImageClass,origin);if(id===sponsorSelect.value){if(s.preview){const converted=new ImageClass();converted.onload=()=>{if(id===sponsorSelect.value)sponsor=converted};converted.src=s.preview}else sponsor=im}}catch(e){sponsorInfo.textContent=e.message}}paintSponsorThumbs();schedulePublish()}
 const sponsorPanel=node(doc,'section','cast-section cast-sponsor-panel'),sponsorUpload=node(doc,'input','cast-sponsor-native-input'),sponsorInfo=node(doc,'p','meta','Sponsor arşivi yükleniyor…'),sponsorThumbs=node(doc,'div','cast-sponsor-thumbs');
 sponsorUpload.type='file';sponsorUpload.multiple=true;sponsorUpload.accept='image/*,.heic,.heif';sponsorUpload.setAttribute('aria-label','Yüksek çözünürlüklü sponsor logosu yükle');
 const sponsorPick=node(doc,'label','cast-sponsor-native-label');sponsorPick.append(node(doc,'span','','＋ Yüksek çözünürlüklü sponsor logosu yükle'),sponsorUpload);
 async function refreshSponsorArchive(){
  if(cameraOnly)return;if(archivePromise)return archivePromise;
  archivePromise=(async()=>{try{
   const j=await roomApi('castSponsorArchiveList',{});if(!active)return;
   const archived=(Array.isArray(j.rows)?j.rows:[]).filter(r=>/^[a-f0-9]{64}$/.test(r.id||'')).map(archiveRow),hidden=Array.isArray(j.hidden)?j.hidden:[];
   hiddenSponsors=[...new Set([...hiddenSponsors,...hidden])];const sources=new Set(archived.map(r=>r.sourceId).filter(Boolean));
   const previous=new Map(sponsorLibrary.map(r=>[r.id,r]));
   sponsorLibrary=[...sponsors.filter(r=>!hiddenSponsors.includes(r.id)&&!sources.has(r.id)).map(r=>({...r,kind:'club',sourceId:r.id,preview:previous.get(r.id)?.preview})),...sponsorLibrary.filter(r=>r.kind==='legacy'&&r.expiresAt>Date.now()&&!hiddenSponsors.includes(r.id)),...archived.filter(r=>!hiddenSponsors.includes(r.id))];
   rebuildSponsorSelect();archiveLoaded=true;paintSponsorThumbs();sponsorInfo.textContent=sponsorLibrary.length+' logo arşivde. Tamam ile yayına al.';
   if(rotationEnabled&&archived.length&&!rotationRows.length){await setRotation(archived.filter(r=>!hiddenSponsors.includes(r.id)),rotationStartedAt||Date.now());schedulePublish()}
   void ensureSponsorPreviews();void preloadMagazineSponsors();
  }catch(e){sponsorInfo.textContent='Arşiv alınamadı: '+e.message+' • Yeniden açmayı dene.'}finally{archivePromise=null}})();return archivePromise;
 }
 async function persistSponsor(encoded,name,sourceId=''){
  const j=await roomApi('castSponsorArchiveUpload',{...encoded,name,sourceId});
  if(!/^[a-f0-9]{64}$/.test(j.row?.id||''))throw Error('Arşiv kaydı doğrulanamadı.');
  return archiveRow(j.row);
 }
 async function deleteSponsor(s){
  if(archiveBusy)return;if(!archiveLoaded){await refreshSponsorArchive();if(!archiveLoaded)return}archiveBusy=true;paintSponsorThumbs();
  try{
   if(s.kind==='archive')await roomApi('castSponsorArchiveDelete',{id:s.archiveId});
   else if(s.kind==='club')await roomApi('castSponsorArchiveDelete',{sourceId:s.sourceId});
   hiddenSponsors.push(s.id);if(s.sourceId)hiddenSponsors.push(s.sourceId);
   if(sponsorSelect.value===s.id){sponsorSelect.value='';sponsor=null;sponsorName='';if(scene.value==='sponsor')scene.value='camera';stopAd(true)}
   sponsorLibrary=sponsorLibrary.filter(r=>r.id!==s.id&&(!s.sourceId||r.sourceId!==s.sourceId));preparedSponsors.delete(s.id);rebuildSponsorSelect();
   if(rotationEnabled){const remaining=rotationRows.filter(r=>r.id!==s.id&&r.image!==safeCastCrest(s.image,origin));await setRotation(remaining,Date.now());if(!remaining.length)rotationEnabled=false}
   showcaseImages=showcaseImages.filter(r=>r.image!==safeCastCrest(s.image,origin));saveSponsorList();sponsorInfo.textContent='Logo arşivden kaldırıldı.';schedulePublish()
  }catch(e){sponsorInfo.textContent='Silinemedi: '+e.message}finally{archiveBusy=false;paintSponsorThumbs()}
 }
 function paintSponsorThumbs(){sponsorThumbs.replaceChildren(...sponsorLibrary.filter(s=>s.image).map(s=>{const card=node(doc,'div','cast-media-card');const b=button(doc,'',()=>{sponsorSelect.value=s.id;void setSponsor()});b.title=s.name;b.setAttribute('aria-label',s.name+' logosunu seç');b.classList.toggle('cast-sponsor-selected',s.id===sponsorSelect.value);const img=node(doc,'img','');img.alt=s.name;img.src=s.preview||s.image;b.append(img);const del=button(doc,'Sil',()=>void deleteSponsor(s));del.setAttribute('aria-label',s.name+' logosunu sil');del.disabled=archiveBusy;card.append(b,node(doc,'span','cast-sponsor-name',s.name),del);return card}));sponsorUpload.disabled=archiveBusy;sponsorDone.disabled=archiveBusy||!sponsorLibrary.length;sponsorStop.disabled=!rotationEnabled}
 sponsorUpload.addEventListener('change',async()=>{const files=Array.from(sponsorUpload.files||[]).slice(0,8);if(!files.length||archiveBusy)return;if(!archiveLoaded){await refreshSponsorArchive();if(!archiveLoaded)return}archiveBusy=true;paintSponsorThumbs();sponsorInfo.textContent='Arka planlar temizleniyor ve logolar kaydediliyor…';let ok=0,fail='';
  for(const file of files){try{const encoded=await prepareArchiveSponsor(file,{document:doc,ImageClass});if(!active)return;const row=await persistSponsor(encoded,file.name.replace(/\.[^.]+$/,'').slice(0,100));if(!active)return;if(!sponsorLibrary.some(r=>r.id===row.id))sponsorLibrary.push(row);ok++}catch(e){fail=e.message}}
  rebuildSponsorSelect();sponsorUpload.value='';archiveBusy=false;paintSponsorThumbs();sponsorInfo.textContent=ok+' logo kalıcı arşive eklendi.'+(fail?' '+fail:'');saveSponsorList();void preloadMagazineSponsors();
 });
 const sponsorDone=button(doc,'✓ Tamam · sponsorları yayına al',async()=>{
  if(archiveBusy)return;if(!archiveLoaded){await refreshSponsorArchive();if(!archiveLoaded)return}
  archiveBusy=true;paintSponsorThumbs();sponsorInfo.textContent='Logolar yayına hazırlanıyor…';
  try{
   // Existing club/temporary logos are converted once and stored persistently.
   for(const row of [...sponsorLibrary])if(row.kind!=='archive'){const encoded=await prepareExistingSponsor(row),saved=await persistSponsor(encoded,row.name,row.kind==='club'?row.sourceId:'');sponsorLibrary=sponsorLibrary.filter(r=>r.id!==row.id);if(!sponsorLibrary.some(r=>r.id===saved.id))sponsorLibrary.push(saved)}
   if(!sponsorLibrary.length)throw Error('Önce sponsor logosu ekle.');
   rebuildSponsorSelect();await setRotation(sponsorLibrary,Date.now());rotationStartedAt=Date.now();rotationEnabled=true;sponsorToggle.e.checked=true;paintMag();saveSponsorList();sponsorInfo.textContent=rotationRows.length+' logo • 5 saniyelik dönüşüm açık.';schedulePublish();closeToolDialog();
  }catch(e){sponsorInfo.textContent='Yayın listesi hazırlanamadı: '+e.message}finally{archiveBusy=false;paintSponsorThumbs()}
 });
 const sponsorStop=button(doc,'Sponsor dönüşümünü durdur',()=>{rotationEnabled=false;rotationRows=[];rotationStartedAt=0;sponsorSelect.value='';sponsor=null;sponsorName='';saveSponsorList();paintSponsorThumbs();schedulePublish()});
 sponsorInfo.setAttribute('role','status');sponsorPanel.append(node(doc,'h3','','SPONSOR ARŞİVİ'),sponsorPick,sponsorThumbs,sponsorInfo,node(doc,'p','meta','Şeffaf logolar 5 saniyede bir değişir. Maçta sağ altta, devre arasında canlı görüntünün ortasında “Yayın sponsorumuz” olarak görünür. Sen silene kadar arşivde kalır.'),sponsorDone,sponsorStop);paintSponsorThumbs();
 // Local-only video assets: File URLs never enter any remote room state, no CDN cost.
 const adPanel=node(doc,'section','cast-section cast-ad-panel'),adPicker=node(doc,'input'),adSelect=node(doc,'select'),adStatus=node(doc,'p','meta','Yerel reklam provası. YouTube’a aktarılmaz.'),adVideo=node(doc,'video','broadcast-source');
 adPicker.type='file';adPicker.accept='video/mp4,video/webm,video/quicktime';adPicker.multiple=true;adPicker.hidden=true;adVideo.playsInline=true;adVideo.preload='metadata';adVideo.muted=true;
 let adFiles=[],adMode='',adTimer=null,adToken=0,adSource='logo';
 adSelect.append(option(doc,'logo','Seçili sponsor logosu'));
 const adUploadBtn=button(doc,'＋ Reklam videosu ekle',()=>adPicker.click());
 const adDelete=button(doc,'Seçili videoyu sil',()=>{const row=adFiles.find(v=>v.id===adSelect.value);if(!row){adStatus.textContent='Silmek için önce bir video seçin.';return}stopAd(true);URL.revokeObjectURL(row.url);adFiles=adFiles.filter(v=>v!==row);[...adSelect.options].find(o=>o.value===row.id)?.remove();adSelect.value='logo';showcaseListVersion++;resetShowcaseVideo();paintShowcaseControls();adStatus.textContent='Video kaldırıldı.';});
 adPicker.onchange=()=>{let count=0;for(const file of [...(adPicker.files||[])]){if(adFiles.length>=5||file.size>50_000_000||!file.size||!/^video\/(mp4|webm|quicktime)$/.test(file.type))continue;const row={id:'video-'+Date.now()+'-'+count++,url:URL.createObjectURL(file),name:file.name.slice(0,110),clubContent:false};adFiles.push(row);adSelect.append(option(doc,row.id,row.name));adSelect.value=row.id}adPicker.value='';showcaseListVersion++;paintShowcaseControls();adStatus.textContent=count?count+' video eklendi; yalnızca bu cihazda ve bu oturumda.': 'MP4, MOV veya WebM; en fazla 5 video, her biri 50 MB.'};
 function stopAd(immediate=false){if(!adMode&&!immediate){adStatus.textContent='Etkin reklam provası yok.';return}clearTimeout(adTimer);adTimer=null;++adToken;adVideo.pause();adVideo.removeAttribute('src');adVideo.load();if(!adMode)return;if(immediate){adMode='';adStatus.textContent='Reklam provası durdu.';return}adMode='out';adStatus.textContent='REKLAM ÇIKIŞI · 6 sn';adTimer=setTimeout(()=>{adMode='';adStatus.textContent='Normal sahneye dönüldü.'},6000)}
 async function beginAd(){if(yt?.isPublishing?.()){adStatus.textContent='YouTube yayını sırasında reklam videosu açılamaz.';return}if(role!=='local'){adStatus.textContent='Reklam provası, reji odası kapalıyken yapılabilir. YouTube’a ticari reklam kuşağı gönderilmez.';return}if(adMode){adStatus.textContent='Reklam provası zaten devam ediyor.';return}if(showcaseLocalPreview){showcaseLocalPreview=false;resetShowcaseVideo();paintShowcaseControls()}if(control.running){adStatus.textContent='Maç devam ediyor. Maç öncesi veya doğal oyun arası / devre arasında kronometreyi durdurun.';return}const row=adFiles.find(x=>x.id===adSelect.value);if(!row&&!sponsor){adStatus.textContent='Önce bir sponsor logosu veya reklam videosu seçin.';return}
  // 6-second clearly marked entry/exit. Local rehearsal, no live commercial insertion.
  if(clip){clip.stop();clip=null;clipBtn.textContent='● 30 sn klip kaydet'}adSource=row?'video':'logo';const token=++adToken;adMode='in';adStatus.textContent='REKLAM GİRİŞİ · 6 sn';
  if(row){adVideo.src=row.url;adVideo.muted=true;try{await adVideo.play();adVideo.pause();adVideo.currentTime=0}catch{stopAd(true);adStatus.textContent='Video bu cihazda oynatılamıyor.';return}}
  if(!active||token!==adToken)return;adTimer=setTimeout(async()=>{if(!active||token!==adToken)return;adMode='media';adStatus.textContent='REKLAM PROVASI · '+(row?row.name:'Sponsor logosu');if(row){try{adVideo.currentTime=0;await adVideo.play();if(token!==adToken){adVideo.pause();return}adTimer=setTimeout(()=>stopAd(),120000)}catch{stopAd()}}else adTimer=setTimeout(()=>stopAd(),10000)},6000)
 }
 adVideo.onended=()=>{if(adMode==='media')stopAd()};adVideo.onerror=()=>{if(adMode){stopAd(true);adStatus.textContent='Video biçimi desteklenmiyor.'}};
 const adStartBtn=button(doc,'▶ Reklam arasını prova et',beginAd),adEndBtn=button(doc,'■ Reklamı bitir',()=>stopAd()),adSound=button(doc,'Video sesini aç / kapat',()=>{if(role!=='local'||adMode!=='media'||adSource!=='video'){adStatus.textContent='Video sesi yalnızca yerel video provasında değiştirilebilir.';return}adVideo.muted=!adVideo.muted;});
 const showcaseVideo=node(doc,'video','broadcast-source');showcaseVideo.muted=true;showcaseVideo.playsInline=true;showcaseVideo.setAttribute('playsinline','');showcaseVideo.preload='metadata';showcaseVideo.loop=true;
 const showcaseImageCache=new Map();let showcaseVideoKey='',showcaseLocalPreview=false,showcasePreviewAt=0,showcaseBusy=false,showcaseFailed=false,showcaseListVersion=0,showcaseCache=null;
 const showcaseInfo=node(doc,'p','meta','TV alanı: 30 saniyelik tanıtım döngüsü kapalı.'),showcasePicker=node(doc,'input'),clubContentCheck=checkbox('Seçili video kulübün kendi hazırladığı tanıtım içeriğidir; reklamverenden gelen hazır reklam filmi değildir.',false);
 showcasePicker.type='file';showcasePicker.accept='image/*,.heic,.heif';showcasePicker.multiple=true;showcasePicker.hidden=true;
 const showcaseUpload=button(doc,'＋ Tanıtım görseli ekle',()=>showcasePicker.click());
 function resetShowcaseVideo(){if(showcaseVideoKey){showcaseVideoKey='';showcaseFailed=false;showcaseVideo.pause();showcaseVideo.removeAttribute('src');showcaseVideo.load()}}
 function paintShowcaseControls(){const row=adFiles.find(v=>v.id===adSelect.value);clubContentCheck.e.disabled=!row;clubContentCheck.e.checked=!!row?.clubContent;showcaseInfo.textContent=showcaseLocalPreview?'YEREL PROVA · 30 sn döngü':showcaseEnabled?'TV TANITIMI AÇIK · 30 sn döngü':'TV tanıtım döngüsü kapalı.'}
 clubContentCheck.e.addEventListener('change',()=>{const row=adFiles.find(v=>v.id===adSelect.value);if(row)row.clubContent=clubContentCheck.e.checked;showcaseListVersion++;resetShowcaseVideo();paintShowcaseControls()});adSelect.addEventListener('change',paintShowcaseControls);
 function preloadShowcase(){for(const r of showcaseImages)if(!showcaseImageCache.has(r.image)){showcaseImageCache.set(r.image,null);void naturalImage(r.image,ImageClass,origin).then(img=>{if(img)showcaseImageCache.set(r.image,img);else showcaseImageCache.delete(r.image)})}}
 function buildShowcaseImages(){return sponsorLibrary.map(r=>({name:String(r.name||'Sponsor').slice(0,100),image:safeCastCrest(r.image,origin)})).filter(r=>/^\/api\/club\?action=image&id=[a-f0-9]{64}$/.test(r.image)||/^\/(?:media|crests)\/[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|svg|avif)$/i.test(r.image)).slice(0,20)}
 showcasePicker.addEventListener('change',async()=>{const files=[...(showcasePicker.files||[])].slice(0,8);showcasePicker.value='';if(!files.length||showcaseBusy)return;showcaseBusy=true;showcaseUpload.disabled=true;showcaseInfo.textContent='Görseller arşive kaydediliyor…';let count=0,error='';try{await refreshSponsorArchive();if(!archiveLoaded)throw Error('Sponsor arşivi açılamadı.');for(const file of files){try{const encoded=await prepareCastSponsor(file,{document:doc,ImageClass});const row=await persistSponsor(encoded,file.name.replace(/\.[^.]+$/,'').slice(0,100));if(!sponsorLibrary.some(r=>r.id===row.id))sponsorLibrary.push(row);count++}catch(e){error=e.message}}rebuildSponsorSelect();paintSponsorThumbs();saveSponsorList();void preloadMagazineSponsors();if(showcaseEnabled||showcaseLocalPreview){showcaseImages=buildShowcaseImages();preloadShowcase();if(showcaseEnabled)schedulePublish()}showcaseInfo.textContent=count+' görsel kaydedildi.'+(error?' '+error:'')}catch(e){showcaseInfo.textContent=e.message}finally{showcaseBusy=false;showcaseUpload.disabled=false}});
 async function startShowcase(rehearsal=false){if(showcaseBusy)return;if(control.running){showcaseInfo.textContent='Maç devam ediyor; tanıtım için devre arasını bekleyin.';return}if(rehearsal&&(role!=='local'||yt?.isPublishing?.())){showcaseInfo.textContent='Reklam filmleri yalnızca yayın kapalıyken, tek cihazda prova edilir.';return}await refreshSponsorArchive();if(!active||control.running)return;if(rehearsal&&(role!=='local'||yt?.isPublishing?.()))return;const images=buildShowcaseImages();if(!images.length&&!adFiles.some(r=>rehearsal||r.clubContent)){showcaseInfo.textContent='Önce tanıtım görseli, sponsor veya uygun kulüp videosu ekle.';return}stopAd(true);resetShowcaseVideo();showcaseImages=images;preloadShowcase();magazineEnabled=true;magazineSponsors=true;sponsorToggle.e.checked=true;paintMag();if(rehearsal){showcaseLocalPreview=true;showcasePreviewAt=Date.now()}else{showcaseLocalPreview=false;showcaseEnabled=true;showcaseStartedAt=Date.now();schedulePublish()}paintShowcaseControls();closeToolDialog()}
 function stopShowcase(){showcaseLocalPreview=false;showcaseEnabled=false;resetShowcaseVideo();paintShowcaseControls();schedulePublish()}
 function currentShowcase({clockRunning,clockPhase,programScene,isReplay,now=Date.now()}){const allowed=(showcaseEnabled||showcaseLocalPreview)&&!isReplay&&!adMode&&magazineSponsors&&sponsorToggle.e.checked&&presentationMode({running:clockRunning,phase:clockPhase,scene:programScene,magazine:magazineEnabled}).panel;const rehearsal=showcaseLocalPreview&&role==='local'&&!yt?.isPublishing?.();if(!allowed||showcaseLocalPreview&&!rehearsal){resetShowcaseVideo();return null}if(!showcaseCache||showcaseCache.images!==showcaseImages||showcaseCache.version!==showcaseListVersion||showcaseCache.rehearsal!==rehearsal)showcaseCache={images:showcaseImages,version:showcaseListVersion,rehearsal,playlist:showcasePlaylist(showcaseImages,adFiles,{rehearsal})};const slot=showcaseSlot(showcaseCache.playlist,rehearsal?showcasePreviewAt:showcaseStartedAt,now);if(!slot){resetShowcaseVideo();return null}const row=slot.row;if(row.kind==='image'){resetShowcaseVideo();const media=showcaseImageCache.get(row.image);return media?{kind:'image',media,name:row.name,rehearsal}:null}const key=slot.index+':'+row.id;if(key!==showcaseVideoKey){resetShowcaseVideo();showcaseVideoKey=key;showcaseVideo.muted=true;showcaseVideo.src=row.url;void showcaseVideo.play().catch(()=>{if(showcaseVideoKey===key){showcaseFailed=true;showcaseInfo.textContent='Video açılamadı; kamera görüntüsü korunuyor. Bir sonraki tanıtım devam edecek.'}})}return !showcaseFailed&&showcaseVideo.readyState>=2&&showcaseVideo.videoWidth?{kind:'video',media:showcaseVideo,name:row.name,rehearsal}:null}
 showcaseVideo.onerror=()=>{showcaseFailed=true};
 const showcaseStartBtn=button(doc,'▶ TV tanıtımını başlat · 30 sn',()=>void startShowcase(false),'primary'),showcasePreviewBtn=button(doc,'▶ Reklam videolarını TV alanında prova et',()=>void startShowcase(true)),showcaseStopBtn=button(doc,'■ TV tanıtımını durdur',stopShowcase);
 adPanel.append(node(doc,'h3','','TV TANITIM DÖNGÜSÜ'),node(doc,'p','meta','Maç öncesi, devre arası ve maç sonunda büyük TV alanında sponsor görselleri ve yayıncı cihazdaki uygun kulüp videoları 30 saniyede bir dönüşür. Maç başlarsa otomatik gizlenir. Video görüntüsü sessizdir; YouTube sesi ve aktarımı değişmez. Reklamverenin hazır reklam filmi yalnızca yerel provada gösterilir. Ücretli tanıtımları YouTube Studio’da bildir.'),showcasePicker,showcaseUpload,showcaseStartBtn,showcasePreviewBtn,showcaseStopBtn,showcaseInfo,showcaseVideo);
 paintShowcaseControls();

 // Operator-controlled news clip. No arbitrary URL goes to room state.
 const bulletinStatus=node(doc,'p','meta','Haber kapalı.'),bulletinFile=node(doc,'input'),bulletinMonitor=checkbox('Bu cihazda önizleme sesini dinle (YouTube sesinden bağımsız)',true);
 bulletinFile.type='file';bulletinFile.accept='video/mp4,video/webm,video/quicktime';bulletinFile.hidden=true;
 const bulletinPlayer=createCastBulletin(doc,{onStatus:t=>bulletinStatus.textContent=t,onMonitorStatus:t=>bulletinStatus.textContent=t,onEnd:reason=>{if(bulletinKind==='schedule'&&bulletinStartedAt){if(reason==='ended')advanceTv();else if(reason==='error'){const failed=tvQueue.current().key;setTimeout(()=>{if(bulletinKind==='schedule'&&bulletinStartedAt&&tvQueue.current().key===failed)advanceTv(true)},1800)}}else stopBulletin(false)},onChange:()=>{if(hybridPhone())publishDeviceState()}});
 function stopBulletin(note=true){tvRemotePanel.stopHost();const changed=!!bulletinStartedAt;bulletinStartedAt=0;bulletinVisible=false;bulletinLiveListen=false;bulletinPlayer.reset();resetTv();if(!stream&&role!=='director'&&livePhase==='idle')releaseAwake();paintBulletin();if(note)bulletinStatus.textContent='Haber kapatıldı; normal TV ekranı geri geldi.';if(changed)schedulePublish()}
 function bulletinAirActive(){return !!(bulletinStartedAt&&bulletinVisible&&!control.running&&!replay.status().active&&!adMode)}
 function bulletinAudioTrack(){return bulletinAirActive()?bulletinPlayer.track({continuous:bulletinKind==='schedule'}):null}
 const tvQueue=createTvQueue(),tvStandby=createTvStandby(),tvStall=createTvStallGuard();let tvSession=0,tvAt=0,tvFetching=false,tvAssets=new Map(),tvGeneration=0,tvFeatureLoading=null,tvPrepared=null;
 function resetTv(){tvGeneration++;tvSession=0;tvAt=0;tvQueue.reset();tvStandby.reset();tvStall.reset();tvFeatureLoading?.abort();tvFeatureLoading=null;if(tvPrepared?.standby)URL.revokeObjectURL(tvPrepared.url);tvPrepared=null;for(const item of tvAssets.values())if(item.url)URL.revokeObjectURL(item.url);tvAssets.clear()}
 function syncTv(){if(tvSession!==bulletinStartedAt){resetTv();tvSession=bulletinStartedAt}if(Date.now()-tvAt>60000&&!tvFetching){tvAt=Date.now();tvFetching=true;const gen=tvGeneration;void (async()=>{try{const feed=await fetchHourlyFeed();if(!feed||gen!==tvGeneration)return;for(const kind of ['programme','highlight','documentary']){const item=feed[kind];if(!item||tvAssets.has(item.sha256)||tvQueue.pendingCount()>=5)continue;const asset=await loadTvAsset(item);if(!asset)continue;if(gen!==tvGeneration){URL.revokeObjectURL(asset.url);return}tvAssets.set(item.sha256,asset);tvQueue.insert(asset)}const feature=feed.feature;if(feature&&!tvAssets.has(feature.sha256)&&!tvFeatureLoading&&tvQueue.pendingCount()<5){const controller=new AbortController();tvFeatureLoading=controller;void stageTvFeature(feature,{signal:controller.signal}).then(asset=>{if(!asset)return;if(gen!==tvGeneration){URL.revokeObjectURL(asset.url);return}tvAssets.set(feature.sha256,asset);tvQueue.insert(asset)}).catch(()=>{}).finally(()=>{if(tvFeatureLoading===controller)tvFeatureLoading=null})}const items=feed.headlines.map(h=>h.category+' | '+h.title+' • '+h.source);if(newsTicker?.items?.length){applyNewsTicker(castNewsState(items));schedulePublish()}}catch{}finally{tvFetching=false}})()}}
 function advanceTv(fallback=false){const old=tvQueue.current();fallback?tvQueue.fallback():tvQueue.advance();tvStall.reset();if(tvPrepared?.standby)URL.revokeObjectURL(tvPrepared.url);tvPrepared=null;if(old.kind&&tvAssets.has(old.id)){URL.revokeObjectURL(old.url);/* keep seen id to prevent replay; remove URL only */tvAssets.set(old.id,{url:''})}}
 function resolveBulletinMedia(){if(bulletinKind==='schedule'){syncTv();const p=tvQueue.current();if(tvPrepared?.key!==p.key)tvPrepared=tvStandby.take(p);void tvStandby.prime(tvQueue.nextArchive());const media=tvPrepared;
 if(tvStall.check(p.key,bulletinPlayer.video.currentTime,bulletinPlayer.key==='schedule:'+p.key)){advanceTv(true);const next=tvQueue.current();tvPrepared=tvStandby.take(next);return {url:tvPrepared.url,key:'schedule:'+next.key,name:next.title,startAt:0}}
 return {url:media.url,key:'schedule:'+p.key,name:p.title,startAt:0}}
 const selected=bulletinKind.startsWith('program-')?TV_LIBRARY[bulletinKind.slice(8)]:null;if(selected)return {url:selected.url,key:bulletinKind+':'+bulletinStartedAt,name:selected.title+' · ARŞİV',startAt:0};return {url:bulletinKind==='local'?bulletinLocalURL:CAST_BULLETIN_URL,key:bulletinKind+':'+bulletinStartedAt,name:'HABER BÜLTENİ',startAt:0}}
 function bulletinMatchContext(){const m=currentOverlay();return {running:manual?control.running:m?.status==='live'&&!/DEVRE|MAÇ SONU/i.test(m?.minute||''),phase:manual?control.phase:m?.status==='finished'?'end':m?.status==='scheduled'?'ready':/DEVRE|^İY$/i.test(m?.minute||'')?'half':'first',scene:scene.value}}
 async function startBulletin(kind='bundled'){
  if(captureOnly()||kind==='local'&&(hybridDesk()||!bulletinLocalURL))return;
  const {running,phase,scene:chosen}=bulletinMatchContext();if(!presentationMode({running,phase,scene:chosen,magazine:true}).panel||replay.status().active||adMode){bulletinStatus.textContent='Haber için maç öncesi, devre arası veya maç sonunu bekleyin.';return}
  const c=bulletinMatchContext();if(!active||!presentationMode({...c,magazine:true}).panel)return;
  tvRemotePanel.stopHost();bulletinPlayer.reset();resetTv();bulletinVisible=false;bulletinLiveListen=false;bulletinKind=kind;bulletinStartedAt=Date.now();void keepAwake();magazineEnabled=true;paintMag();paintBulletin();schedulePublish();bulletinStatus.textContent=hybridDesk()?'Haber isteği telefon yayıncısına gönderildi; telefonun haber sesini hazır etmesi gerekli.':'Haber bülteni yükleniyor…';closeToolDialog();
  if(!hybridDesk()){bulletinVisible=true;const media=resolveBulletinMedia();void bulletinPlayer.begin(media.url,media.key,{fromGesture:true,listen:bulletinMonitor.e.checked&&!yt?.isPublishing?.(),startAt:media.startAt,name:media.name,continuous:bulletinKind==='schedule'})}
 }
 function currentBulletin({clockRunning,clockPhase,programScene,isReplay,remoteFresh}){
  if(hybridDesk())return null;
  const panel=remoteFresh&&presentationMode({running:clockRunning,phase:clockPhase,scene:programScene,magazine:magazineEnabled}).panel;
  if(!bulletinAllowed({startedAt:bulletinStartedAt,running:clockRunning,panel,replaying:isReplay,advertising:!!adMode})){if(bulletinStartedAt)stopBulletin(false);bulletinVisible=false;return null}
  bulletinVisible=true;const media=resolveBulletinMedia();if(!media.url){bulletinStatus.textContent='Seçilen yerel haber videosu bu cihazda bulunmuyor.';stopBulletin(false);return null}
  void bulletinPlayer.begin(media.url,media.key,{startAt:media.startAt,name:media.name,continuous:bulletinKind==='schedule'});bulletinPlayer.monitor(bulletinMonitor.e.checked&&(!yt?.isPublishing?.()||bulletinLiveListen&&!!bulletinAudioTrack()));return bulletinPlayer.frame();
 }
 function enableBulletinMonitor(){
  if(hybridDesk()||!bulletinStartedAt){bulletinStatus.textContent='Önce haber videosunu oynatın.';return}
  if(yt?.isPublishing?.()&&!bulletinAudioTrack()){bulletinStatus.textContent='Yayın haber sesi hazır değil. Görüntü ve mikrofon korunuyor.';return}
  bulletinMonitor.e.checked=true;bulletinLiveListen=!!yt?.isPublishing?.();bulletinPlayer.monitor(true,{fromGesture:true});
  if(bulletinLiveListen)bulletinStatus.textContent='Canlı yayın sırasında yankıyı önlemek için kulaklık kullanın.';
 }
 // Only the current TV-only schedule may be advanced, not the match or encoder.
 function remoteTvState(){
  if(cameraOnly||hybridDesk()||captureOnly()||!active||bulletinKind!=='schedule'||!bulletinAirActive()||!bulletinPlayer.armed)return null;
  const current=tvQueue.current(),next=tvQueue.next();
  return {current:{key:current.key,title:current.title},next:next?.title||'',ready:!!next&&(!!next.kind||tvStandby.ready()===next.id),live:livePhase==='live'};
 }
 function remoteTvNext(){if(!remoteTvState()?.ready)return false;bulletinPlayer.reset();advanceTv();return true}
 const tvRemotePanel=createTvRemotePanel(doc,{api:(action,body)=>roomApi(action,body),getState:remoteTvState,next:remoteTvNext});
 const programmeStart=button(doc,'▶ 24 saatlik TV programını başlat',()=>void startBulletin('schedule'),'primary'),programmeSources=node(doc,'a','outline','Program video kaynakları ve lisansları');programmeSources.href=TV_PROGRAM_SOURCES;const programmeSelect=node(doc,'select','');for(const item of Object.values(TV_LIBRARY))programmeSelect.append(option(doc,item.id,item.title+' · '+Math.floor(item.duration/60)+':'+String(item.duration%60).padStart(2,'0')));const programmePick=button(doc,'▶ Seçilen programı oynat',()=>void startBulletin('program-'+programmeSelect.value),'outline');programmeSources.target='_blank';programmeSources.rel='noopener noreferrer';
 const playoutGuide=node(doc,'section','cast-section'),playoutDownload=node(doc,'a','outline','⬇ 24 Saat Mac yayın motorunu indir'),playoutOpen=node(doc,'a','outline','24 saatlik yerel yayın kontrolünü aç');playoutDownload.href='/downloads/KayaliCast24-Mac.zip';playoutDownload.download='KayaliCast24-Mac.zip';playoutOpen.href='http://127.0.0.1:18756/';playoutOpen.target='_blank';playoutOpen.rel='noopener noreferrer';
 playoutGuide.append(node(doc,'h3','','KESİNTİSİZ 24 SAAT • MAC'),node(doc,'p','meta','Yalnızca arşivdeki 24 program tekrar eder; kamera ve mikrofon gerekmez. Bilgisayarda bir kez ücretsiz motoru çalıştır. Yayın verisi doğrudan Mac’ten YouTube’a gider. Uygulama ve telefon kapansa da Mac açık ve internete bağlıyken aktarım sürer. YouTube Studio’da gizli deneme, yayın anahtarı ve otomatik başlat/durdur ayarlarını doğrula. Maç reji sistemi değişmez.'),playoutDownload,playoutOpen);

 const bulletinListen=button(doc,'🔊 Telefonda haber sesini aç',enableBulletinMonitor),bulletinListenQuick=button(doc,'🔊 Haber sesi',enableBulletinMonitor);
 bulletinMonitor.e.addEventListener('change',()=>{if(!bulletinMonitor.e.checked){bulletinLiveListen=false;bulletinPlayer.monitor(false)}else enableBulletinMonitor()});
 const bulletinArm=button(doc,'Haber sesini hazırla',()=>void bulletinPlayer.arm().then(()=>bulletinStatus.textContent='Haber sesi bu yayıncı cihazda hazır.').catch(e=>bulletinStatus.textContent=e.message)),bulletinPick=button(doc,'＋ Yerel haber videosu seç',()=>bulletinFile.click()),bulletinStartDefault=button(doc,'▶ Hazır haber bültenini oynat',()=>void startBulletin(),'primary'),bulletinStartLocal=button(doc,'▶ Seçilen haberi oynat',()=>void startBulletin('local')),bulletinStop=button(doc,'■ Haberi kaldır',()=>stopBulletin());
 bulletinFile.addEventListener('change',()=>{const f=bulletinFile.files?.[0];bulletinFile.value='';if(!f||!f.size||f.size>50_000_000||!/^video\/(mp4|webm|quicktime)$/.test(f.type)){bulletinStatus.textContent='MP4, MOV veya WebM; en fazla 50 MB.';return}if(bulletinStartedAt)stopBulletin();if(bulletinLocalURL)URL.revokeObjectURL(bulletinLocalURL);bulletinLocalURL=URL.createObjectURL(f);bulletinStatus.textContent='Seçildi: '+f.name.slice(0,100)+' · Yalnızca bu cihazda.';paintBulletin()});
 function paintBulletin(){bulletinArm.hidden=hybridDesk();bulletinPick.hidden=hybridDesk();bulletinMonitor.l.hidden=hybridDesk();bulletinListen.hidden=hybridDesk();bulletinListen.disabled=!bulletinStartedAt;bulletinListenQuick.hidden=hybridDesk()||!bulletinStartedAt;bulletinStartLocal.hidden=hybridDesk();bulletinStartLocal.disabled=!bulletinLocalURL;bulletinStop.disabled=!bulletinStartedAt;bulletinStartDefault.setAttribute('aria-pressed',String(!!bulletinStartedAt&&bulletinKind==='bundled'));programmeStart.setAttribute('aria-pressed',String(!!bulletinStartedAt&&bulletinKind==='schedule'))}
 magPanel.append(node(doc,'h3','','SESLİ HABER BÜLTENİ'),node(doc,'p','meta','Hazır Akhisar bülteni büyük TV alanında sesli oynar. Haber bitince, Haberi kaldır tuşuyla veya maç başladığında normal ekrana dönülür. Ortak rejide ses önce yayıncı telefonda hazır olmalı; yerel dosya yalnızca yüklendiği cihazda kullanılır.'),bulletinArm,bulletinFile,bulletinPick,bulletinStartDefault,bulletinStartLocal,bulletinStop,bulletinMonitor.l,bulletinListen,bulletinStatus,bulletinPlayer.video,bulletinPlayer.nativeAudio);magPanel.append(node(doc,'h3','','24 SAAT TV PROGRAMLARI'),node(doc,'p','meta','24 farklı arşiv programı + saatlik bülten. Yayındaki program, doğrulanmış hazır sıra ve yerel yedek arşiv ayrı çalışır. Bir kaynak takılırsa 8 saniye içinde arşiv devreye girer. Maç başlarsa video önceliği kalkar; YouTube yayını ayrıca yönetilir.'),programmeStart,label(doc,'Program arşivi',programmeSelect),programmePick,programmeSources,playoutGuide,tvRemotePanel.element);paintBulletin();
 adPanel.append(node(doc,'h3','','REKLAM / VİDEO MASASI'),node(doc,'p','meta','Logo veya video seç. Maç öncesi ve doğal aralarda 6 sn giriş/çıkış, şeffaf TV logosu, REKLAM ibaresi. YouTube’da üçüncü taraf reklam kuşakları yasaktır; bu alan yalnızca yerel prova içindir. Yayına uygun medya için yukarıdaki TV tanıtım döngüsünü kullan.'),adPicker,adUploadBtn,label(doc,'Reklam medyası',adSelect),clubContentCheck.l,adDelete,adStartBtn,adEndBtn,adSound,adStatus,adVideo);
 sponsorSelect.addEventListener('change',setSponsor);naturalImage('/media/ks-tv-broadcast-logo-transparent.svg',ImageClass,origin).then(i=>{logo=i});
 const board=node(doc,'section','broadcast-operator'),mode=node(doc,'select','');mode.append(option(doc,'manual','Yayın kontrolü (resmî skordan ayrı)'),option(doc,'sync','Kulüpten otomatik skor'));mode.value='manual';
 const scoreLine=node(doc,'div','broadcast-operator-score'),clockLine=node(doc,'div','broadcast-operator-clock'),log=node(doc,'ol','broadcast-event-log');
 const left=node(doc,'strong',''),right=node(doc,'strong',''),numbers=node(doc,'strong',''),timer=node(doc,'strong',''),addedBadge=node(doc,'span','cast-added-badge');addedBadge.hidden=true;scoreLine.append(left,numbers,right);clockLine.append(timer,addedBadge);
 const clockBtn=button(doc,'▶ Kronometre',()=>{if(!currentMatch()){msg.textContent='Önce Ayar bölümünden karşılaşma seçin.';return}if(manual){control.toggle();if(control.running){scene.value='camera';lineupStartedAt=lineupCloseAt=0}updateBoard()}});
 const minute=node(doc,'input','');minute.type='number';minute.min='0';minute.max='180';minute.step='1';minute.placeholder='Dakika';minute.inputMode='numeric';
 const adjustMinute=button(doc,'Dakikayı ayarla',()=>{if(manual&&minute.value!==''&&control.setMinute(+minute.value)){minute.value='';updateBoard()}else msg.textContent='0–180 arasında dakika girin.'});
 const actions=node(doc,'div','broadcast-control-actions');
 const rosters={home:{field:[],bench:[],pool:[]},away:{field:[],bench:[],pool:[]}},teamUI={};
 const sideActions=['home','away'].map((side,index)=>{
  const group=node(doc,'div','broadcast-team-actions'),player=node(doc,'select','cast-player'),out=node(doc,'select','cast-out'),incoming=node(doc,'select','cast-in'),manualName=node(doc,'input','cast-player-name'),rosterEdit=node(doc,'details','cast-roster-editor'),first=node(doc,'textarea',''),subs=node(doc,'textarea','');
  manualName.placeholder='Listede yoksa isim';manualName.maxLength=80;first.placeholder='Her satıra forma no ve oyuncu';subs.placeholder='Her satıra yedek oyuncu';first.rows=4;subs.rows=4;
  const paper=node(doc,'div','cast-esame-paper'),pasteBox=node(doc,'details','cast-esame-paste');
  const sheets=[];
  function createSheet(title,target,min,max){
   const panel=node(doc,'section','cast-esame-sheet'),table=node(doc,'table','cast-esame-table'),head=node(doc,'thead'),header=node(doc,'tr'),body=node(doc,'tbody'),count=node(doc,'span','cast-esame-count');
   header.append(node(doc,'th','','Sıra'),node(doc,'th','','F. No'),node(doc,'th','','Adı Soyadı'));head.append(header);table.append(head,body);
   const heading=node(doc,'h4','',title+' ');heading.append(count);panel.append(heading,table);paper.append(panel);
   function write(){const rows=[...body.rows].map(tr=>{const [num,name]=tr.querySelectorAll('input');return [num.value.trim(),name.value.trim()].filter(Boolean).join(' ')}).filter(Boolean);target.value=rows.join('\n');count.textContent=rows.length+(max===11?'/11':'');}
   function addRow(value=''){
    const tr=node(doc,'tr'),i=body.rows.length+1,number=node(doc,'input','cast-esame-number'),name=node(doc,'input','cast-esame-name'),numberCell=node(doc,'td'),nameCell=node(doc,'td');
    number.type='text';number.inputMode='numeric';number.maxLength=2;number.placeholder='—';number.setAttribute('aria-label',title+' '+i+' forma numarası');
    name.type='text';name.maxLength=77;name.placeholder='Futbolcu';name.setAttribute('aria-label',title+' '+i+' adı soyadı');
    const m=String(value).match(/^(\d{1,2})(?:\s*[.\-) ]\s*(.*))?$/u);if(m){number.value=m[1];name.value=m[2]||''}else name.value=value;
    number.addEventListener('input',()=>{number.value=number.value.replace(/[^0-9]/g,'').slice(0,2);write()});name.addEventListener('input',write);
    numberCell.append(number);nameCell.append(name);tr.append(node(doc,'td','cast-esame-order',String(i)),numberCell,nameCell);body.append(tr);
   }
   function sync(){const rows=parseRoster(target.value);body.replaceChildren();for(let i=0;i<Math.min(max,Math.max(min,rows.length));i++)addRow(rows[i]||'');count.textContent=rows.length+(max===11?'/11':'')}
   if(max>11)panel.append(button(doc,'+ Yedek satırı ekle',()=>{if(body.rows.length<max)addRow()}));
   target.addEventListener('input',sync);sheets.push({sync,valid:()=>[...body.rows].every(tr=>{const [n,v]=tr.querySelectorAll('input');return !n.value||!!v.value.trim()})});sync();
  }
  createSheet('İlk 11',first,11,11);createSheet('Yedekler',subs,7,40);
  function syncSheets(){for(const sheet of sheets)sheet.sync()}
  pasteBox.append(node(doc,'summary','','Listeyi metin olarak yapıştır / düzenle'),label(doc,'İlk 11 (her satıra bir oyuncu)',first),label(doc,'Yedekler (her satıra bir oyuncu)',subs));
  const ocrKind=node(doc,'select'),ocrCamera=node(doc,'input'),ocrGallery=node(doc,'input'),ocrStatus=node(doc,'p','meta','Fotoğrafı cihazında okur; önce isimleri doğrula.');ocrStatus.setAttribute('role','status');ocrStatus.setAttribute('aria-live','polite');ocrKind.append(option(doc,'all','Tüm esame (İlk 11 + yedekler)'),option(doc,'first','Yalnızca ilk 11'),option(doc,'bench','Yalnızca yedekler'));for(const input of [ocrCamera,ocrGallery]){input.type='file';input.accept='image/*,.heic,.heif';input.className='cast-esame-native-input'}ocrCamera.setAttribute('capture','environment');
  const photoPickers=node(doc,'div','cast-esame-pickers');
  function nativePicker(title,input){const l=node(doc,'label','cast-esame-picker'),caption=node(doc,'span','',title);input.setAttribute('aria-label',title);l.append(caption,input);return l}
  photoPickers.append(nativePicker('📷 Esame fotoğrafı çek',ocrCamera),nativePicker('Galeriden esame seç',ocrGallery));
  let reading=false;async function scan(input){const file=input.files?.[0];if(!file)return;if(reading){ocrStatus.textContent='Önce mevcut fotoğrafın okunmasını bekleyin.';input.value='';return}if(!manual){ocrStatus.textContent='Ayar bölümünden yayın kontrolünü seçin.';input.value='';return}if(!currentMatch()){ocrStatus.textContent='Önce karşılaşma seçin.';input.value='';return}reading=true;const id=select.value,kind=ocrKind.value;ocrStatus.textContent='Esame okunuyor…';try{const opts={document:doc,kind,ImageClass,onProgress:(p,label)=>ocrStatus.textContent=(label||'Esame okunuyor')+'… %'+p};const full=kind==='all'?await readFullEsamePhoto(file,opts):null;let rows=full?[...full.field,...full.bench]:await readEsamePhoto(file,opts);if(!active)return;if(select.value!==id||!manual){ocrStatus.textContent='Maç veya yayın modu değişti; fotoğrafı yeniden seçin.';return}const names=list=>clubSide(currentMatch()?.[side])?normalizeKnownEsame(list,players):list;if(full){first.value=names(full.field).join('\n');subs.value=names(full.bench).join('\n')}else{const target=kind==='first'?first:subs;target.value=names(rows).join('\n')}syncSheets();ocrStatus.textContent=rows.length+' oyuncu okundu. '+(full?(full.explicit?'Kâğıttaki ilk 11 ve yedekler başlıklarına göre ayrıldı. ':'Başlıklar ayırt edilemedi; ilk 11 satır ve kalanlar önizleme olarak ayrıldı. '):kind==='first'&&rows.length!==11?'Eksik kadroyu kaydedebilirsin. ':'')+'İsim ve numaraları kontrol edip Kadroyu uygula.'}catch(e){ocrStatus.textContent='Okuma sorunu: '+e.message+' Elle de düzenleyebilirsin.'}finally{reading=false;input.value=''}}
  ocrCamera.onchange=()=>scan(ocrCamera);ocrGallery.onchange=()=>scan(ocrGallery);
  const poolSelect=node(doc,'select','cast-roster-pool'),poolInfo=node(doc,'p','meta',''),loadAll=button(doc,'Kayıtlı tüm futbolcuları yükle',()=>{if(!manual||!currentMatch())return;const m=currentMatch();if(!clubSide(m[side])){ocrStatus.textContent='Rakip takımın esame fotoğrafını tek seferde okut.';return}const known=rosterForMatch(m,side,players).pool;const r=rosters[side];r.pool=mergeRosterPool(r.field,r.bench,known,r.pool);saveRosters();populateRoster(side);ocrStatus.textContent=r.pool.length+' futbolcu seçime hazır. İlk 11 ve yedekleri aşağıdan belirleyebilirsin.';updateBoard()});
  function assignFromPool(target){const row=poolSelect.value;if(!row)return;const other=target===first?subs:first,prior=parseRoster(target.value);if(target===first&&prior.length>=11&&!prior.some(p=>rosterIdentity(p)===rosterIdentity(row))){ocrStatus.textContent='İlk 11 dolu; oyuncuyu yedeklere ekle veya bir oyuncuyu çıkar.';return}target.value=mergeRosterPool(prior,[row]).join('\n');other.value=parseRoster(other.value).filter(p=>rosterIdentity(p)!==rosterIdentity(row)).join('\n');syncSheets();ocrStatus.textContent='Oyuncu eklendi. Kadroyu uygula ile kaydet.'}
  rosterEdit.append(node(doc,'summary','','Esame fotoğrafı / kadro'),node(doc,'p','meta','F.NO ve AD SOYAD sütunlarını tek fotoğrafta okut. İlk 11 ve yedekleri kâğıttaki gibi kontrol et. Kimlik/lisans sütunlarını paylaşma.'),label(doc,'Fotoğraf türü',ocrKind),photoPickers,ocrStatus,loadAll,poolInfo,label(doc,'Kayıtlı oyuncu seç',poolSelect),button(doc,'İlk 11’e ekle',()=>assignFromPool(first)),button(doc,'Yedeklere ekle',()=>assignFromPool(subs)),paper,pasteBox,button(doc,'Kadroyu uygula',()=>{if(!manual){ocrStatus.textContent='Ayar bölümünden yerel yayın kontrolünü seç.';return}if(reading){ocrStatus.textContent='Fotoğrafın okunmasını bekle.';return}if(sheets.some(x=>!x.valid())){ocrStatus.textContent='Forma numarası girilen satıra oyuncu adını da yaz.';return}const field=parseRoster(first.value),bench=parseRoster(subs.value).filter(p=>!field.some(f=>rosterIdentity(f)===rosterIdentity(p)));if(new Set(field.map(rosterIdentity)).size!==field.length||new Set(bench.map(rosterIdentity)).size!==bench.length){ocrStatus.textContent='Aynı oyuncu listede iki kez bulunuyor; düzelt.';return}if(field.length>11){ocrStatus.textContent='Sahada en fazla 11 oyuncu bulunabilir; fazlalıkları yedeklere taşı.';return}const numbers=[...field,...bench].map(p=>p.match(/^(\d{1,2})\s/)?.[1]).filter(Boolean).map(Number);if(new Set(numbers).size!==numbers.length){ocrStatus.textContent='Aynı forma numarası iki kez yazılmış; düzelt.';return}rosters[side]={field,bench,pool:mergeRosterPool(field,bench,rosters[side].pool)};saveRosters();populateRoster(side);ocrStatus.textContent='Kadro uygulandı: '+field.length+'/11 · '+bench.length+' yedek. '+(field.length===11?'İlk 11 tuşuyla ekrana getir.':'Eksik kadro; eklenen isimleri olaylarda seçebilirsin. Kalanları sonra ekle.');msg.textContent=ocrStatus.textContent;updateBoard();closeToolDialog()}));
  const selection=node(doc,'div','cast-player-selection');selection.append(label(doc,'Olayın oyuncusu',player),manualName);
  const subRow=node(doc,'div','cast-sub-row');subRow.append(label(doc,'Çıkan',out),label(doc,'Giren',incoming),button(doc,'⇄ Değişikliği uygula',()=>{if(!manual)return;const r=substituteRoster(rosters[side],out.value,incoming.value);if(!r){msg.textContent='Giren ve çıkan oyuncuyu doğrulanmış kadrodan seçin.';return}const caption='⇄ '+playerName(out.value)+' ÇIKTI · '+playerName(incoming.value)+' GİRDİ';rosters[side]=r;first.value=r.field.join('\n');subs.value=r.bench.join('\n');control.event(caption,side);flashEvent(side,caption,{kind:'substitution',side,incoming:playerName(incoming.value),outgoing:playerName(out.value)});recordImportantEvent('substitution',caption,side);saveRosters();populateRoster(side);updateBoard()}));
  const eventButtons=node(doc,'div','cast-event-buttons');const shortLabels=['Gol','Pen. gol','Kendi k.','İptal','🟨 Sarı','2. sarı','🟥 Kırmızı','Penaltı','Pen. kaçtı','Pen. kurt.','Şut +','Şut −','Blok','Direk','Kurtarış','Korner','Ofsayt','Faul','Serbest','Taç','Aut','Sakatlık','Tedavi','İncele','Başlat'];const microLabels=['Gol','Pen+','K.K.','İptal','Sarı','2.Sarı','Kırm.','Pen.','Pen−','Pen K.','Şut+','Şut−','Blok','Direk','Kurt.','Korn.','Ofs.','Faul','Serb.','Taç','Aut','Sakat.','Tedav.','İncel.','Başla'];for(const [id,caption,graphicTitle] of CAST_EVENTS){eventButtons.append(button(doc,caption,()=>{if(!manual)return;if(!currentMatch()){msg.textContent='Önce Ayar bölümünden karşılaşma seçin.';return}const name=playerName(manualName.value||player.value);const eventTitle=graphicTitle+(name?' · '+name:'');if(id==='goal'||id==='penaltyGoal'||id==='ownGoal'){const awarded=id==='ownGoal'?(side==='home'?'away':'home'):side;if(control.adjust(awarded,1,name,graphicTitle)){scene.value='camera';if(control.phase==='ready')control.phase='first';goalText=name?eventTitle:graphicTitle+' · Golcü henüz belli değil';goalDeadline=Date.now()+7000;eventBanner='';eventUntil=0;eventVisual=null;recordImportantEvent(id,eventTitle,awarded)}}else if(id==='disallowed'){if(control.adjust(side,-1)){goalText='';goalDeadline=0;flashEvent(side,eventTitle)}else{control.event(graphicTitle,side);flashEvent(side,eventTitle)}recordImportantEvent(id,eventTitle,side)}else{control.event(eventTitle,side);if(id==='red'||id==='secondYellow')control.dismiss(side);flashEvent(side,eventTitle,['yellow','secondYellow','red'].includes(id)?{kind:id,side,player:name}:null);recordImportantEvent(id,eventTitle,side)}manualName.value='';updateBoard()},['goal','penaltyGoal','ownGoal'].includes(id)?'broadcast-goal':'outline'))}
  const scorerCorrection=button(doc,'Golcüyü düzelt',()=>{if(!manual)return;const name=playerName(manualName.value||player.value);if(!name||!control.goal||control.goal.side!==side){msg.textContent='Son golün oyuncusunu ve doğru takımı seçin.';return}const label=control.goal.label||'GOL';control.goal={...control.goal,player:name,until:control.now()+7000};goalText=label+' · '+name;goalDeadline=Math.max(Date.now()+1800,goalDeadline);eventBanner='';eventUntil=0;eventVisual=null;control.event('Golcü düzeltildi • '+name,side);updateBoard()});eventButtons.append(scorerCorrection);
 const correction=button(doc,'− Skor düzelt',()=>{if(manual&&control.adjust(side,-1)){flashEvent(side,'SKOR DÜZELTİLDİ');updateBoard()}});eventButtons.append(correction);for(const [i,b] of [...eventButtons.children].entries()){b.dataset.short=shortLabels[i]??(i===shortLabels.length?'Golcü düz.':'Skor −');b.dataset.micro=microLabels[i]??(i===shortLabels.length?'G.Düz.':'Skor−');b.title=b.textContent;b.setAttribute('aria-label',b.textContent)}
 const subBtn=subRow.querySelector('button');subBtn.dataset.micro='⇄ Değiş';subBtn.setAttribute('aria-label',subBtn.textContent);subBtn.title=subBtn.textContent;
 const rosterOpen=button(doc,'📋 Esame / kadro',()=>openTool(side==='home'?'rosterHome':'rosterAway'));rosterEdit.open=true;
 group.append(node(doc,'b','',index?'Deplasman':'Ev sahibi'),selection,eventButtons,subRow,rosterOpen);for(const field of [player,out,incoming])field.addEventListener('change',()=>{if(role==='director'&&!layout.phone)field.blur()});teamUI[side]={eventButtons:[...eventButtons.children],subBtn,scorerCorrection,player,manualName,out,incoming,first,subs,rosterEdit,poolSelect,poolInfo,loadAll,syncSheets,goalButton:eventButtons.firstElementChild,yellowButton:eventButtons.children[4],redButton:eventButtons.children[6],secondYellowButton:eventButtons.children[5],correction};return group;
 });
 function fillSelect(sel,rows,title){const old=sel.value;sel.replaceChildren(option(doc,'',title),...rows.map(p=>option(doc,p,p)));if(rows.includes(old))sel.value=old}
 function populateRoster(side){const ui=teamUI[side],r=rosters[side];ui.rosterRevision=(ui.rosterRevision||0)+1;fillSelect(ui.player,mergeRosterPool(r.field,r.bench,r.pool),'Oyuncu seç (isteğe bağlı)');fillSelect(ui.poolSelect,r.pool,'Futbolcu seç');ui.poolInfo.textContent=r.pool.length+' oyuncu kayıtlı · '+r.field.length+'/11 sahada · '+r.bench.length+' yedek';ui.loadAll.hidden=!clubSide(currentMatch()?.[side]);ui.syncSheets();fillSelect(ui.out,r.field,'Çıkan oyuncu');fillSelect(ui.incoming,r.bench,'Giren oyuncu')}
 function saveRosters(){const m=currentMatch();if(!m)return;try{sessionStorage.setItem('ks-cast-roster-'+m.id,JSON.stringify(Object.fromEntries(['home','away'].map(side=>[side,{field:rosters[side].field,bench:rosters[side].bench,pool:rosters[side].pool}]))))}catch{}}
 function resetRosters(){const m=currentMatch();let saved=null;try{saved=JSON.parse(sessionStorage.getItem('ks-cast-roster-'+m?.id)||'null')}catch{};for(const side of ['home','away']){rosters[side]=rosterForMatch(m,side,players);if(saved?.[side]&&Array.isArray(saved[side].field)&&Array.isArray(saved[side].bench)){const field=parseRoster(saved[side].field.join('\n')),bench=parseRoster(saved[side].bench.join('\n'));rosters[side]={field,bench,pool:mergeRosterPool(field,bench,Array.isArray(saved[side].pool)?saved[side].pool:[],rosters[side].pool)}}teamUI[side].first.value=rosters[side].field.join('\n');teamUI[side].subs.value=rosters[side].bench.join('\n');populateRoster(side)}const kits=teamKits.get(m?.id);homeColor.value=kits?.home||(clubSide(m?.home)?'#ad142e':'#24252b');awayColor.value=kits?.away||(clubSide(m?.away)?'#ad142e':'#f5f5f5');goalText='';goalDeadline=0;eventVisual=null;eventBanner='';eventUntil=0}

 for(const [phase,caption] of [['first','İlk yarı'],['half','Devre arası'],['second','2. yarı'],['end','Maç sonu']])actions.append(button(doc,caption,()=>{if(manual&&control.phase!==phase){control.setPhase(phase);magazineStart=Date.now();scene.value=phase==='half'?'half':phase==='end'?'end':'camera';updateBoard()}}));
 const added=node(doc,'input','');added.type='number';added.min='0';added.max='30';added.placeholder='+ dk';added.inputMode='numeric';const addedBtn=button(doc,'İlave süreyi uygula',()=>{if(!manual||added.value===''||+added.value<0||+added.value>30){msg.textContent='İlave süre için 0–30 arasında dakika girin.';return}if(!control.setAddedMinutes(Math.floor(+added.value)))return;added.value='';updateBoard()});actions.append(added,addedBtn);for(const [i,b] of [...actions.querySelectorAll('button')].entries()){b.dataset.micro=['İlk','Devre','2.Yarı','Son','Uzat.'][i];b.title=b.textContent;b.setAttribute('aria-label',b.textContent)}
 const mute=button(doc,'🎙 Mikrofonu kapat',toggleMic);
 const sceneBar=node(doc,'div','broadcast-scene-bar');for(const [v,t] of [['camera','Kamera'],['ready','Birazdan'],['lineup','İlk 11'],['half','Devre arası'],['sponsor','Sponsor logosu'],['end','Maç sonu']])sceneBar.append(button(doc,t,()=>{if(v==='sponsor'){openTool('sponsor');return}if(v==='lineup'){if(scene.value==='lineup'){if(!lineupCloseAt)lineupCloseAt=Date.now()}else{lineupStartedAt=Date.now();lineupCloseAt=0;scene.value=v}}else{scene.value=v;lineupStartedAt=lineupCloseAt=0}updateBoard()}));
 const localControls=node(doc,'div','broadcast-manual-controls'),teamsGrid=node(doc,'div','cast-two-teams');teamsGrid.append(...sideActions);localControls.append(clockLine,actions,node(doc,'div','broadcast-minute-row'),teamsGrid);localControls.querySelector('.broadcast-minute-row').append(clockBtn,minute,adjustMinute);localControls.hidden=false;
 const sourceNote=node(doc,'p','meta','Otomatik mod kulüp verisini okur. Yayın grafikleri ayrı tutulur; resmî skor veya bildirimleri değiştirmez.');
 board.append(node(doc,'h3','','MAÇ YAYIN KONTROLÜ'),scoreLine,localControls);
 function currentMatch(){if(role==='camera'&&roomMatch?.id===select.value)return {...roomMatch,...(hybridPhone()?teamNames.get(roomMatch.id):{})};const m=getMatches().find(x=>x.id===select.value)||matches.find(x=>x.id===select.value)||(customMatch?.id===select.value?customMatch:null)||(roomMatch?.id===select.value?roomMatch:null);return m?{...m,...teamNames.get(m.id)}:null}
 function recordImportantEvent(id,title,side){if(adMode||captureOnly()||hybridDesk()||!IMPORTANT_CAST_EVENTS.has(id))return;const m=currentMatch(),isGoal=['goal','penaltyGoal','ownGoal'].includes(id);const clipId=eventArchive.mark({priority:isGoal,label:title+' · '+(m?.[side]||''),match:m?m.home+' – '+m.away:'',minute:control.clock});if(isGoal){lastGoalReplayId=clipId||null;paintReplay(replay.status())}if(clipId)msg.textContent='Önemli an kaydediliyor · Kayıt bölümünden izle.'}
 function flashEvent(side,title,visual=null){eventVisual=visual;const m=currentMatch();goalText='';goalDeadline=0;control.goal=null;eventBanner=(title+' • '+(side==='home'?m?.home||'Ev sahibi':m?.away||'Deplasman')).slice(0,200);eventUntil=Date.now()+6500}
 function currentOverlay(){const m=currentMatch();if(!m)return m;const v=manual?control.overlay(m):m;if(!manual)return v;return {...v,homeLineup:rosters.home.field.join('\n'),awayLineup:rosters.away.field.join('\n'),homeSubstitutes:rosters.home.bench.join('\n'),awaySubstitutes:rosters.away.bench.join('\n')}}
 function updateBoard(){const m=currentOverlay(),v=broadcastScore(m);overlayURL.value=room?origin+'/cast-overlay.html#room='+room:castOverlayURL(origin,currentMatch());left.textContent=v.home;right.textContent=v.away;sideActions[0].querySelector('b').textContent=v.home;sideActions[1].querySelector('b').textContent=v.away;numbers.textContent=v.score;timer.textContent=manual?control.clock:v.time;addedBadge.hidden=!v.addedMinutes;addedBadge.textContent=v.addedMinutes?'+'+v.addedMinutes:'';for(const b of localControls.querySelectorAll('button,input,select,textarea'))b.disabled=!manual;for(const ui of Object.values(teamUI))for(const b of ui.rosterEdit.querySelectorAll('button,input,select,textarea'))if(b.disabled===manual)b.disabled=!manual;clockBtn.textContent=control.running?'⏸ Duraklat':'▶ Kronometre';clockBtn.disabled=!manual||control.phase==='half'||control.phase==='end';log.replaceChildren(...control.events.slice(0,10).map(event=>node(doc,'li','',event.minute+' • '+event.label+(event.side?' • '+(event.side==='home'?m?.home:m?.away):''))));schedulePublish();}
 async function loadCrests(){const id=select.value,m=currentMatch();homeCrest=awayCrest=null;if(!m)return;const [home,away]=await Promise.all([naturalImage(crestFor(m.home),ImageClass,origin),naturalImage(crestFor(m.away),ImageClass,origin)]);const latest=currentMatch();if(select.value===id&&latest?.home===m.home&&latest?.away===m.away){homeCrest=home;awayCrest=away}}
 select.addEventListener('change',()=>{lastGoalReplayId=null;replay.detach();cleanAttached=false;control.reset(currentMatch());magazineStart=Date.now();resetRosters();syncTeamInputs();updateBoard();void loadCrests()});
 mode.addEventListener('change',()=>{manual=mode.value==='manual';if(manual){control.reset(currentMatch());resetRosters();msg.textContent='Yerel yayın kontrolleri etkin.'}else msg.textContent='Kulüpten otomatik skor seçildi. Maç tuşları için Ayar → Yayın kontrolü.';updateBoard()});
 let lastCameraPaint=0,lineupStartedAt=0,lineupCloseAt=0,lastPhaseGraphic='',phaseGraphicStartedAt=0;
 function syncLineup(now=Date.now()){
  if(scene.value!=='lineup'){lineupStartedAt=lineupCloseAt=0;return null}
  if(!lineupStartedAt)lineupStartedAt=now;
  const motion=lineupMotion(lineupStartedAt,lineupCloseAt,now);
  if(motion.done&&!captureOnly()&&!hybridDesk()){scene.value='camera';lineupStartedAt=lineupCloseAt=0;updateBoard()}
  return motion;
 }
 let encoderRenderAt=-Infinity,lastHUDPaint=-Infinity;
 function renderProgramFrame(now=0,force=false){
  if(!active)return;
  if(hybridDesk()){
   if(now-lastCameraPaint>300){lastCameraPaint=now;paintCameraTiles()}
   if(now-lastDraw<1000/30-1)return;lastDraw=now;
   if(sourceReady(directorVideos[1])&&statesBySlot[1]?.program){drawCleanCamera(canvas,directorVideos[1])}
   else{const ctx=canvas.getContext('2d');if(ctx){ctx.fillStyle='#15171a';ctx.fillRect(0,0,canvas.width,canvas.height);text(ctx,'TELEFON PROGRAM GÖRÜNTÜSÜ BEKLENİYOR',canvas.width/2,canvas.height/2,24,'#fff','center')}}
   return;
  }
  if(role==='camera'&&!publishingCamera){
   if(videoEnabled&&sourceReady(video)){drawCleanCamera(canvas,video)}
   else{const ctx=canvas.getContext('2d');if(ctx){ctx.fillStyle='#15171a';ctx.fillRect(0,0,canvas.width,canvas.height);text(ctx,'KAMERA '+cameraNumber+' · '+(stream?'GÖRÜNTÜ KAPALI':'KAMERA BEKLENİYOR'),canvas.width/2,canvas.height/2,28,'#fff','center')}}
   return;
  }
  if(role==='director'&&now-lastCameraPaint>300){paintCameraTiles();lastCameraPaint=now}
  if(!force&&now-lastDraw<1000/(programProfile?.frameRate||30)-1)return;lastDraw=now;
  const live=currentVideo(),m=currentOverlay(),liveReady=sourceReady(live);
  if((role!=='camera'||publishingCamera)&&liveReady){if(!cleanCanvas.width){cleanCanvas.width=854;cleanCanvas.height=480;lastCleanDraw=-Infinity}if((!cleanAttached||now-lastCleanDraw>=95)&&drawCleanCamera(cleanCanvas,live)){lastCleanDraw=now;
   if(!cleanAttached){cleanAttached=true;replay.attach(cleanCanvas)}
   void replay.captureNow();
  }}else if(cleanAttached){if(replay.status().active){if(cleanCanvas.width)cleanCanvas.width=cleanCanvas.height=0}else{replay.detach();cleanAttached=false}}
  const rs=replay.status(),isReplay=!captureOnly()&&rs.mode==='replay';
  const clockRunning=manual?control.running:m?.status==='live'&&!/DEVRE|MAÇ SONU/i.test(m?.minute||''),clockPhase=manual?control.phase:m?.status==='finished'?'end':m?.status==='scheduled'?'ready':/DEVRE|^İY$/i.test(m?.minute||'')?'half':'first';if(clockRunning&&!wasClockRunning)scoreStarted=now;wasClockRunning=clockRunning;
  const motion=syncLineup(),remoteFresh=role==='local'||publishingCamera||Date.now()-remoteSeen<15000,programScene=remoteFresh?scene.value:'camera';
  if(programScene!==lastPhaseGraphic){lastPhaseGraphic=programScene;phaseGraphicStartedAt=now}
  const newsVideoFrame=currentBulletin({clockRunning,clockPhase,programScene,isReplay,remoteFresh}),displayedSponsor=programSponsor(clockRunning),showcase=currentShowcase({clockRunning,clockPhase,programScene,isReplay:isReplay||!!newsVideoFrame});
  drawBroadcastFrame(canvas,{test:!['buffering','starting','live'].includes(livePhase),video:liveReady?live:null,replayFrame:isReplay?replay.canvas:null,replayKind:rs.kind,previewLabel:role==='director'&&!liveReady?'REJİ KAMERA BEKLENİYOR':'',match:m,logo,sponsor:(showcaseEnabled||showcaseLocalPreview)&&!adMode?null:displayedSponsor.image,showcase,bulletin:newsVideoFrame,tvStats:bulletinAirActive(),adMode:role==='local'&&!isReplay?adMode:'',adVideo:adSource==='video'?adVideo:null,scene:programScene,lineupElapsed:motion?.elapsed||0,lineupAnimationMs:motion?.animationMs||0,phaseElapsed:Math.max(0,now-phaseGraphicStartedAt),score:remoteFresh&&score.e.checked,showLogo:remoteFresh&&logoToggle.e.checked,showSponsor:remoteFresh&&sponsorToggle.e.checked,sponsorName:remoteFresh?displayedSponsor.name:'',goal:!isReplay&&manual&&Date.now()<goalDeadline?control.activeGoal():'',goalText,goalRemaining:Math.max(0,goalDeadline-Date.now()),homeCrest,awayCrest,eventBanner:!isReplay&&Date.now()<eventUntil?eventBanner:'',eventGraphic:!isReplay&&Date.now()<eventUntil?eventVisual:null,redCards:manual?control.redCards:null,lowerThird:remoteFresh?lowerThird:'',newsTicker:remoteFresh?newsTicker:null,clockRunning:remoteFresh&&clockRunning,clockPhase,magazineEnabled:remoteFresh&&magazineEnabled,magazineSponsors,magazineCaption,magazineTitle,magazinePagesData:leaguePages,magazineStartedAt:magazineStart,scoreScale,scoreAlpha,scoreElapsed:now-scoreStarted,graphic:graphic.value,homeColor:homeColor.value,awayColor:awayColor.value});
  drawProgramPreview(now);
 }
 function draw(now=0){
  if(root.isConnected&&!loaded){loaded=true;doc.body.append(fallbackBackdrop,roomDialog,toolDialog);applyLayout({type:'enter',phone:!!phoneMedia?.matches,landscape:!!landscapeMedia?.matches&&!!phoneMedia?.matches});if(!layout.full)applyLayout({type:'toggle'});if(cameraOnly){openRoomDialog();if(initialPairing){const code=initialPairing;initialPairing='';void connectCameraRoom(code).then(ok=>{if(ok)closeRoomDialog()})}}}
  if(!active)return;if(detachedWindow?.closed)closeDetachedMonitor();if(adMode&&control.running)stopAd(true);
  if(!['buffering','starting','live'].includes(livePhase)||!yt?.isLocalPublishing?.()||now-encoderRenderAt>1000)renderProgramFrame(now);
  if(now-lastHUDPaint>=100){lastHUDPaint=now;const m=currentOverlay();for(const b of sceneBar.querySelectorAll('button'))b.classList.toggle('cast-scene-active',b.textContent===scene.options[scene.selectedIndex]?.textContent);
  sceneStatus.textContent=(livePhase==='live'?'🔴 YOUTUBE CANLI · ':livePhase!=='idle'?'YOUTUBE · ':'')+(replay.status().mode==='replay'?'TEKRAR · ':'')+(adMode?'REKLAM PROVASI · ':'')+(clip?'KAYIT · ':role==='director'?(selectedCamera?'KAMERA '+selectedCamera+' · ':'REJİ · '):role==='camera'?'KAMERA '+cameraNumber+'/REJİ · ':'PROVA · ')+(scene.options[scene.selectedIndex]?.textContent||'');
  if(previewFull)paintPreviewHUD();
  const display=broadcastScore(m),clock=(manual?control.clock:display.time)+'|'+display.score+'|'+(display.addedMinutes||0);if(clock!==lastClock){lastClock=clock;updateBoard()}}animation=requestAnimationFrame(draw)
 }
 // Reji room: registered authenticated cameras and director share CAS-protected controls. OBS reads a
 // time-limited graphics capability URL. Nothing touches the official match or starts YouTube.
 // Native dialog is in the browser's top layer: the virtual landscape transform
 // cannot rotate the editable field or interfere with the iOS keyboard.
 const roomPanel=node(doc,'section','cast-section cast-room-panel'),roomStatus=node(doc,'p','meta','Oda kapalı. Reji ve kamera cihazlarında uygulamayı açın.'),roomInput=node(doc,'input','cast-room-input'),roomCodeBox=node(doc,'output','cast-room-output');
 const roomDialog=node(doc,'dialog','cast-reji-dialog'),fallbackBackdrop=node(doc,'div','cast-dialog-backdrop'),roomEntry=node(doc,'section','cast-section cast-room-entry'),roomEntryStatus=node(doc,'p','meta','Reji odası kapalı.'),roomTitle=node(doc,'h3','','UZAKTAN REJİ BAĞLANTISI');
 roomDialog.setAttribute('aria-label','Uzaktan reji bağlantısı');roomStatus.setAttribute('role','status');
 roomInput.type='text';roomInput.placeholder='32 haneli kodu yaz veya yapıştır';roomInput.autocomplete='off';roomInput.autocapitalize='none';roomInput.spellcheck=false;roomInput.inputMode='text';roomInput.maxLength=300;roomInput.setAttribute('aria-label','Reji kodunu yaz veya yapıştır');
 roomCodeBox.textContent='';roomCodeBox.setAttribute('aria-label','Oluşturulan oda kodu');roomCodeBox.hidden=true;
 fallbackBackdrop.hidden=true;fallbackBackdrop.addEventListener('click',()=>{if(castDialogOpen(roomDialog))closeRoomDialog();else closeToolDialog()});
 function showCastDialog(dialog){if(castDialogOpen(dialog))return;if(typeof dialog.showModal==='function'){try{dialog.showModal();return}catch{}}dialog.setAttribute('open','');dialog.classList.add('cast-dialog-fallback');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');fallbackBackdrop.hidden=false}
 function hideCastDialog(dialog){if(!castDialogOpen(dialog))return;if(typeof dialog.close==='function'&&!dialog.classList.contains('cast-dialog-fallback')){try{dialog.close()}catch{dialog.removeAttribute('open')}}else dialog.removeAttribute('open');dialog.classList.remove('cast-dialog-fallback');fallbackBackdrop.hidden=true}
 function openRoomDialog(){if(!active||castDialogOpen(roomDialog))return;closeToolDialog();showCastDialog(roomDialog);if(role==='local'){paintQrCameraChoice();scanQrBtn.focus({preventScroll:true})}}
 function closeRoomDialog(){stopQrScan();hideCastDialog(roomDialog)}
 const roomClose=button(doc,'✕ Kapat',closeRoomDialog);roomClose.setAttribute('aria-label','Reji bağlantı penceresini kapat');
 roomDialog.addEventListener('cancel',e=>{e.preventDefault();closeRoomDialog()});roomDialog.addEventListener('click',e=>{if(e.target===roomDialog){const r=roomDialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeRoomDialog()}});
 const pasteRoom=button(doc,'Kodu yapıştır',async()=>{if(role!=='local')return;try{const copied=await navigator.clipboard.readText();if(copied){roomInput.value=copied.trim().slice(0,300);roomInput.focus({preventScroll:true});return}}catch{}roomInput.focus({preventScroll:true});roomStatus.textContent='Giriş alanına dokunup basılı tut ve Yapıştır seçeneğini kullan.'});
 roomInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(role==='local')joinRoom.click()}});roomInput.addEventListener('input',()=>{if(role==='local'&&roomInput.value)roomStatus.textContent='Kod hazırsa Kamera olarak bağlan düğmesine bas.'});
 const roomQr=node(doc,'canvas','cast-room-qr'),qrHelp=node(doc,'p','meta','Kamera telefonunda Reji → QR kodu okut. Kodu kameraya göster; fotoğraf çekmene gerek yok.');roomQr.setAttribute('aria-label','Reji bağlantısı QR kodu');roomQr.hidden=true;qrHelp.hidden=true;
 const slotSelect=node(doc,'select','cast-camera-slot');for(const slot of CAST_CAMERA_SLOTS)slotSelect.append(option(doc,String(slot),'Kamera '+slot));const slotLabel=label(doc,'Kamera numarası',slotSelect);
 const qrSlotSelect=node(doc,'select','cast-camera-slot');for(const slot of CAST_CAMERA_SLOTS)qrSlotSelect.append(option(doc,String(slot),'Kamera '+slot+' QR kodu'));const qrSlotLabel=label(doc,'Bu QR kodunun kamera numarası',qrSlotSelect);qrSlotLabel.hidden=true;
 function paintRoomQr(){if(role!=='director'||!room)return;const slot=hybridDesk()?1:cameraSlot(qrSlotSelect.value);roomCodeBox.textContent=castPairingPayload(room,{origin,slot});cameraLink.href=new URL('/camera.html#room='+room+'&slot='+slot,origin).href;cameraLink.textContent='Kamera '+slot+' bağlantısını aç / paylaş';try{drawCastQr(roomQr,room,{origin,pixels:640,slot,nativeLink:!hybridDesk()});roomQr.hidden=false;qrHelp.textContent=hybridDesk()?'Telefonda ana uygulama → Yönetim → Yayın stüdyosu → Reji → QR kodu okut. Telefon hem yayıncı hem hızlı kontrol olacak.':'Kamera '+slot+' için bu QR kodunu KayalıCast veya telefonun normal Kamera uygulamasıyla okut. Her telefon için farklı kamera numarası seç.'}catch{roomQr.hidden=true;qrHelp.textContent='QR oluşturulamadı, numaralı kodu kopyalayabilirsin.'}}
 qrSlotSelect.addEventListener('change',paintRoomQr);
 const qrPreview=node(doc,'video','cast-qr-preview'),qrFrame=doc.createElement('canvas');qrPreview.autoplay=true;qrPreview.muted=true;qrPreview.playsInline=true;qrPreview.setAttribute('playsinline','');qrPreview.setAttribute('webkit-playsinline','');qrPreview.setAttribute('muted','');qrPreview.defaultMuted=true;qrPreview.setAttribute('aria-label','Canlı QR tarama kamerası');qrPreview.hidden=true;
 const qrFacingSelect=node(doc,'select','cast-camera-slot');qrFacingSelect.setAttribute('aria-label','QR okuyucu kamerası');qrFacingSelect.append(option(doc,'environment','Arka kamera'),option(doc,'user','Ön kamera'));const qrFacingLabel=label(doc,'QR okuyucu kamerası',qrFacingSelect);
 try{qrFacingSelect.value=localStorage.getItem('ks-qr-facing')==='user'?'user':'environment'}catch{}
 const qrView=node(doc,'canvas','cast-qr-preview');qrView.hidden=true;qrView.setAttribute('aria-label','QR kamera görüntüsü');const qrSurface=node(doc,'div','cast-qr-surface');qrSurface.append(qrPreview,qrView);qrSurface.hidden=true;
 const qrRetry=button(doc,'QR görüntüsünü yeniden başlat',()=>{stopQrScan();void startQrScan(true)});qrRetry.hidden=true;
 let scanning=false,pairing=false,qrToken=0,qrStream=null,qrTimer=null,qrOwnsStream=false;

 function liveQrSource(){return stream?.getVideoTracks?.().some(t=>t.readyState==='live')?stream:null}
 function paintQrCameraChoice(){const existing=liveQrSource();qrFacingSelect.disabled=!!existing;qrFacingLabel.hidden=role!=='local';if(existing){const current=existing.getVideoTracks()[0]?.getSettings?.().facingMode||facing;qrFacingSelect.value=current==='user'?'user':'environment';qrFacingSelect.title='Açık yayın kamerası korunur. Lens seçimi için önce kamera kapalı olmalı.'}else{qrFacingSelect.title='QR kodunu okutmak için lens seçin.';if(!scanning)try{qrFacingSelect.value=localStorage.getItem('ks-qr-facing')==='user'?'user':'environment'}catch{}}}
 qrFacingSelect.addEventListener('change',()=>{try{localStorage.setItem('ks-qr-facing',qrFacingSelect.value)}catch{}if(scanning){stopQrScan();void startQrScan()}});

 function stopQrScan(){++qrToken;scanning=false;clearTimeout(qrTimer);qrTimer=null;if(qrOwnsStream)stopMedia(qrStream);qrStream=null;qrOwnsStream=false;qrPreview.pause();qrPreview.srcObject=null;qrPreview.hidden=true;qrSurface.hidden=true;qrView.hidden=true;qrRetry.hidden=true;qrView.width=qrView.height=1;qrFrame.width=1;qrFrame.height=1;scanQrBtn.textContent='📷 QR kodu okut';scanQrBtn.disabled=false}
 async function startQrScan(reduced=false){
  if(scanning){stopQrScan();roomStatus.textContent='QR taraması durduruldu.';return}
  if(!active||pairing||role!=='local')return;
  if(!media?.getUserMedia&&!stream){roomStatus.textContent='Canlı QR için kamera erişimi gerekiyor. HTTPS ve kamera izinlerini kontrol et.';return}
  scanning=true;const token=++qrToken;scanQrBtn.textContent='✕ Taramayı durdur';roomStatus.textContent='Kamera açılıyor…';
  try{
   const existing=liveQrSource(),requestedFacing=qrFacingSelect.value==='user'?'user':'environment';
   let incoming=existing;
   if(!incoming){
    const videoConstraints={width:{ideal:reduced===true?640:1280},height:{ideal:reduced===true?480:720},frameRate:{ideal:24,max:30}};
    try{incoming=await media.getUserMedia({audio:false,video:{...videoConstraints,facingMode:{exact:requestedFacing}}})}
    catch(e){if(!active||token!==qrToken||!['OverconstrainedError','NotFoundError'].includes(e?.name))throw e;incoming=await media.getUserMedia({audio:false,video:{...videoConstraints,facingMode:{ideal:requestedFacing}}});const actual=incoming.getVideoTracks()[0]?.getSettings?.().facingMode;if(actual&&actual!==requestedFacing){stopMedia(incoming);throw Error('Seçilen lens bulunamadı')}}
   }
   if(!active||token!==qrToken||role!=='local'){if(!existing)stopMedia(incoming);return}
   qrStream=incoming;qrOwnsStream=!existing;qrSurface.hidden=false;qrRetry.hidden=false;
   // The existing program video is already playing; do not attach its track a second time on iOS.
   const source=existing?video:qrPreview;
   if(!existing){qrPreview.srcObject=incoming;qrPreview.hidden=false;void qrPreview.play().catch(()=>{})}
   if(token!==qrToken)return;
   roomStatus.textContent=(existing?'Mevcut kamera korunuyor. ':requestedFacing==='user'?'Ön kamera açık. ':'Arka kamera açık. ')+'QR kodunu kameraya göster. Okunduğunda otomatik bağlanacak.';
   let frameCount=0,blankSince=Date.now(),shown=false;let nativeDetector=null;try{if(typeof globalThis.BarcodeDetector==='function')nativeDetector=new globalThis.BarcodeDetector({formats:['qr_code']})}catch{}
   async function tick(){
    if(!active||token!==qrToken||role!=='local'||doc.hidden){if(token===qrToken)stopQrScan();return}
    let code='';const frame=++frameCount,t=Date.now();let bright=false;
    if(source.readyState>=2&&source.videoWidth&&source.videoHeight)try{
     const scale=Math.min(1,640/Math.max(source.videoWidth,source.videoHeight));qrView.width=Math.max(1,Math.round(source.videoWidth*scale));qrView.height=Math.max(1,Math.round(source.videoHeight*scale));
     const ctx=qrView.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,qrView.width,qrView.height);qrView.hidden=false;
     // Inspect only sparse samples locally; the QR preview is never uploaded.
     const pixels=ctx.getImageData(0,0,qrView.width,qrView.height).data;for(let i=0;i<pixels.length;i+=Math.max(4,4*Math.floor(pixels.length/4/256))){if(Math.max(pixels[i],pixels[i+1],pixels[i+2])>12){bright=true;break}}
    }catch{}
    if(bright){blankSince=t;if(!shown){shown=true;roomStatus.textContent='Görüntü hazır. QR kodunu kameraya göster.'}}
    else if(!shown&&t-blankSince>4500){
     if(!existing&&reduced!==true){stopQrScan();void startQrScan(true);return}
     roomStatus.textContent='Kamera açık ama görüntü alınamıyor. Görüntüyü yeniden başlat veya oda kodunu gir.';
    }
    if(nativeDetector&&frame%3===1&&source.readyState>=2)try{const found=await nativeDetector.detect(source);for(const v of found){code=castPairingPayload(v.rawValue,{origin});if(code)break}}catch{}
    if(!code)try{code=scanCastQrFrame(source,qrFrame,{origin,maxEdge:yt?.isLocalPublishing?.()?(frame%3===0?960:768):(frame%3===0?1600:1280),centerCrop:frame%3===2,includeSlot:true})}catch{}
    if(!active||token!==qrToken||role!=='local')return;
    if(!code&&frame===20&&shown)roomStatus.textContent='QR kodunu ekranın ortasına al, biraz yaklaş veya uzaklaş. Telefonun normal Kamerasıyla da okutabilirsin.';
    if(code){
     stopQrScan();roomInput.value=code;roomStatus.textContent='QR okundu. Otomatik bağlanılıyor…';
     const connected=await connectCameraRoom(code);
     if(connected&&active&&role==='camera')closeRoomDialog();
     return
    }
    qrTimer=setTimeout(tick,yt?.isLocalPublishing?.()?400:240);
   }
   void tick();
  }catch(e){if(token===qrToken){stopQrScan();roomStatus.textContent='QR kamerası açılamadı. Ön/arka kamera seçimini değiştir, izinleri kontrol et veya oda kodunu gir.'}}
 }
 const scanQrBtn=button(doc,'📷 QR kodu okut',startQrScan);
 const cameraFromDialog=button(doc,'Kamera ekranına geç',()=>{closeRoomDialog()});cameraFromDialog.hidden=true;
 function stopProgramPreview(){if(programPreviewStream){for(const t of programPreviewStream.getAudioTracks())programPreviewStream.removeTrack(t);stopMedia(programPreviewStream);programPreviewStream=null}programPreviewAudio=null;programPreviewCanvas=null;lastProgramPreviewDraw=-Infinity}
 function drawProgramPreview(now=performance.now()){if(!programPreviewCanvas||now-lastProgramPreviewDraw<1000/12-1)return;lastProgramPreviewDraw=now;programPreviewCanvas.getContext('2d')?.drawImage(canvas,0,0,640,360);if(hybridPhone())void refreshProgramPreviewAudio()}
 // The preview borrows the existing phone microphone, never requests another
 // microphone or replaces/stops the YouTube pipeline. Its playback is opt-in on PC.
 async function refreshProgramPreviewAudio(){
  if(!hybridPhone()||!programPreviewStream||!peerPreview.active||programPreviewAudioBusy)return;
  const source=programPreviewStream,next=bulletinAudioTrack()||localMic();if(next===programPreviewAudio)return;
  programPreviewAudioBusy=true;try{if(!await peerPreview.replaceAudio(cameraNumber,next)||source!==programPreviewStream)return;for(const old of source.getAudioTracks())source.removeTrack(old);if(next)source.addTrack(next);programPreviewAudio=next}finally{programPreviewAudioBusy=false}
 }
 async function connectPreview(){
  if(!hybridPhone())return peerPreview.startCamera(room,stream,cameraNumber,{remote:remoteConsent.e.checked,audio:audioConsent.e.checked,previewOnly:publishingCamera});
  if(!programPreviewStream){programPreviewCanvas=node(doc,'canvas');programPreviewCanvas.width=640;programPreviewCanvas.height=360;if(typeof programPreviewCanvas.captureStream!=='function'){programPreviewCanvas=null;throw Error('Bu tarayıcı program izleme görüntüsünü desteklemiyor. Telefon yayını bağımsız devam eder.')}drawProgramPreview();programPreviewStream=programPreviewCanvas.captureStream(12)}
  for(const old of programPreviewStream.getAudioTracks())programPreviewStream.removeTrack(old);
  programPreviewAudio=bulletinAudioTrack()||localMic();if(programPreviewAudio)programPreviewStream.addTrack(programPreviewAudio);
  return peerPreview.startCamera(room,programPreviewStream,cameraNumber,{remote:remoteConsent.e.checked,audio:true,reserveAudio:true,previewOnly:true});
 }
 async function retryPreview(){if(role==='camera'&&stream&&room){try{await connectPreview()}catch(e){peerStatus.textContent='Reji görüntüsü açılamadı: '+e.message;cameraPeerStatus.textContent=peerStatus.textContent}}else if(role==='director'&&room){await peerPreview.startDirector(room,hybridDesk()?1:null);peerStatus.textContent=hybridDesk()?'Telefon programı yeniden bağlanıyor.':'Dört kamera bağlantısı yeniden kontrol ediliyor.'}else peerStatus.textContent='Önce rejiye bağlan ve kamerayı aç.';cameraPeerStatus.textContent=peerStatus.textContent}
 const previewRetry=button(doc,'Rejiye kamera görüntüsünü gönder',()=>void retryPreview());previewRetry.hidden=true;const cameraRetry=button(doc,'Rejiyi yeniden bağla',()=>void retryPreview());cameraRetry.disabled=true;
 roomEntry.append(node(doc,'h3','','UZAKTAN REJİ'),button(doc,'Reji bağlantısını aç',openRoomDialog),roomEntryStatus,peerStatus,previewRetry);
 function snapshot(){
  const m=currentOverlay(),goal=manual&&Date.now()<goalDeadline?control.activeGoal():'';
  const cleanMatch=m?{id:String(m.id||''),home:String(m.home||''),away:String(m.away||''),homeScore:m.homeScore??null,awayScore:m.awayScore??null,minute:String(m.minute||''),status:m.status||'scheduled',lineup:String(m.lineup||''),substitutes:String(m.substitutes||'')}:null;
  if(cleanMatch){const h=manual?rosters.home:rosterForMatch(m,'home',players),a=manual?rosters.away:rosterForMatch(m,'away',players);cleanMatch.lineup=cleanMatch.homeLineup=h.field.join('\n');cleanMatch.substitutes=cleanMatch.homeSubstitutes=h.bench.join('\n');cleanMatch.awayLineup=a.field.join('\n');cleanMatch.awaySubstitutes=a.bench.join('\n')}
  return {...(hybridRoom?{programVolume,programMuted,voiceTone:voiceSettings.tone,voiceIsolation:voiceSettings.isolation,voiceOptIn:castVoiceEnabled(voiceSettings)}:{}),match:cleanMatch,homeCrest:safeCastCrest(crestFor(cleanMatch?.home),origin),awayCrest:safeCastCrest(crestFor(cleanMatch?.away),origin),youtubePrivacy,homeColor:homeColor.value,awayColor:awayColor.value,running:manual&&control.running,seconds:manual?control.time:0,addedMinutes:manual?control.addedMinutes:0,events:control.events.slice(0,20).map(e=>({...e,side:e.side||""})),phase:manual?control.phase:(m?.status==='finished'?'end':m?.status==='live'?'first':'ready'),scene:scene.value,lineupStartedAt:scene.value==='lineup'?lineupStartedAt||Date.now():0,lineupCloseAt:scene.value==='lineup'?lineupCloseAt:0,score:score.e.checked,showLogo:logoToggle.e.checked,showSponsor:sponsorToggle.e.checked,sponsorName:sponsorName.slice(0,120),sponsorImage:rotationEnabled?'':String(sponsorLibrary.find(s=>s.id===sponsorSelect.value&&s.kind==='archive')?.image||''),sponsorRotation:rotationEnabled?rotationRows.map(r=>({name:r.name,image:r.image})):[],sponsorRotationStartedAt:rotationEnabled?rotationStartedAt:0,goalSide:goal||'',goalText:goal?goalText:'',eventText:Date.now()<eventUntil?eventBanner:'',eventGraphic:Date.now()<eventUntil?eventVisual:null,redCards:manual?control.redCards:{home:0,away:0},eventUntil:Math.max(goalDeadline,eventUntil)>Date.now()?Math.max(goalDeadline,eventUntil):0,lowerThird,newsTicker,showcaseEnabled,showcaseImages,showcaseStartedAt,bulletinKind,bulletinStartedAt,magazineEnabled,magazineSponsors,magazineCaption,magazineTitle,magazineStartedAt:magazineStart,scoreScale,scoreAlpha,graphic:graphic.value,updatedAt:Date.now()};
 }
 function signature(state){return JSON.stringify({...state,seconds:manual?control.base:state.seconds,updatedAt:0,match:state.match?{...state.match,minute:manual?'':state.match.minute}:null,started:manual?control.startedAt:null})}
 function castTimeout(ms){if(typeof AbortSignal.timeout==='function')return AbortSignal.timeout(ms);const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal}
 async function roomApi(action,body){const url='/api/club?action='+encodeURIComponent(action);const r=await globalThis.fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:body?'same-origin':'omit',cache:'no-store',signal:castTimeout(8000)});const j=await r.json();if(!r.ok){const err=Error(j.error||'Reji işlemi başarısız');err.status=r.status;throw err}return j}
 function updateRole(){root.classList.toggle('cast-camera-role',cameraOnly||captureOnly());root.classList.toggle('cast-hybrid-phone',hybridPhone());root.classList.toggle('cast-hybrid-desk',hybridDesk());root.classList.toggle('cast-director-role',role==='director');studioQuick.hidden=!cameraOnly&&role==='local';paintYouTubeRole();keyBadge.hidden=cameraOnly||captureOnly()||layout.phone;detachBtn.hidden=role!=='director';if(role!=='director')closeDetachedMonitor();const receiving=role==='camera',limited=captureOnly();previewQuality.hidden=cameraOnly||limited;if(receiving&&!publishingCamera&&headsetStream)closeHeadset();publisherLeave.hidden=!publishingCamera;boardJump.hidden=cameraOnly||limited;adJump.hidden=cameraOnly||limited;sceneStatus.hidden=cameraOnly||limited;cameraDevicePanel.hidden=!receiving;monitorSound.l.hidden=role!=='director';monitorSound.l.title=hybridDesk()?'Telefonun yayın mikrofonunu PC kulaklığından dinle (yankıyı önlemek için kulaklık kullan).':'Seçili kamera sesini dinle';headsetPanel.hidden=hybridDesk();cameraSwitch.hidden=role!=='director'||hybridDesk();directorDevicePanel.hidden=role!=='director';remoteConsent.l.hidden=!receiving;audioConsent.l.hidden=!receiving||hybridPhone();replayDock.hidden=limited;syncAudioMonitor();if(role!=='director'&&!stream){cameraStatus.textContent='KAMERA KAPALI';cameraStatus.classList.remove('active')}qrSlotLabel.hidden=role!=='director'||hybridDesk();slotLabel.hidden=role!=='local';if(role!=='local'){stopAd(true);showcaseLocalPreview=false;resetShowcaseVideo()}for(const c of [adUploadBtn,adSelect,adDelete,adStartBtn,adEndBtn,adSound])c.disabled=false;roomCodeBox.textContent=room?castPairingPayload(room,{origin,slot:role==='camera'?cameraNumber:cameraSlot(qrSlotSelect.value)}):'';roomCodeBox.hidden=!room;peerBadge.hidden=role==='local';cameraFromDialog.hidden=!receiving;roomQr.hidden=role!=='director';qrHelp.hidden=role!=='director';cameraLink.hidden=role!=='director'||hybridDesk();if(role==='director'&&room)paintRoomQr();roomEntryStatus.textContent=role==='director'?'Rejisör odası açık · 4 kamera desteklenir.':role==='camera'?'Kamera '+cameraNumber+' • Görüntü ve ses kontrolü.':'Reji odası kapalı.';roomInput.disabled=role!=='local';inputLabel.hidden=role!=='local';pasteRoom.disabled=role!=='local';pasteRoom.hidden=role!=='local';scanQrBtn.hidden=role!=='local';paintQrCameraChoice();if(role!=='local')stopQrScan();previewRetry.hidden=role==='local';previewRetry.textContent=role==='director'?'Reji görüntülerini yeniden bağla':'Rejiye kamera görüntüsünü gönder';start.textContent=receiving?'Kamerayı aç ve rejiye görüntü gönder':'Kamera ve mikrofonu aç (prova)';joinRoom.hidden=role!=='local';startRoom.hidden=cameraOnly||role!=='local';hybridStart.hidden=cameraOnly||role!=='local';leaveRoom.hidden=role==='local';copyRoom.hidden=!room;mode.disabled=role!=='local';hybridStart.disabled=cameraOnly||role!=='local';mode.title=role!=='local'?'Ortak reji odası yayın kontrolü kullanır.':'';select.disabled=cameraOnly||captureOnly();for(const c of [scene,graphic,homeColor,awayColor,score.e,logoToggle.e,sponsorToggle.e,lower,bannerBtn,sponsorSelect,...sceneBar.querySelectorAll('button')])c.disabled=false;startRoom.disabled=cameraOnly||role!=='local';if(cameraOnly)start.disabled=role!=='camera'||!!stream;joinRoom.disabled=role!=='local';leaveRoom.disabled=role==='local';copyRoom.disabled=!room;copy.disabled=!room&&!currentMatch();paintPrivacy();paintSponsorThumbs();paintLocalDevice();paintReplay(replay.status());if(hybridDesk()){controlledCamera=1;paintControlSelection();roomEntryStatus.textContent='ORTAK REJİ · TELEFON + PC EŞZAMANLI KONTROL';start.disabled=true;stop.disabled=true;msg.textContent='Telefon programı izleniyor. YouTube çıkışı telefondan yürütülür.';}else if(role==='local'&&!stream&&!cameraOnly)start.disabled=false;updateBoard()}
 function schedulePublish(){if(hybridApplying||(!hybridPhone()&&role!=='director')||!room||!active||publishPaused||Date.now()<retryAfter)return;const state=snapshot(),sig=signature(state);if(sig===lastSignature&&!hybridPending)return;clearTimeout(publishTimer);publishTimer=setTimeout(()=>{publishTimer=null;void publish()},hybridRoom?80:160)}
 async function publish(){if(hybridRoom)return publishHybrid();if(writeBusy||role!=='director'||!room||!active||publishPaused)return;const state=snapshot(),sig=signature(state),id=room;if(sig===lastSignature)return;writeBusy=true;try{const j=await roomApi('castUpdate',{room:id,revision,state});if(room!==id||role==='local')return;revision=j.revision;remoteSeen=Date.now();remoteState=j.state;lastSignature=sig;retryAfter=0;roomStatus.textContent='REJİ BAĞLI · Grafik güncellendi';}catch(e){if(room===id){clearTimeout(publishTimer);publishTimer=null;if([401,403,404].includes(e.status)){detachRoom();roomStatus.textContent=e.message}else if(e.status===409){publishPaused=true;try{const latest=await readRoomVerified(id);if(active&&room===id){applySharedState(latest);msg.textContent='İki cihaz aynı anda işlem yaptı. Son durum alındı; gerekirse işlemi tekrar seç.'}}catch{resyncRoom.hidden=false;roomStatus.textContent='Bağlantıyı yenile.'}}else{roomStatus.textContent='REJİ BAĞLANTISI · '+e.message+' · Yeniden deneniyor';retryAfter=Date.now()+3500;publishTimer=setTimeout(()=>{publishTimer=null;void publish()},3500)}}}finally{writeBusy=false;if(room===id&&role!=='local'&&signature(snapshot())!==lastSignature&&!publishTimer) schedulePublish()}}
 function remoteImportant(before,after){
  if(!hybridPhone())return;
  const known=new Map();for(const event of before){const k=JSON.stringify(event);known.set(k,(known.get(k)||0)+1)}
  const unseen=after.filter(event=>{const k=JSON.stringify(event),n=known.get(k)||0;if(n){known.set(k,n-1);return false}return true});
  for(const event of unseen.reverse()){
   const label=event.label||'',side=event.side;
   const id=label.startsWith('⇄')?'substitution':CAST_EVENTS.find(x=>label.startsWith(x[2]))?.[0];
   if(id&&side)recordImportantEvent(id,label,side);
  }
 }
 function acceptHybrid(j,record=true){
  hybridApplying=true;const before=snapshot().events;
  try{applySharedState(j);hybridBase=snapshot();lastSignature=signature(hybridBase);if(record)remoteImportant(before,hybridBase.events)}finally{hybridApplying=false}
 }
 async function publishHybrid(){
  if(writeBusy||!hybridRoom||!active||!room||publishPaused||Date.now()<retryAfter)return;
  const id=room,token=remoteOperation;
  if(!hybridPending){const local=snapshot();if(signature(local)===lastSignature)return;hybridPending={base:hybridBase||local,local,state:local,revision,operation:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}}
  writeBusy=true;
  try{
   let job=hybridPending,j;
   for(let tries=0;tries<3;tries++){
    try{j=await roomApi('castUpdate',{room:id,revision:job.revision,state:job.state,operation:job.operation});break}
    catch(e){
     if(e.status!==409||tries===2)throw e;
     const latest=await readRoomVerified(id);
     if(!active||room!==id||token!==remoteOperation)return;
     const local=snapshot();
     job=hybridPending={...job,local,state:mergeCastChanges(job.base,local,latest.state),revision:latest.revision};
    }
   }
   if(!active||room!==id||token!==remoteOperation||!j)return;
   const local=snapshot(),pending=signature(local)!==signature(job.local);
   // signature() uses local clock internals; compare stable snapshot changes
   // directly to preserve edits made while the network request was pending.
   const after=mergeCastChanges(job.local,local,j.state),beforeEvents=local.events;
   const sentComparable={...job.local,seconds:0,updatedAt:0,match:job.local.match?{...job.local.match,minute:''}:null};
   const localComparable={...local,seconds:0,updatedAt:0,match:local.match?{...local.match,minute:''}:null};
   const extra=pending||JSON.stringify(sentComparable)!==JSON.stringify(localComparable)||Math.abs((job.local.seconds+(job.local.running?(local.updatedAt-job.local.updatedAt)/1000:0))-local.seconds)>2;
   hybridPending=null;retryAfter=0;acceptHybrid(j,false);
   if(extra){hybridApplying=true;try{const confirmedBase=hybridBase,confirmedSignature=lastSignature;applySharedState({...j,state:after});hybridBase=confirmedBase;lastSignature=confirmedSignature}finally{hybridApplying=false}}
   remoteImportant(beforeEvents,snapshot().events);
   roomStatus.textContent='REJİ BAĞLI · Her iki cihazın işlemleri güncellendi';peerPreview.notifyRoom(1);
  }catch(e){
   if(room!==id||token!==remoteOperation)return;
   if([401,403,404].includes(e.status)){hybridPending=null;detachRoom();roomStatus.textContent=e.message}
   else{if(e.status===409)hybridPending=null;retryAfter=Date.now()+2500;roomStatus.textContent='REJİ · İşlem bekliyor, tekrar deneniyor';publishTimer=setTimeout(()=>{publishTimer=null;void publish()},2500)}
  }finally{writeBusy=false;if(room===id&&token===remoteOperation&&!publishTimer&&(hybridPending||signature(snapshot())!==lastSignature))schedulePublish()}
 }
 function applySharedState(j){
  const st=j.state,m=st.match;revision=j.revision;remoteState=st;remoteSeen=Date.now();manual=true;mode.value='manual';
  if(m){if(![...select.options].some(o=>o.value===m.id))select.append(option(doc,m.id,m.home+' – '+m.away));select.value=m.id;roomMatch=m;teamNames.set(m.id,{home:m.home,away:m.away});syncTeamInputs(m)}
  control.restore(st);for(const side of ['home','away']){const base=rosterForMatch(m,side,players);if(hybridRoom&&JSON.stringify(rosters[side].field)===JSON.stringify(base.field)&&JSON.stringify(rosters[side].bench)===JSON.stringify(base.bench))continue;rosters[side]=base;teamUI[side].first.value=base.field.join('\n');teamUI[side].subs.value=base.bench.join('\n');populateRoster(side)}
  if(!hybridPhone()||!yt?.isPublishing?.())youtubePrivacy=privacyMode(st.youtubePrivacy);if(hybridRoom){programVolume=st.programVolume??100;programMuted=!!st.programMuted;applyVoiceSettings(castRoomVoice(st),{persist:false});paintProgramVolume();paintLocalDevice()}paintPrivacy();scene.value=st.scene;lineupStartedAt=st.scene==='lineup'?st.lineupStartedAt||Date.now():0;lineupCloseAt=st.scene==='lineup'?st.lineupCloseAt||0:0;score.e.checked=st.score;logoToggle.e.checked=st.showLogo;sponsorToggle.e.checked=st.showSponsor;homeColor.value=st.homeColor;awayColor.value=st.awayColor;if(m)teamKits.set(m.id,{home:homeColor.value,away:awayColor.value});graphic.value=st.graphic;applyNewsTicker(st.newsTicker);showcaseEnabled=st.showcaseEnabled===true;showcaseImages=st.showcaseImages||[];showcaseStartedAt=st.showcaseStartedAt||0;preloadShowcase();paintShowcaseControls();if(bulletinStartedAt!==(st.bulletinStartedAt||0)||bulletinKind!==(st.bulletinKind||'bundled')){bulletinPlayer.reset();bulletinVisible=false;bulletinLiveListen=false}bulletinStartedAt=st.bulletinStartedAt||0;bulletinKind=st.bulletinKind||'bundled';paintBulletin();magazineEnabled=st.magazineEnabled!==false;magazineSponsors=st.magazineSponsors!==false;if(magazineCaption!==(st.magazineCaption||'')||magazineTitle!==(st.magazineTitle||'')){magazineCaption=st.magazineCaption||'';magazineTitle=st.magazineTitle||'';paintMagText();}magazineStart=st.magazineStartedAt||magazineStart;scoreScale=scoreSize(st.scoreScale);scoreAlpha=scoreOpacity(st.scoreAlpha);paintMag();paintScoreSettings();lowerThird=st.lowerThird||'';lower.value=lowerThird;bannerBtn.textContent=lowerThird?'Alt yazıyı gizle':'Alt yazıyı göster';
  goalText=st.goalText||'';goalDeadline=st.goalSide?st.eventUntil:0;eventBanner=st.eventText||'';eventUntil=st.eventText?st.eventUntil:0;eventVisual=st.eventGraphic||null;
  const im=st.sponsorImage||'';sponsorName=st.sponsorName||'';rotationEnabled=Array.isArray(st.sponsorRotation)&&st.sponsorRotation.length>0;if(rotationEnabled)void setRotation(st.sponsorRotation,st.sponsorRotationStartedAt||Date.now());else{rotationRows=[];rotationStartedAt=0}
  if(im){let row=sponsorLibrary.find(x=>x.image===im||safeCastCrest(x.image,origin)===im);if(!row){row={id:'remote-sponsor-'+j.revision,name:sponsorName||'Sponsor',image:im,kind:'archive'};sponsorLibrary.push(row);sponsorSelect.append(option(doc,row.id,row.name))}sponsorSelect.value=row.id}else sponsorSelect.value='';
  if(im!==remoteSponsorURL){remoteSponsorURL=im;sponsor=null;if(im)void naturalImage(im,ImageClass,origin).then(img=>{if(remoteSponsorURL===im)sponsor=img})}
  paintSponsorThumbs();void loadRemoteCrests(st);lastSignature=signature(snapshot());publishPaused=false;resyncRoom.hidden=true;updateBoard();
 }
 async function pollCamera(){if(readBusy||!active||role==='local'||!room||doc.hidden&&!programWindowOpen()&&!yt?.isPublishing?.())return;const code=room,token=remoteOperation;readBusy=true;
  try{if(role==='camera'&&Date.now()-lastControllerRenewal>45000){await roomApi('castJoin',{room:code,slot:cameraNumber,...(hybridPhone()?{hybrid:true}:{})});lastControllerRenewal=Date.now()}const j=await readRoomVerified(code);if(!active||token!==remoteOperation||role==='local'||code!==room)return;remoteSeen=Date.now();if(role==='director'&&Date.now()-slotCheckAt>12000){slotCheckAt=Date.now();void roomApi('castSlots',{room:code}).then(r=>{if(active&&role==='director'&&room===code&&Array.isArray(r.slots)){for(const slot of CAST_CAMERA_SLOTS)pairedSlots[slot]=r.slots.some(x=>x.slot===slot&&x.paired===true);paintCameraTiles()}}).catch(()=>{})}if(j.revision>revision){if(hybridRoom){if(!writeBusy&&!publishTimer&&!hybridPending){const local=snapshot();if(signature(local)===lastSignature)acceptHybrid(j);else schedulePublish()}}else if(role==='camera'||!writeBusy&&!publishTimer&&signature(snapshot())===lastSignature)applySharedState(j);}roomStatus.textContent=hybridRoom?'ORTAK REJİ BAĞLI · Telefon ve PC kumandaları eşgüdümlü.':'REJİ BAĞLI · Ortak kontroller etkin';}
  catch(e){if(token===remoteOperation&&role!=='local'){if(e.status===404||hybridPhone()&&[401,403].includes(e.status)){const independent=hybridPhone();detachRoom();roomStatus.textContent=independent?'Reji bağlantısı sona erdi. Telefon stüdyosu bağımsız çalışıyor.':e.message;if(independent)msg.textContent=roomStatus.textContent}else roomStatus.textContent='REJİ BAĞLANTISI KESİLDİ · '+e.message}}
  finally{readBusy=false;if(active&&role!=='local'&&token===remoteOperation&&(!doc.hidden||programWindowOpen()||yt?.isPublishing?.())){const delay=roomNoticePending?0:2500;roomNoticePending=false;clearTimeout(readTimer);readTimer=setTimeout(()=>{readTimer=null;void pollCamera()},delay)}}
 }
 let remoteSponsorURL='',lastRemoteCrestKey='';
 async function loadRemoteCrests(st){const m=st?.match;const hu=safeCastCrest(st?.homeCrest,origin)||safeCastCrest(crestFor(m?.home),origin),au=safeCastCrest(st?.awayCrest,origin)||safeCastCrest(crestFor(m?.away),origin);const key=hu+'|'+au;if(key===lastRemoteCrestKey)return;lastRemoteCrestKey=key;homeCrest=awayCrest=null;const [h,a]=await Promise.all([naturalImage(hu,ImageClass,origin),naturalImage(au,ImageClass,origin)]);if(role!=='local'&&lastRemoteCrestKey===key){homeCrest=h;awayCrest=a}}

 function detachRoom(){if(role==='camera'&&!publishingCamera)closeCamera();const keepLocal=role==='camera'&&publishingCamera,keepMatch=hybridRoom||keepLocal?currentMatch():null;if(keepMatch&&!getMatches().some(m=>m.id===keepMatch.id)&&!matches.some(m=>m.id===keepMatch.id))customMatch={...keepMatch};publishingCamera=false;hybridRoom=false;hybridBase=null;hybridPending=null;roomNoticePending=false;stopProgramPreview();remoteConsent.e.checked=false;audioConsent.e.checked=false;monitorSound.e.checked=false;closeDetachedMonitor();if(!keepLocal){replay.detach();cleanAttached=false}for(const row of Object.values(deviceRows))row.zoomDispatch.cancel();peerPreview.stop();for(const v of Object.values(directorVideos))v.srcObject=null;selectedCamera=0;slotCheckAt=0;for(const slot of CAST_CAMERA_SLOTS){pairedSlots[slot]=false;cameraMessages[slot]='';cameraKinds[slot]='stopped'}++remoteOperation;clearTimeout(readTimer);clearTimeout(publishTimer);readTimer=publishTimer=null;room='';roomMatch=null;revision=0;role='local';localDirectorFallback=false;localFallbackStop.hidden=true;remoteState=null;remoteSeen=0;lastSignature='';remoteSponsorURL='';lastRemoteCrestKey='';if(!keepLocal)void loadCrests();retryAfter=0;publishPaused=false;resyncRoom.hidden=true;updateRole();if(!keepLocal)void setSponsor()}
 async function readRoomVerified(code){const r=await globalThis.fetch('/api/club?action=castRead&room='+encodeURIComponent(code)+'&nonce='+Date.now(),{credentials:'omit',cache:'no-store',signal:castTimeout(10000)});let j;try{j=await r.json()}catch{throw Error('Reji sunucusundan geçerli cevap alınamadı.')}if(!r.ok){const e=Error(r.status===404?'Oda bulunamadı veya süresi doldu. Rejisörde yeni oda oluşturup QR kodu tekrar okut.':j.error||('Reji sunucu hatası '+r.status));e.status=r.status;throw e}if(j.room!==code||!j.state||!Number.isInteger(j.revision)||j.revision<1)throw Error('Oda doğrulanamadı.');return j}
 async function createRoom(hybrid=false){if(cameraOnly||role!=='local'||pairing)return;stopQrScan();stopAd(true);pairing=true;startRoom.disabled=true;hybridStart.disabled=true;joinRoom.disabled=true;roomStatus.textContent='Reji odası oluşturuluyor… Yayın devam edebilir.';let newCode='';try{if(!manual){mode.value='manual';manual=true;control.reset(currentMatch());resetRosters()}const state={...snapshot(),...(hybrid?{programVolume,programMuted,voiceTone:voiceSettings.tone,voiceIsolation:voiceSettings.isolation,voiceOptIn:castVoiceEnabled(voiceSettings)}:{})},j=await roomApi('castCreate',{state,...(hybrid?{hybrid:true}:{})});if(!active)return;newCode=roomCode(j.room);if(!newCode||!Number.isInteger(j.revision))throw Error('Oda açılamadı');let confirmed;for(let n=0;n<3;n++){try{confirmed=await readRoomVerified(newCode);break}catch(e){if(n===2)throw e;await new Promise(r=>setTimeout(r,400*(n+1)))}}if(!active)return;room=newCode;hybridRoom=confirmed.hybrid===true;revision=confirmed.revision;localDirectorFallback=!!stream;localFallbackStop.hidden=!localDirectorFallback;role='director';slotCheckAt=0;remoteSeen=Date.now();remoteState=confirmed.state;lastSignature=signature(snapshot());hybridBase=snapshot();roomStatus.textContent=hybridRoom?'ORTAK REJİ HAZIR · Telefonda yayın stüdyosundan QR kodu okut.':'REJİSÖR BAĞLI · QR kodunu kamera telefonuna okut.';updateRole();peerPreview.startDirector(room,hybridDesk()?1:null);void pollCamera()}catch(e){if(newCode)try{await roomApi('castClose',{room:newCode})}catch{}roomStatus.textContent='Oda açılamadı: '+e.message}finally{pairing=false;if(role==='local'){startRoom.disabled=false;hybridStart.disabled=false;joinRoom.disabled=false}}}
 const startRoom=button(doc,'Ortak reji odası oluştur (Telefon + PC)',()=>{if(yt?.isLocalPublishing?.()){roomStatus.textContent='Bu cihazda YouTube yayını açık. Klasik reji odasıyla mevcut yayını koruyabilir veya ortak reji odasını bilgisayarda açabilirsin.';return}if(stream)closeCamera();qrSlotSelect.value='1';void createRoom(true)},'primary');
 const hybridStart=button(doc,'Çoklu kamera / klasik reji odası',()=>createRoom(false));
 async function connectCameraRoom(value){if(role!=='local'||pairing)return false;const keepPublisher=!!yt?.isLocalPublishing?.(),joinFacing=qrFacingSelect.value==='user'?'user':'environment';if(keepPublisher&&(!stream||livePhase==='stopping')){roomStatus.textContent='Mevcut yayın kamerası hazır değil; yayın devam ediyor. Biraz sonra tekrar dene.';return false}const pair=castPairingTarget(value,origin),code=pair?.room,slot=pair?.slot??cameraSlot(slotSelect.value);if(!code){roomStatus.textContent='32 haneli geçerli kod veya QR gerekiyor.';return false}stopQrScan();pairing=true;startRoom.disabled=true;joinRoom.disabled=true;roomInput.value=code+(pair?.slot?':'+slot:'');joinRoom.textContent='Oda doğrulanıyor…';roomStatus.textContent='Reji odası doğrulanıyor…';try{const verified=await readRoomVerified(code);if(!active)return false;const hybrid=verified.hybrid===true;if(hybrid&&(cameraOnly||slot!==1))throw Error('Telefon yayıncı odası için telefonda ana uygulama → Yönetim → Yayın stüdyosu → Reji bölümünden 1 numaralı QR kodu okut.');joinRoom.textContent='Kamera eşleştiriliyor…';roomStatus.textContent='Oda bulundu; kamera '+slot+' eşleştiriliyor…';const j=await roomApi('castJoin',{room:code,slot,...(hybrid?{hybrid:true}:{})});if(j.room!==code||!j.state||!Number.isInteger(j.revision)||j.revision<verified.revision)throw Error('Kamera kontrol yetkisi doğrulanamadı.');if(!active)return false;const phoneState=hybrid?{...snapshot(),programVolume,programMuted,voiceTone:voiceSettings.tone,voiceIsolation:voiceSettings.isolation,voiceOptIn:castVoiceEnabled(voiceSettings)}:null,seed=hybrid?hybridJoinSeed(phoneState,j.state,{publishing:keepPublisher||!!yt?.isLocalPublishing?.(),hasCamera:!!stream}):null;stopAd(true);if(stream&&!keepPublisher&&!hybrid)closeCamera();hybridRoom=hybrid;publishingCamera=keepPublisher||hybrid;role='camera';room=code;cameraNumber=slot;remoteConsent.e.checked=hybrid;audioConsent.e.checked=false;lastControllerRenewal=Date.now();++remoteOperation;if(seed&&seed!==j.state){hybridApplying=true;try{if(manual){revision=j.revision;remoteState=j.state;remoteSeen=Date.now();roomMatch=seed.match}else applySharedState({...j,state:seed});hybridBase=j.state;lastSignature=''}finally{hybridApplying=false}}else{applySharedState(j);hybridBase=snapshot()}roomStatus.textContent='KAMERA '+cameraNumber+' BAĞLI · Kamera kontrolleri etkin. Kamerayı açınca görüntüyü rejide paylaşabilirsin.';msg.textContent='Kamera '+cameraNumber+' rejide kayıtlı. Görüntü bağlantısı hazırlanıyor.';updateRole();if(hybrid)schedulePublish();if(publishingCamera&&stream){roomStatus.textContent=hybrid?'ORTAK REJİ EŞLEŞTİ · Telefon ve PC aynı kontrolleri kullanır.':'REJİ EŞLEŞTİ · Telefon yayını devam ediyor.';msg.textContent=yt?.isPublishing?.()?'YouTube yayını devam ediyor; reji programı bağlanıyor.':'Telefon programı bağlanıyor. YouTube düğmesinden Gizli yayını başlatabilirsin.';void connectPreview().catch(e=>{cameraPeerStatus.textContent=e.message});}else{facing=joinFacing;paintLocalDevice();start.disabled=false;start.click()}void pollCamera();return true}catch(e){if(role==='camera'){detachRoom();}roomStatus.textContent='Bağlantı kurulamadı: '+e.message+(e.status===403?' Diğer kamera numarasını seç veya rejide eski kamerayı ayır.':e.status===401?' Yönetici oturumunu yeniden aç.':'');roomEntryStatus.textContent=roomStatus.textContent;return false}finally{pairing=false;joinRoom.textContent='Kamera olarak bağlan';if(role==='local'){startRoom.disabled=false;joinRoom.disabled=false}}}
 const joinRoom=button(doc,'Kamera olarak bağlan',async()=>{if(await connectCameraRoom(roomInput.value))closeRoomDialog()});
 function switchToFullStudio(openYouTube=false){
  if(cameraOnly){doc.defaultView?.location.assign('/#admin/broadcast');return}
  if(role==='director'&&hybridRoom){
   if(!doc.defaultView?.confirm('Bu bilgisayarın reji bağlantısı ayrılacak. Telefonun yayını durdurulmaz. Bilgisayardan yeni YouTube yayını başlatmadan önce diğer yayını durdurduğundan emin ol. Tam stüdyoya geçilsin mi?'))return;
  }
  if(role!=='local'){
   const id=room,slot=cameraNumber,wasDirector=role==='director';
   // Local independence comes first; the remote lease cleanup is best effort.
   // Never stop a YouTube encoder here, even if the room server is unavailable.
   detachRoom();void roomApi(wasDirector?'castClose':'castLeave',{room:id,...(wasDirector?{}:{slot})}).catch(()=>{});
  }
  closeRoomDialog();msg.textContent='Bu cihaz tam stüdyo modunda. Kamera, maç kontrolleri ve YouTube kullanılabilir.';
  if(openYouTube)openTool('youtube');
 }
 const fullModeBtn=button(doc,'Bu cihazda tam stüdyo',()=>switchToFullStudio(false));
 const leaveRoom=button(doc,'Odayı kapat / ayrıl',async()=>{if(role==='camera'&&yt?.isPublishing?.()&&!publishingCamera&&yt?.isLocalPublishing?.()){roomStatus.textContent='Yayın hazırlanıyor. Biraz sonra tekrar dene.';return}const id=room,wasDirector=role==='director';try{await roomApi(wasDirector?'castClose':'castLeave',{room:id,...(wasDirector?{}:{slot:cameraNumber})})}catch(e){if(e.status!==404){roomStatus.textContent='Oda işlemi başarısız: '+e.message;return}}detachRoom();roomStatus.textContent=wasDirector?'Reji odası kapatıldı.':'Kamera rejiden ayrıldı.'});
 const resyncRoom=button(doc,'Son grafiği yeniden gönder',async()=>{if(role==='local'||!room||!publishPaused)return;try{const r=await globalThis.fetch('/api/club?action=castRead&room='+encodeURIComponent(room),{cache:'no-store',credentials:'omit',signal:castTimeout(8000)});if(!r.ok)throw Error('Oda artık açık değil.');const j=await r.json();if(j.room!==room||!Number.isInteger(j.revision))throw Error('Oda doğrulanamadı.');applySharedState(j)}catch(e){roomStatus.textContent=e.message}});resyncRoom.hidden=true;
 const copyRoom=button(doc,'Oda kodunu kopyala',async()=>{if(!room)return;try{await navigator.clipboard.writeText(role==='director'?castPairingPayload(room,{origin,slot:cameraSlot(qrSlotSelect.value)}):castPairingPayload(room,{origin,slot:cameraNumber}));roomStatus.textContent='Oda kodu kopyalandı.'}catch{const range=doc.createRange();range.selectNodeContents(roomCodeBox);const sel=doc.defaultView?.getSelection();sel?.removeAllRanges();sel?.addRange(range);roomStatus.textContent='Kodu seçip kopyalayın.'}});
 const inputLabel=label(doc,'Kamera telefonu: rejisörün gönderdiği kodu yaz',roomInput);
 const cameraLink=node(doc,'a','outline','Kamera bağlantısını aç / paylaş');cameraLink.target='_blank';cameraLink.rel='noopener noreferrer';cameraLink.hidden=true;
 roomPanel.append(roomTitle,roomClose,node(doc,'p','broadcast-note',cameraOnly?'Reji ekranındaki kamerana ait QR kodunu okut veya kodu yaz. Bağlanınca izinleri seç ve kamerayı aç.':'Telefonu ana kamera ve yayıncı olarak kullanmak için bilgisayarda Ortak reji odası oluştur. Telefonda ana yayın stüdyosundan QR kodu okut; yayının açık veya kapalı olması fark etmez. İki cihazın maç ve grafik kumandaları eşzamanlı çalışır, YouTube çıkışı telefonda kalır. Dört ayrı kamera için klasik reji odasını seç.'),slotLabel,qrFacingLabel,scanQrBtn,qrSurface,qrRetry,inputLabel,pasteRoom,joinRoom,roomStatus,cameraFromDialog,node(doc,'hr'),startRoom,hybridStart,qrSlotLabel,roomQr,qrHelp,roomCodeBox,copyRoom,cameraLink,leaveRoom,fullModeBtn,resyncRoom);leaveRoom.disabled=true;leaveRoom.hidden=true;copyRoom.disabled=true;copyRoom.hidden=true;
 roomDialog.append(roomPanel);
 for(const input of [homeColor,awayColor])input.addEventListener('change',()=>{const m=currentMatch();if(m)teamKits.set(m.id,{home:homeColor.value,away:awayColor.value})});scene.addEventListener('change',()=>{lineupStartedAt=scene.value==='lineup'?Date.now():0;lineupCloseAt=0});for(const input of [graphic,homeColor,awayColor,scene,score.e,logoToggle.e,sponsorToggle.e])input.addEventListener('change',schedulePublish);
 control.reset(currentMatch());magazineStart=Date.now();resetRosters();syncTeamInputs();updateBoard();void loadCrests();

 const monitor=node(doc,'div','broadcast-monitor');
 // Only the local presentation changes. The single program canvas, its
 // intrinsic resolution, encoder, camera and replay tracks stay untouched.
 const previewFrame=node(doc,'div','cast-preview-frame'),previewStage=node(doc,'div','cast-preview-stage'),previewPicture=node(doc,'div','cast-preview-picture'),previewControls=node(doc,'div','cast-preview-controls');
 const previewSizes=[65,85,100];let previewSize=1,previewFull=false;
 const previewSizeLabel=node(doc,'span','cast-preview-size','85%');
 const previewFit=button(doc,'Sığdır',()=>{const fit=previewStage.classList.toggle('cast-preview-fit');previewFit.textContent=fit?'Doldur':'Sığdır';previewFit.setAttribute('aria-pressed',String(fit))});previewFit.hidden=true;previewFit.setAttribute('aria-label','Tam ekran görüntüyü sığdır veya doldur');previewFit.setAttribute('aria-pressed','false');
 const previewHUD=node(doc,'div','cast-preview-hud'),hudMatch=node(doc,'div','cast-preview-match-hud'),hudHome=node(doc,'div','cast-preview-team-hud'),hudAway=node(doc,'div','cast-preview-team-hud'),hudMiddle=node(doc,'div','cast-preview-middle-hud'),hudCamera=node(doc,'div','cast-preview-camera-hud');
 const hudHomeLabel=node(doc,'strong','cast-preview-team-label','EV'),hudAwayLabel=node(doc,'strong','cast-preview-team-label','RAKİP'),hudClockText=node(doc,'span','cast-preview-clock-text','00:00'),hudStatus=node(doc,'span','cast-preview-hud-status','');
 const mayControlMatch=()=>!captureOnly()&&!cameraOnly&&manual&&!!currentMatch();
 // Route the HUD through the actual match buttons. This preserves score,
 // celebration, replay capture, clock state and remote revision publishing.
 // One local picker per side, sourced from the actual esame and roster selector.
 const hudScorers={};
 function makeHudScorer(side){
  const main=teamUI[side],box=node(doc,'div','cast-preview-scorer'),pick=node(doc,'select','cast-preview-scorer-select'),name=node(doc,'input','cast-preview-scorer-name');
  const sideName=side==='home'?'Ev sahibi':'Rakip';pick.setAttribute('aria-label',sideName+' golcüsünü seç');name.setAttribute('aria-label',sideName+' golcüsünün adını yaz');name.placeholder='Oyuncu adı';name.maxLength=80;name.hidden=true;
  let signature='',matchID=null;
  function sync(force=false){const m=currentMatch()?.id||'',key=main.rosterRevision||0;
   if(force||matchID!==m||signature!==key){matchID=m;signature=key;const value=main.manualName.value?'__manual__':main.player.value;pick.replaceChildren(option(doc,'','Oyuncu seç'),...[...main.player.options].filter(o=>o.value).map(o=>option(doc,o.value,o.textContent)),option(doc,'__manual__','İsim yaz…'));pick.value=value;name.value=main.manualName.value;name.hidden=pick.value!=='__manual__'}
   pick.disabled=!mayControlMatch()||control.phase==='end';name.disabled=pick.disabled;
  }
  pick.addEventListener('change',()=>{name.hidden=pick.value!=='__manual__';if(!name.hidden)name.focus();else{name.value='';main.manualName.value='';main.player.value=pick.value}});
  name.addEventListener('input',()=>{if(pick.value==='__manual__')main.manualName.value=name.value});
  function apply(){main.player.value=pick.value==='__manual__'?'':pick.value;main.manualName.value=pick.value==='__manual__'?name.value.trim():''}
  function reset(){main.player.value='';main.manualName.value='';pick.value='';name.value='';name.hidden=true}
  box.append(pick,name);hudScorers[side]={box,sync,apply,reset};return box
 }
 const hudHomeScorer=makeHudScorer('home'),hudAwayScorer=makeHudScorer('away');
 const hudGoal=side=>button(doc,'+ Gol',()=>{if(mayControlMatch()&&control.phase!=='end'){hudScorers[side].apply();teamUI[side].goalButton.click();hudScorers[side].reset()}});
 const hudCard=(side,type)=>{const b=button(doc,type==='yellow'?'🟨':'🟥',()=>{if(mayControlMatch()&&control.phase!=='end'){hudScorers[side].apply();teamUI[side][type+'Button'].click();hudScorers[side].reset()}});b.setAttribute('aria-label','Tam ekran '+(side==='home'?'ev sahibi':'rakip')+' '+(type==='yellow'?'sarı':'kırmızı')+' kart');return b};
 const hudHomeYellow=hudCard('home','yellow'),hudHomeRed=hudCard('home','red'),hudAwayYellow=hudCard('away','yellow'),hudAwayRed=hudCard('away','red');
 const hudUndo=side=>button(doc,'−',()=>{if(mayControlMatch())teamUI[side].correction.click()});
 const hudHomeGoal=hudGoal('home'),hudAwayGoal=hudGoal('away'),hudHomeUndo=hudUndo('home'),hudAwayUndo=hudUndo('away');
 hudHomeGoal.setAttribute('aria-label','Tam ekran ev sahibi golü');hudAwayGoal.setAttribute('aria-label','Tam ekran rakip golü');hudHomeUndo.setAttribute('aria-label','Tam ekran ev sahibi skor düzelt');hudAwayUndo.setAttribute('aria-label','Tam ekran rakip skor düzelt');
 const hudClock=button(doc,'▶ Kronometre',()=>{if(mayControlMatch()&&!clockBtn.disabled)clockBtn.click()});hudClock.setAttribute('aria-label','Tam ekran kronometre başlat veya duraklat');
 const hudNextHalf=button(doc,'2. yarı',()=>{if(mayControlMatch()&&control.phase==='half')actions.querySelectorAll('button')[2].click()});hudNextHalf.hidden=true;
 const hudReplay=button(doc,'↶ 15 sn',()=>{if(role!=='camera'&&!replayButton.disabled)replayButton.click()}),hudGoalReplay=button(doc,'⚽ Gol tekrar',()=>{if(role!=='camera'&&!goalReplayButton.disabled)goalReplayButton.click()});
 hudReplay.setAttribute('aria-label','Tam ekranda 15 saniye pozisyon tekrarı');hudGoalReplay.setAttribute('aria-label','Tam ekranda gol tekrarı');
 const hudLive=button(doc,'▶ Canlı',()=>{if(role!=='camera')returnLive.click()});
 const programControls=[];
 function paintProgramVolume(){if(hybridDesk())syncAudioMonitor();for(const {range,toggle,readout} of programControls){range.value=String(programVolume);toggle.textContent=programMuted?'Yayın sesi aç':'Yayın sesi kapat';toggle.setAttribute('aria-pressed',String(programMuted));readout.textContent=programMuted?'Sessiz':programVolume+'%'}}
 function makeProgramVolume(){const box=node(doc,'div','cast-program-volume'),toggle=button(doc,'Yayın sesi kapat',()=>toggleProgramMute(!programMuted)),range=node(doc,'input','cast-program-volume-range'),readout=node(doc,'span','cast-program-volume-readout','100%');range.type='range';range.min='0';range.max='100';range.step='5';range.value='100';range.setAttribute('aria-label','Yayına giden ses seviyesi');toggle.setAttribute('aria-label','Yayın sesini aç veya kapat');range.addEventListener('input',()=>{programVolume=Math.max(0,Math.min(100,Number(range.value)||0));paintProgramVolume();schedulePublish()});box.append(toggle,range,readout);programControls.push({range,toggle,readout});return box}
 const hudVolume=makeProgramVolume(),normalVolume=makeProgramVolume();paintProgramVolume();
 const voiceControls=[];const voiceNote=node(doc,'p','broadcast-note','Güvenli ham ses her yeni oturumda varsayılandır. Efekti yalnızca sesli gizli provada deneyin. Ses kesilirse Ham sese dön düğmesine basın; kamera ve YouTube oturumu açık kalır.');const voiceStatus=node(doc,'p','meta','');voiceStatus.setAttribute('role','status');
 function paintVoiceSettings(){for(const row of voiceControls){row.tone.value=voiceSettings.tone;row.isolation.value=voiceSettings.isolation}voiceStatus.textContent=(voiceSettings.tone==='spiker'?'Tok spiker sesi':'Doğal ses')+' · '+({off:'İzolasyon kapalı',light:'Hafif izolasyon',balanced:'Dengeli izolasyon',strong:'Güçlü izolasyon'}[voiceSettings.isolation])+(hybridDesk()?' · Ayar telefonun yayın çıkışına uygulanır.':' · Yalnızca yayın sesine uygulanır.');}
 function applyVoiceSettings(value,{persist=true}={}){const next=normalizeCastVoice(value);const changed=next.tone!==voiceSettings.tone||next.isolation!==voiceSettings.isolation;voiceSettings=next;paintVoiceSettings();if(persist&&changed)schedulePublish()}
 function makeVoiceControls(){const box=node(doc,'section','cast-section cast-voice-controls'),tone=node(doc,'select'),isolation=node(doc,'select');tone.setAttribute('aria-label','Spiker ses efekti');isolation.setAttribute('aria-label','Dış ses izolasyonu');for(const [v,t] of [['natural','Doğal / güvenli'],['spiker','Tok spiker (deneme)']])tone.append(option(doc,v,t));for(const [v,t] of [['off','Kapalı'],['light','Hafif'],['balanced','Dengeli'],['strong','Güçlü']])isolation.append(option(doc,v,t));const update=()=>applyVoiceSettings({tone:tone.value,isolation:isolation.value});tone.addEventListener('change',update);isolation.addEventListener('change',update);box.append(node(doc,'h3','','SPİKER SESİ'),label(doc,'Ses karakteri',tone),label(doc,'Dış ses azaltma',isolation));voiceControls.push({tone,isolation});return box}
 const voicePanel=makeVoiceControls();voicePanel.append(button(doc,'Ham sese dön (güvenli)',()=>applyVoiceSettings(CAST_VOICE_DEFAULT)),voiceStatus,voiceNote);paintVoiceSettings();
 const headsetPanel=node(doc,'section','cast-section cast-headset-panel'),headsetStatus=node(doc,'p','meta','Kulaklık takın ve Mac ses çıkışında kulaklığı seçin. Kendi sesinizi düşük gecikmeyle dinlemek için kulaklık kullanın.'),headsetMic=node(doc,'select',''),headsetOutput=node(doc,'select','');headsetStatus.setAttribute('role','status');headsetMic.setAttribute('aria-label','Kulaklık mikrofonu');headsetOutput.setAttribute('aria-label','Kulaklık ses çıkışı');headsetMic.append(option(doc,'','Sistem varsayılan mikrofonu'));headsetOutput.append(option(doc,'','Sistem varsayılan ses çıkışı'));
 const HeadsetContext=doc.defaultView?.AudioContext||doc.defaultView?.webkitAudioContext;
 let headsetListen=false,headsetContext=null,headsetGain=null,headsetSource=null,headsetMonitorGeneration=0;
 const headsetVolume=node(doc,'input','');headsetVolume.type='range';headsetVolume.min='0';headsetVolume.max='100';headsetVolume.value='25';headsetVolume.setAttribute('aria-label','Kulaklıktan duyulan ses seviyesi');const monitorGain=()=>Math.max(0,Math.min(1,Number(headsetVolume.value)/100));
 headsetVolume.addEventListener('input',()=>{if(headsetGain&&headsetContext)headsetGain.gain.setTargetAtTime(monitorGain(),headsetContext.currentTime,.01)});
 function paintHeadset(){headsetStart.textContent=headsetStream?'Mikrofonu değiştir / yeniden aç':'Kulaklık mikrofonunu aç';headsetStop.disabled=!headsetStream;headsetListenBtn.disabled=!headsetStream;headsetListenBtn.textContent=headsetListen?'Kendi sesimi dinlemeyi kapat':'Kendi sesimi kulaklıktan dinle';headsetListenBtn.setAttribute('aria-pressed',String(headsetListen));headsetOutput.disabled=typeof HeadsetContext?.prototype?.setSinkId!=='function';headsetPanel.dataset.monitorMode=headsetListen?'direct':'off';paintLocalDevice()}
 async function refreshHeadsetDevices(){if(typeof media?.enumerateDevices!=='function')return;try{const devices=await media.enumerateDevices();for(const [el,kind,caption] of [[headsetMic,'audioinput','Sistem varsayılan mikrofonu'],[headsetOutput,'audiooutput','Sistem varsayılan ses çıkışı']]){const prior=el.value;el.replaceChildren(option(doc,'',caption));for(const [i,d] of devices.filter(d=>d.kind===kind&&d.deviceId&&d.deviceId!=='default').entries())el.append(option(doc,d.deviceId,d.label||((kind==='audioinput'?'Mikrofon ':'Ses çıkışı ')+(i+1))));if([...el.options].some(o=>o.value===prior))el.value=prior}}catch{}}
 // Use a direct Web Audio path rather than an HTML media element with a playback buffer.
 // Resume on the operator's gesture before requesting microphone permission.
 function primeHeadsetMonitor(){if(!HeadsetContext)return null;if(!headsetContext||headsetContext.state==='closed'){headsetContext=new HeadsetContext({latencyHint:'interactive'});headsetGain=headsetContext.createGain();headsetGain.gain.value=0;headsetGain.connect(headsetContext.destination)}const ctx=headsetContext;void ctx.resume().catch(()=>{});return ctx}
 function stopHeadsetMonitor(){++headsetMonitorGeneration;headsetListen=false;try{headsetSource?.disconnect();headsetGain?.disconnect()}catch{}headsetSource=headsetGain=null;const ctx=headsetContext;headsetContext=null;if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{});paintHeadset()}
 async function playHeadsetMonitor(){if(!headsetStream)return;const token=++headsetMonitorGeneration;try{const ctx=primeHeadsetMonitor();if(!ctx)throw Error('Tarayıcı doğrudan ses dinlemeyi desteklemiyor.');if(typeof ctx.setSinkId==='function')await ctx.setSinkId(headsetOutput.value||'');if(token!==headsetMonitorGeneration||ctx!==headsetContext)return;await ctx.resume();if(token!==headsetMonitorGeneration||ctx!==headsetContext||!headsetStream)return;if(ctx.state!=='running')throw Error('Ses çıkışı başlatılamadı.');try{headsetSource?.disconnect()}catch{}headsetSource=ctx.createMediaStreamSource(headsetStream);headsetSource.connect(headsetGain);headsetGain.gain.setTargetAtTime(monitorGain(),ctx.currentTime,.01);headsetListen=true;const label=headsetStream.getAudioTracks()[0]?.label||'Seçilen mikrofon';headsetStatus.textContent=label+' · Doğrudan düşük gecikmeli kulaklık dinleme açık. Bluetooth donanımı ek gecikme oluşturabilir.'}catch(e){if(token!==headsetMonitorGeneration)return;stopHeadsetMonitor();headsetStatus.textContent='Mikrofon yayın sesine hazır. Dinleme açılamadı: '+(e.message||'Ses çıkışını kontrol edin.')+' Mac ses çıkışını kulaklık olarak seçin.'}paintHeadset()}
 function closeHeadset(){++headsetRequest;stopHeadsetMonitor();stopMedia(headsetStream);headsetStream=null;paintHeadset();publishDeviceState()}
 const headsetStart=button(doc,'Kulaklık mikrofonunu aç',async()=>{if(role==='camera'&&!publishingCamera||cameraOnly||!media?.getUserMedia)return;const token=++headsetRequest,deviceId=headsetMic.value;headsetStart.disabled=true;try{try{primeHeadsetMonitor()}catch{}const incoming=await media.getUserMedia({video:false,audio:{...(deviceId?{deviceId:{exact:deviceId}}:{}),latency:{ideal:.01},echoCancellation:true,noiseSuppression:true,autoGainControl:false}});if(token!==headsetRequest||!active){stopMedia(incoming);return}const previous=headsetStream;headsetStream=incoming;stopMedia(previous);setLocalMic(true);if(programMuted)toggleProgramMute(false);headsetStatus.textContent=(incoming.getAudioTracks()[0]?.label||'Kulaklık mikrofonu')+' yayın sesi olarak seçildi.';await playHeadsetMonitor();void refreshHeadsetDevices()}catch(e){if(token===headsetRequest){if(!headsetStream)stopHeadsetMonitor();headsetStatus.textContent='Mikrofon açılamadı. İzinleri ve kulaklık bağlantısını kontrol edin; mevcut ses korunuyor.'}}finally{if(token===headsetRequest){headsetStart.disabled=false;paintHeadset()}}});
 const headsetListenBtn=button(doc,'Kendi sesimi kulaklıktan dinle',()=>{if(headsetListen){stopHeadsetMonitor();headsetStatus.textContent='Kendi sesini dinleme kapalı. Yayın mikrofonu açık.'}else void playHeadsetMonitor()});
 const headsetStop=button(doc,'Kulaklık mikrofonunu kapat',()=>{closeHeadset();headsetStatus.textContent='Kulaklık mikrofonu kapalı; kamera sesine dönüldü.'});
 headsetOutput.addEventListener('change',()=>{if(headsetListen)void playHeadsetMonitor()});headsetPanel.append(node(doc,'h3','','KULAKLIK / SPİKER SESİ'),label(doc,'Kulaklık mikrofonu',headsetMic),label(doc,'Kulaklık ses çıkışı',headsetOutput),headsetStart,headsetListenBtn,headsetStop,label(doc,'Kendi sesini dinleme seviyesi',headsetVolume),headsetStatus);paintHeadset();void refreshHeadsetDevices();

 const hudMic=button(doc,'🎙 Mikrofon',toggleMic),
 hudVideo=button(doc,'Kamera',()=>{if(role==='director'&&selectedCamera&&directorVideos[selectedCamera]?.srcObject){if(statesBySlot[selectedCamera]?.remote)deviceCommand(selectedCamera,{type:'video',value:!statesBySlot[selectedCamera].video})}else if(stream&&!videoToggle.disabled)videoToggle.click();else if(role!=='director'&&!start.disabled)start.click()});
 hudMic.setAttribute('aria-label','Tam ekranda mikrofonu aç veya kapat');hudVideo.setAttribute('aria-label','Tam ekranda kamerayı aç veya kapat');
 const hudZoom=node(doc,'div','cast-preview-zoom'),hudZoomValue=node(doc,'strong','','Zoom —'),hudZoomRange=node(doc,'input','cast-preview-zoom-range');
 hudZoomRange.type='range';hudZoomRange.min='.5';hudZoomRange.max='20';hudZoomRange.step='any';hudZoomRange.setAttribute('aria-label','Tam ekranda kamera zoom ayarı');
 function hudZoomState(){
  if(role==='director'&&selectedCamera&&directorVideos[selectedCamera]?.srcObject)return remoteZoomState(selectedCamera);
  const z=zoom.controller.state();return {slot:null,range:z.range,actual:z.actual,busy:z.busy,target:zoom.target,scope:'local-'+zoom.controller.generation}
 }
 function requestHudZoom(value){const z=hudZoomState();if(!z.range||!Number.isFinite(value))return Promise.resolve(false);if(z.slot)return deviceCommand(z.slot,{type:'zoom',value:Math.min(z.range.max,Math.max(z.range.min,value))});return zoom.requestLive(Math.min(z.range.max,Math.max(z.range.min,value)))}
 function stepHudZoom(direction){const z=hudZoomState();if(!z.range||z.actual==null)return;void requestHudZoom((z.target??z.actual)+direction*(z.range.step||Math.max(.1,(z.range.max-z.range.min)/30)))}
 const hudZoomMinus=button(doc,'−',()=>stepHudZoom(-1)),hudZoomPlus=button(doc,'+',()=>stepHudZoom(1));
 hudZoomMinus.setAttribute('aria-label','Tam ekranda uzaklaştır');hudZoomPlus.setAttribute('aria-label','Tam ekranda yakınlaştır');
 const hudZoomPresets=node(doc,'div','cast-preview-zoom-presets');const hudZoomButtons=[.5,1,2,3,5,10,20].map(v=>{const b=button(doc,v+'×',()=>requestHudZoom(v));b.setAttribute('aria-label','Tam ekranda '+v+' kat zoom');hudZoomPresets.append(b);return [v,b]});
 const hudZoomBinding=bindCastZoomSlider(hudZoomRange,{getState:hudZoomState,request:requestHudZoom});
 hudZoom.append(hudZoomValue,hudZoomMinus,hudZoomRange,hudZoomPlus,hudZoomPresets);
 let hudZoomSignature='';function paintHudZoom(){const z=hudZoomState(),r=z.range,signature=JSON.stringify(z);if(signature===hudZoomSignature)return;hudZoomSignature=signature;hudZoomBinding.paint();hudZoomValue.textContent=z.actual!=null?'Zoom '+Number(z.actual.toFixed(2))+'×':r?'Zoom —':'Zoom desteklenmiyor';hudZoomMinus.disabled=!r||z.actual==null||z.actual<=r.min;hudZoomPlus.disabled=!r||z.actual==null||z.actual>=r.max;for(const [v,b] of hudZoomButtons)b.disabled=!r||(z.slot?v<r.min||v>r.max:!cameraZoomPresets(r).includes(v))}
  hudHome.append(hudHomeLabel,hudHomeScorer,hudHomeUndo,hudHomeGoal,hudHomeYellow,hudHomeRed);hudAway.append(hudAwayLabel,hudAwayScorer,hudAwayUndo,hudAwayGoal,hudAwayYellow,hudAwayRed);hudMiddle.append(hudClockText,hudClock,hudNextHalf,hudReplay,hudGoalReplay,hudLive);hudMatch.append(hudHome,hudMiddle,hudAway);const hudVoice=button(doc,'🎙 Ses efekti',()=>openTool('voice'));hudVoice.setAttribute('aria-label','Tam ekranda spiker sesi ayarları');hudCamera.append(hudMic,hudVideo,hudVolume,hudVoice);previewHUD.append(hudMatch,hudCamera,hudZoom,hudStatus);previewHUD.hidden=true;
 function paintPreviewHUD(){
  paintHudZoom();const m=currentOverlay(),v=broadcastScore(m),change=(el,t)=>{if(el.textContent!==t)el.textContent=t};
  const can=mayControlMatch(),cameraRole=captureOnly()||cameraOnly;hudMatch.hidden=cameraRole;if(!cameraRole){hudScorers.home.sync();hudScorers.away.sync()}hudCamera.hidden=false;hudVolume.hidden=cameraRole&&!publishingCamera;hudVoice.hidden=cameraRole&&!publishingCamera;hudStatus.hidden=can||cameraRole;
  change(hudStatus,can||cameraRole?'':'Maç kontrolü için karşılaşma ve yerel yayın modu seç.');
  change(hudHomeLabel,teamShort(v.home)+' · '+(m?.homeScore??'–'));change(hudAwayLabel,teamShort(v.away)+' · '+(m?.awayScore??'–'));
  change(hudClockText,(manual?control.clock:v.time)+(v.addedMinutes?' +'+v.addedMinutes:''));change(hudClock,control.running?'⏸ Duraklat':'▶ Kronometre');
  hudHomeGoal.disabled=hudAwayGoal.disabled=hudHomeYellow.disabled=hudHomeRed.disabled=hudAwayYellow.disabled=hudAwayRed.disabled=!can||control.phase==='end';hudHomeUndo.disabled=!can||!control.home;hudAwayUndo.disabled=!can||!control.away;hudClock.disabled=!can||clockBtn.disabled;
  hudNextHalf.hidden=!can||control.phase!=='half';hudReplay.disabled=replayButton.disabled||cameraRole;hudGoalReplay.disabled=goalReplayButton.disabled||cameraRole;hudLive.hidden=hybridDesk()?!statesBySlot[1]?.replaying:!replay.status().active;
  const selected=role==='director'&&selectedCamera?statesBySlot[selectedCamera]:null,remote=role==='director'&&!!directorVideos[selectedCamera]?.srcObject;
  const mic=micButtonState();hudMic.disabled=!mic.available||micBusy;hudVideo.disabled=remote?!selected?.remote:stream?videoToggle.disabled:role==='director'||start.disabled;
  change(hudMic,micBusy?'🎙 Bağlanıyor…':mic.off||mic.missing?'🎙 Mikrofon aç':'🎙 Mikrofon kapat');change(hudVideo,remote?(selected?.video?'Kamera kapat':'Kamera aç'):stream&&videoEnabled?'Kamera kapat':'Kamera aç');
 }

 previewSizeLabel.setAttribute('aria-live','polite');
 const previewMinus=button(doc,'−',()=>setPreviewSize(previewSize-1)),previewPlus=button(doc,'+',()=>setPreviewSize(previewSize+1));
 previewMinus.setAttribute('aria-label','Yayın önizlemesini küçült');previewPlus.setAttribute('aria-label','Yayın önizlemesini büyüt');
 const previewExpand=button(doc,'⛶ Tam ekran',()=>setPreviewFull(!previewFull));
 previewExpand.setAttribute('aria-label','Yayın önizlemesini tam ekran yap');
 function setPreviewSize(size){previewSize=Math.max(0,Math.min(previewSizes.length-1,size));previewStage.style.setProperty('--cast-preview-scale',previewSizes[previewSize]+'%');previewSizeLabel.textContent=previewSizes[previewSize]+'%';previewMinus.disabled=previewSize===0;previewPlus.disabled=previewSize===previewSizes.length-1}
 function setPreviewFull(full){previewFull=!!full;previewStage.classList.toggle('cast-preview-expanded',previewFull);root.classList.toggle('cast-preview-full-active',previewFull);previewExpand.textContent=previewFull?'✕ Normal görünüm':'⛶ Tam ekran';previewExpand.setAttribute('aria-label',previewFull?'Yayın önizlemesini normal görünüme döndür':'Yayın önizlemesini tam ekran yap');previewExpand.setAttribute('aria-pressed',String(previewFull));previewMinus.hidden=previewPlus.hidden=previewSizeLabel.hidden=previewFull;previewFit.hidden=previewHUD.hidden=!previewFull;if(previewFull){hudScorers.home.sync(true);hudScorers.away.sync(true);paintPreviewHUD()}previewExpand.focus()}
 previewControls.setAttribute('aria-label','Yayın önizleme boyutu');
 const previewQuality=button(doc,'Kalite',()=>openTool('quality'));previewQuality.setAttribute('aria-label','Canlı yayın kalitesi kontrolü');previewQuality.hidden=cameraOnly;
 const previewYouTube=button(doc,'YouTube yayını',()=>{if(cameraOnly||captureOnly()){switchToFullStudio(true);return}openTool('youtube')});previewYouTube.classList.add('cast-preview-youtube');previewYouTube.setAttribute('aria-label','YouTube yayınını aç veya başlat');
 const studioQuick=button(doc,'Tam stüdyo',()=>switchToFullStudio(false));studioQuick.classList.add('cast-preview-studio');studioQuick.hidden=!cameraOnly;
 previewControls.append(previewMinus,previewSizeLabel,previewPlus,previewFit,previewYouTube,previewQuality,studioQuick,previewExpand);previewControls.insertBefore(bulletinListenQuick,previewExpand);previewPicture.append(canvas);previewStage.append(previewControls,previewPicture,previewHUD);previewFrame.append(previewStage);setPreviewSize(previewSize);previewExpand.setAttribute('aria-pressed','false');
 const cameraActions=node(doc,'div','broadcast-actions cast-camera-actions');cameraActions.append(start,stop,flipBtn,videoToggle,mute,resumeVideo);const publisherLeave=button(doc,'Rejiden ayrıl (yayın devam eder)',()=>{if(hybridPhone())switchToFullStudio(false);else if(publishingCamera)leaveRoom.click()});publisherLeave.hidden=true;cameraDevicePanel.append(remoteConsent.l,audioConsent.l,cameraRetry,publisherLeave,cameraPeerStatus,node(doc,'p','broadcast-note','İzinler yalnızca bu bağlantı içindir. Yayın sürerken kamerayı kapatmadan Rejiyi yeniden bağla ile izinleri değiştir.'));remoteConsent.e.addEventListener('change',()=>{if(stream&&role==='camera'){if(!remoteConsent.e.checked)publishDeviceState();else msg.textContent='Reji kontrolünü etkinleştirmek için kamerayı yeniden bağla.'}});audioConsent.e.addEventListener('change',()=>{if(stream&&role==='camera'){if(!audioConsent.e.checked){if(publishingCamera)void retryPreview();else setLocalMic(false);publishDeviceState();msg.textContent='Ses paylaşımı kapatıldı. Yeniden açmak için izin verip kamerayı yeniden başlatın.'}else msg.textContent='Sesi paylaşmak için kamerayı yeniden bağla.'}});paintLocalDevice();
 let keySide='home',keyboardEnabled=true;
 const shortcutPanel=node(doc,'section','cast-section cast-key-guide'),shortcutStatus=node(doc,'p','meta','Klavye: H = ev sahibi · J = rakip.');
 const shortcutToggle=button(doc,'Kısayolları kapat',()=>{keyboardEnabled=!keyboardEnabled;shortcutToggle.textContent=keyboardEnabled?'Kısayolları kapat':'Kısayolları aç';paintKeySide()});
 const shortcutTable=node(doc,'div','cast-key-list');
 function paintKeySide(){keyBadge.textContent=keyboardEnabled?'⌨ '+(keySide==='home'?'EV':'RAKİP')+' · H/J':'⌨ KAPALI';shortcutStatus.textContent=(keyboardEnabled?'Klavye açık · ':'Klavye kapalı · ')+(keySide==='home'?'EV SAHİBİ':'RAKİP')+' · H / J ile değiştir';}
 for(const [i,row] of CAST_EVENTS.entries()){const key=CAST_EVENT_KEYS[i];shortcutTable.append(node(doc,'div','cast-key-row',key+' · '+row[1]));for(const side of ['home','away']){const b=teamUI[side].eventButtons[i];b.title+=' · '+key+' (H/J takım seç)';b.setAttribute('aria-keyshortcuts',key);b.dataset.key=key}}
 for(const side of ['home','away']){teamUI[side].subBtn.dataset.key='Z';teamUI[side].correction.dataset.key='X';teamUI[side].scorerCorrection.dataset.key='C'}
 for(const [k,v] of Object.entries({H:'Ev sahibi',J:'Rakip',K:'Kronometre',L:'İlk 11',Z:'Oyuncu değişikliği',X:'Skor düzelt',C:'Golcüyü düzelt',V:'15 sn tekrar',B:'Gol tekrarı',N:'Canlıya dön',M:'Yayın sesi',',':'İlk yarı','.':'Devre arası','/':'İkinci yarı',';':'Maç sonu'}))shortcutTable.append(node(doc,'div','cast-key-row',k+' · '+v));
 shortcutPanel.append(node(doc,'h3','','KLAVYE KISAYOLLARI'),shortcutToggle,shortcutStatus,node(doc,'p','meta','Önce H/J ile takımı seç, istersen oyuncuyu listeden seç. Ardından olay tuşuna bas. Yazı alanları, açık pencereler ve basılı tutulan tuşlar komut göndermez.'),shortcutTable);
 const keyBadge=button(doc,'⌨ EV · H/J',()=>openTool('keyboard'));keyBadge.hidden=true;
 function handleDeskKey(e){
  if(!keyboardEnabled||!active||!root.isConnected||captureOnly()||cameraOnly||layout.phone||castDialogOpen(roomDialog)||castDialogOpen(toolDialog))return;
  const key=castDeskKey(e);if(!key)return;
  if(key==='H'||key==='J'){keySide=CAST_DESK_KEYS[key];keyBadge.textContent='⌨ '+(keySide==='home'?'EV':'RAKİP')+' · H/J';paintKeySide();e.preventDefault();return}
  const ui=teamUI[keySide],index=CAST_EVENT_KEYS.indexOf(key),target=index>=0?ui.eventButtons[index]:{K:clockBtn,L:sceneBar.children[2],Z:ui.subBtn,X:ui.correction,C:ui.scorerCorrection,V:replayButton,B:goalReplayButton,N:returnLive,M:programControls[0]?.toggle,',':actions.children[0],'.':actions.children[1],'/':actions.children[2],';':actions.children[3]}[key];
  if(target&&!target.disabled){e.preventDefault();target.click()}
 }
  const quickTools=node(doc,'div','cast-tool-dock');const toolsById={},toolDialog=node(doc,'dialog','cast-tool-dialog');toolDialog.setAttribute('aria-label','Reji ayarları');
 const toolHeading=node(doc,'h3','','KONTROL'),toolClose=button(doc,'✕ Kapat',closeToolDialog),toolHeader=node(doc,'div','cast-tool-dialog-head');toolHeader.append(toolHeading,toolClose);toolDialog.append(toolHeader);
 const addTool=(id,title,content,caption=title)=>{const shell=node(doc,'div','cast-tool-body');shell.hidden=true;shell.append(content);toolDialog.append(shell);toolsById[id]={title,shell};const b=button(doc,caption,()=>openTool(id));b.setAttribute('aria-label',title);b.dataset.tool=id;quickTools.append(b);return b};
 function openTool(id){if(captureOnly()||id==='keyboard'&&(cameraOnly||captureOnly()||layout.phone))return;if(id==='sponsor'||id==='ad')void refreshSponsorArchive();if(id==='ad')paintShowcaseControls();if(id==='magazine'){paintBulletin();void refreshLeaguePages()};if(id==='clips')eventArchive.open();else eventArchive.pause();if(id==='voice')paintVoiceSettings();if(id==='device')paintDeviceInfo();if(id==='youtube'){paintYouTubeRole();yt.syncPrivacy?.();void yt.refresh(false)}const entry=toolsById[id];if(!entry)return;if(castDialogOpen(roomDialog))closeRoomDialog();for(const tool of Object.values(toolsById))tool.shell.hidden=tool!==entry;toolHeading.textContent=entry.title;showCastDialog(toolDialog)}
 function closeToolDialog(){eventArchive.pause();yt.clearSecret();hideCastDialog(toolDialog)}
 toolDialog.addEventListener('cancel',e=>{e.preventDefault();closeToolDialog()});
 const grid=node(doc,'div','broadcast-grid');grid.append(label(doc,'Karşılaşma',select),teamEditor,label(doc,'Skor kaynağı',mode),label(doc,'Kamera kalitesi',quality),label(doc,'Yayın sahnesi',scene),label(doc,'Sponsor',sponsorSelect),score.l,logoToggle.l,sponsorToggle.l,normalVolume,headsetPanel,sourceNote);
 const qualityLivePanel=node(doc,'section','cast-section cast-live-quality-panel'),qualityLiveStatus=node(doc,'p','meta','Canlı yayında yalnızca bit hızı değişir; çözünürlük ve FPS yeni yayın gerektirir.');qualityLiveStatus.setAttribute('role','status');
 const qualityLiveButtons=[];async function changeStudioQuality(choice){if(hybridDesk()){if(!statesBySlot[1]?.remote){qualityLiveStatus.textContent='Telefon reji kontrolüne henüz bağlı değil.';return}const command={type:'program',value:({auto:'qualityAuto',smooth:'qualitySmooth',balanced:'qualityBalanced',high:'qualityHigh'})[choice]};qualityLiveStatus.textContent='Telefonun kalite ayarı onayı bekleniyor…';const ok=await peerPreview.commandWithAck(1,command);qualityLiveStatus.textContent=ok?'Telefon yeni kalite sınırını onayladı. Yayın devam ediyor.':'Telefon kaliteyi değiştiremedi. Yayıncı cihazı kontrol edin.';return}const ok=yt?.setLiveQuality?.(choice);qualityLiveStatus.textContent=ok?'Canlı kalite sınırı değişti. Çözünürlük/FPS ve yayın oturumu korunuyor.':'Canlı yayın başlamalı ve cihaz anlık bit hızı ayarını desteklemeli.'}
 for(const [v,t] of [['auto','Otomatik'],['smooth','Akıcılık · 1.2 Mb/sn'],['balanced','Dengeli'],['high','Yüksek · bağlantı uygunsa']]){const b=button(doc,t,()=>void changeStudioQuality(v));qualityLiveButtons.push(b);qualityLivePanel.append(b)}qualityLivePanel.prepend(node(doc,'h3','','CANLI YAYIN KALİTESİ'));qualityLivePanel.append(qualityLiveStatus);
 const devicePanel=node(doc,'section','cast-section cast-device-test'),deviceInfo=node(doc,'p','meta',''),deviceResult=node(doc,'p','broadcast-status','Cihaz testi henüz yapılmadı.'),deviceCodecList=node(doc,'div','cast-device-codecs');
 function paintDeviceInfo(){const p=sourceGeometry(programSourceInfo(false));deviceInfo.textContent=p.width&&p.height?'Şu an kamera: '+p.width+'×'+p.height+' · '+p.fps+' FPS (bildirilen)':'Kamera henüz açık değil.'}
 const deviceCodecTest=button(doc,'4K60 kodlayıcı desteğini kontrol et',async()=>{deviceCodecTest.disabled=true;try{const codecs=await probeCast4KCodecs();deviceCodecList.replaceChildren(...codecs.map(c=>node(doc,'p','meta',c.name+': '+(c.supported?'tarayıcı desteği bildirildi'+(c.hardwareHint?' (donanım tercih isteği kabul edildi)':''):'destek bildirilmedi'))));deviceResult.textContent='Bu liste tarayıcının bildirdiği desteği gösterir; sürekli 4K60 yayın garantisi değildir.'}finally{deviceCodecTest.disabled=false}});
 const deviceCameraTest=button(doc,'4K / 60 FPS kamerayı ölç',async()=>{
  if(deviceTestBusy||applyingQuality||flipping||zoom.controller.state().busy)return;
  if(yt?.isPublishing?.()||hybridDesk()||captureOnly()){deviceResult.textContent='Test için yayını durdurup ana kamera cihazında yayın stüdyosunu açın.';return}
  const track=stream?.getVideoTracks?.()[0];if(!track){deviceResult.textContent='Önce bu cihazın kamerasını açın.';return}
  deviceTestBusy=true;deviceCameraTest.disabled=true;quality.disabled=true;flipBtn.disabled=true;deviceResult.textContent='Kamera 4K60 deneniyor. Mevcut ayar testten sonra geri yüklenir; YouTube’a veri gönderilmez.';
  try{const out=await probeCast4KCamera({track,video,isCurrent:()=>active&&stream?.getVideoTracks?.()[0]===track&&!yt?.isPublishing?.(),onActual:async(actual)=>{
   const codecs=await probeCast4KCodecs();deviceCodecList.replaceChildren(...codecs.map(c=>node(doc,'p','meta',c.name+': '+(c.supported?'destek bildirildi':'destek bildirilmedi'))));
   if(video.videoWidth!==actual.width||video.videoHeight!==actual.height)return null;
   const preferred=codecs.find(c=>c.supported&&c.name==='H.264')||codecs.find(c=>c.supported&&c.name==='HEVC')||codecs.find(c=>c.supported);
   if(!preferred)return null;
   const result=await benchmarkCastVideo({getSource:()=>video,profile:{width:actual.width,height:actual.height,frameRate:60,bitrate:18000000},codec:preferred.codec,bitrate:18000000,frames:8,budgetMs:1700});
   return {...result,name:preferred.name};
  }});
   if(!active)return;const measured=out.measuredFps==null?' · gerçek kare hızı ölçülemedi':' · ölçülen '+out.measuredFps+' FPS';
   deviceResult.textContent=out.status==='measured'?'Kamera testinde '+out.width+'×'+out.height+' / '+out.fps+' FPS'+measured+(out.encoding?.status==='measured'?' · '+out.encoding.name+' kısa kodlama testi '+out.encoding.fps+' FPS':'')+(out.restored?' · Önceki kamera ayarı geri geldi.':' · Kamera ayarını tekrar seçin.'):out.status==='cancelled'?'Test iptal edildi.':'Tarayıcı 4K60 kamera testini tamamlayamadı.'+(out.restored?' Önceki ayar korundu.':'');
  }finally{deviceTestBusy=false;deviceCameraTest.disabled=false;quality.disabled=false;paintLocalDevice();paintDeviceInfo()}
 });
 devicePanel.append(node(doc,'h3','','iPHONE / CİHAZ PERFORMANSI'),deviceInfo,deviceCameraTest,deviceCodecTest,deviceResult,deviceCodecList,node(doc,'p','broadcast-note','4K canlı aktarım henüz açılmadı: mevcut 2 saniyelik aktarım yolunda yaklaşık '+CAST_TRANSPORT_LIMIT.maxTotalKbps/1000+' Mb/sn toplam veri sınırı bulunuyor. Otomatik yayın gerçek kamerayı ve kodlayıcıyı ölçerek sürdürülebilir Full HD/60 FPS veya daha düşük profili seçer.'));
 const ytRolePanel=node(doc,'div','cast-youtube-role-panel'),ytRoleInfo=node(doc,'p','meta',''),ytRoleSwitch=button(doc,'Bu cihazda tam stüdyoya geç',()=>switchToFullStudio(true));
 ytRolePanel.append(ytRoleInfo,ytRoleSwitch);
 function paintYouTubeRole(){ytRolePanel.hidden=!hybridDesk();ytRoleInfo.textContent=hybridDesk()?'Bu odada telefon yayıncıdır. Bilgisayardan yayın başlatmak için tam stüdyoya geç. Telefonun aktif yayınını önce kendisinden durdur.':'Bu cihaz doğrudan YouTube yayını başlatabilir.';}
 const ytStatus=node(doc,'p','broadcast-status','');ytStatus.setAttribute('role','status');ytStatus.hidden=true;
 const ytStop=button(doc,'■ YouTube durdur',()=>void yt?.stopPublishing?.());ytStop.hidden=true;ytStop.setAttribute('aria-label','YouTube yayınını durdur');toolbar.insertBefore(ytStop,exit);toolbar.insertBefore(keyBadge,exit);let autoClosed=false;
 yt=cameraOnly?{element:node(doc,'div'),refresh:()=>{},dispose:()=>{},clearSecret:()=>{}}:createCastYouTubeControl(doc,{getProgramCanvas:()=>{renderProgramFrame(performance.now(),true);encoderRenderAt=performance.now();return canvas},getProgramAudioGain:()=>programMuted?0:programVolume/100,getProgramVoice:()=>bulletinAirActive()?{tone:'natural',isolation:'off'}:voiceSettings,getProgramSourceInfo:programSourceInfo,prepareProgramSource,getProgramAudioTrack:()=>{if(role==='camera'&&!publishingCamera||replay.status().active||adMode)return null;return bulletinAirActive()?bulletinAudioTrack():programMic()},isProgramReady:()=>active&&!deviceTestBusy&&!hybridDesk()&&(role!=='camera'||publishingCamera)&&!adMode&&!showcaseLocalPreview,getProgramBlockReason:()=>deviceTestBusy?'Cihaz testi bitene kadar bekleyin.':hybridDesk()?'Bu odada telefon YouTube yayıncısı. Önce bu cihazda tam stüdyoya geçin.':showcaseLocalPreview?'Önce yerel reklam provasını durdurun.':'Önce yayın ekranını açın; reklam provası kapalı olmalıdır.',getPrivacy:()=>youtubePrivacy,onPrivacyChanged:v=>{youtubePrivacy=privacyMode(v);paintPrivacy();schedulePublish()},isCameraOpen:()=>!!stream,canOpenStudio:()=>!layout.phone&&role!=='camera',onProfile:profile=>{programProfile=profile;canvas.width=profile?.width||(quality.value.startsWith('1080')?1920:1280);canvas.height=profile?.height||(quality.value.startsWith('1080')?1080:720)},onLiveStatus:(p,detail)=>{
  const prior=livePhase;livePhase=p;if(p!=='idle'&&p!=='stopping')void keepAwake();else if(p==='idle'&&!stream&&role!=='director'&&!bulletinStartedAt)releaseAwake();if((prior==='idle'&&p!=='idle')||p==='stopping'){bulletinLiveListen=false;bulletinPlayer.monitor(false)}else if(p==='idle')bulletinLiveListen=false;root.classList.toggle('cast-youtube-onair',p==='live');
  if(ytTool)ytTool.textContent=p==='live'?'🔴 YouTube':p==='idle'?'YouTube':'YouTube •';previewYouTube.textContent=p==='live'?'🔴 YouTube':p==='idle'?'YouTube yayını':'YouTube •';
  ytStop.hidden=p==='idle';ytStop.disabled=p==='stopping';ytStatus.textContent=detail||'';
  ytStatus.title=detail||'';ytStatus.hidden=p==='idle'&&prior==='idle';msg.hidden=!ytStatus.hidden;
  if(p==='idle'){autoClosed=false;if(publishingCamera&&!hybridPhone()){publishingCamera=false;updateRole()}if(hybridPhone())publishDeviceState()}
  if(hybridPhone())publishDeviceState();if((p==='preparing'||p==='live')&&!autoClosed){autoClosed=true;if(castDialogOpen(toolDialog)&&!toolsById.youtube?.shell.hidden)closeToolDialog()}
 }});yt.element.prepend(ytRolePanel);paintYouTubeRole();ytTool=addTool('youtube','Google ile YouTube hesabı ve yayın',yt.element,'YouTube');
 addTool('keyboard','Klavye kısayolları',shortcutPanel,'Klavye');addTool('setup','Maç / kamera ayarları',grid,'Takımlar / Ayar');addTool('voice','Spiker sesi / mikrofon izolasyonu',voicePanel,'Ses efekti');addTool('quality','Canlı yayın kalitesi',qualityLivePanel,'Kalite');addTool('device','Cihaz performansı ve 4K testi',devicePanel,'Cihaz testi');addTool('connection','Reji görüntü bağlantısı',roomEntry,'Bağlantı');addTool('privacy','YouTube yayın görünürlüğü',privacyPanel,'Gizlilik');addTool('sponsor','Sponsor logoları',sponsorPanel,'Sponsor');addTool('ad','Reklam / video masası',adPanel,'Reklam');addTool('graphics','Grafik ve alt yazı',settings,'Grafik');addTool('news','Kayan haber alt yazısı',newsPanel,'Haber');addTool('magazine','Maç arası TV ekranı',magPanel,'TV ekranı');addTool('clips','Klip ve kare',clips,'Kayıt');addTool('destination','OBS / yayın çıkışı',destination,'OBS');addTool('log','Maç olayları',log,'Olaylar');addTool('rosterHome','Ev sahibi esame ve kadro',teamUI.home.rosterEdit,'Ev kadro');addTool('rosterAway','Deplasman esame ve kadro',teamUI.away.rosterEdit,'Rakip kadro');
 const zoomDock=node(doc,'div','cast-zoom-dock');zoomDock.append(zoom.element);
 const zoomStateObserver=new MutationObserver(()=>{if(role==='camera')publishDeviceState()});zoomStateObserver.observe(zoom.element,{attributes:true,attributeFilter:['aria-busy']});
 const monitorStatus=node(doc,'div','cast-monitor-status'),hybridStudioLink=safeLink('YouTube Studio (gerçek yayın kontrolü)','https://studio.youtube.com/channel/UC5hDAWoPiNP-qc9fmiwo7CA');hybridStudioLink.classList.add('cast-hybrid-studio-link');const hybridMonitorNote=node(doc,'span','cast-hybrid-monitor-note','Reji izleme görüntüsü 12 FPS hedefli · PC’den dinlemek için Seçili kamera sesini dinle. Yayın mikrofonu telefonda.');monitorStatus.append(msg,ytStatus,hybridMonitorNote,hybridStudioLink);msg.title=msg.textContent;new MutationObserver(()=>msg.title=msg.textContent).observe(msg,{childList:true,characterData:true,subtree:true});
 monitor.append(previewFrame,cameraSwitch,directorDevicePanel,replayDock,cameraActions,cameraDevicePanel,zoomDock,sceneBar,quickTools,monitorStatus);
 const panel=node(doc,'div','broadcast-settings-panel');panel.setAttribute('aria-label','Tüm yayın kontrolleri');panel.append(board);
 root.append(node(doc,'h2','','KayalıCast Pro • Yayın Masası'),node(doc,'p','broadcast-note','Kamera, maç grafikleri, klipler ve doğrudan YouTube çıkışı. Reji için güncel Chrome, ek kameralar için iPhone veya Android kullan.'),toolbar,video,monitor,panel,roomDialog,toolDialog);
 cameraDevicePanel.hidden=true;remoteConsent.l.hidden=true;audioConsent.l.hidden=true;paintLocalDevice();if(cameraOnly){previewYouTube.textContent='Tam yayın stüdyosu';root.classList.add('cast-camera-role');boardJump.hidden=adJump.hidden=sceneStatus.hidden=startRoom.hidden=hybridStart.hidden=replayDock.hidden=true;start.disabled=true;msg.textContent='Önce reji odasına bağlan.'}paintReplay(replay.status());if(!cameraOnly){void refreshSponsorArchive();void refreshLeaguePages()}requestAnimationFrame(draw);return root;
}
