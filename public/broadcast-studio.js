import {castOverlayURL,makeLocalClip,youtubeVideoID} from './cast-tools.js?v=148';
import {FootballBroadcastControl} from './broadcast-control.js?v=148';
import {CAST_EVENTS,safeKitColor,kitTextColor,teamShort,clubSide,parseRoster,playerName,rosterForMatch,substituteRoster,remoteMatch,roomCode} from './cast-match.js?v=148';
// Local rehearsal only. The browser never receives a YouTube key or sends media.
export function broadcastScore(match,now=Date.now()){
 const score=v=>v===null||v===undefined||v===''?'–':Number.isInteger(Number(v))&&Number(v)>=0?String(v):'–';
 if(!match)return {home:'EV SAHİBİ',away:'DEPLASMAN',score:'–  :  –',time:'MAÇ SEÇİN'};
 const status=match.status==='finished'?'MAÇ SONU':match.status==='scheduled'?'MAÇ ÖNCESİ':String(match.minute||'CANLI');
 return {home:String(match.home||'Ev sahibi'),away:String(match.away||'Deplasman'),score:score(match.homeScore)+'  :  '+score(match.awayScore),time:status};
}
export function localCameraConstraints(quality='720'){
 const high=quality==='1080';return {video:{facingMode:{ideal:'environment'},width:{ideal:high?1920:1280},height:{ideal:high?1080:720},frameRate:{ideal:30,max:30}},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}};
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
function option(doc,value,text){const o=node(doc,'option','',text);o.value=value;return o}
function naturalImage(url,ImageClass,origin){
 return new Promise(resolve=>{try{if(!url)return resolve(null);const u=new URL(url,origin);if(u.origin!==origin||!['http:','https:'].includes(u.protocol))return resolve(null);const i=new ImageClass();i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src=u.href}catch{resolve(null)}});
}
function contain(ctx,img,x,y,w,h){if(!img)return;const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)return;const ratio=Math.min(w/iw,h/ih);ctx.drawImage(img,x+(w-iw*ratio)/2,y+(h-ih*ratio)/2,iw*ratio,ih*ratio)}
function text(ctx,str,x,y,size,color='#fff',align='left',maxWidth=1000){ctx.font='800 '+size+'px system-ui, sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(str||''),x,y,maxWidth)}
export function drawBroadcastFrame(canvas,{video,match,logo,sponsor,scene='camera',score=true,showSponsor=true,showLogo=true,sponsorName='',test=true,goal='',homeCrest=null,awayCrest=null,eventBanner='',lowerThird='',graphic='classic',homeColor='#a91c37',awayColor='#efc523',goalText=''}={}){
 const ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height,s=w/1280;ctx.save();ctx.scale(s,s);ctx.fillStyle='#15171a';ctx.fillRect(0,0,1280,720);
 if(scene==='camera'&&video?.readyState>=2&&video.videoWidth&&video.videoHeight){const f=Math.min(1280/video.videoWidth,720/video.videoHeight),vw=video.videoWidth*f,vh=video.videoHeight*f;ctx.drawImage(video,(1280-vw)/2,(720-vh)/2,vw,vh)}
 else{ctx.fillStyle='#631023';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#eec527';ctx.fillRect(0,0,1280,9);ctx.fillRect(0,711,1280,9);contain(ctx,logo,530,104,220,150);text(ctx,scene==='half'?'DEVRE ARASI':scene==='lineup'?'İLK 11':scene==='end'?'MAÇ SONU':scene==='ready'?'BİRAZDAN':scene==='sponsor'?'DESTEKÇİLERİMİZ':'KAMERA ÖNİZLEMESİ',640,310,54,'#ffcd27','center',1100);
  if(scene==='lineup'){const players=String(match?.lineup||'').split('\n').map(v=>v.trim()).filter(Boolean).slice(0,11);if(!players.length)text(ctx,'Onaylı ilk 11 henüz girilmedi',640,385,29,'#fff','center');else players.forEach((v,i)=>text(ctx,v,80+Math.floor(i/6)*630,355+i%6*49,25,'#fff','left',555))}
  else if(scene==='sponsor'){contain(ctx,sponsor,340,360,600,220);if(sponsorName)text(ctx,sponsorName,640,610,32,'#fff','center',1140);else text(ctx,'Sponsor seçin',640,395,34,'#fff','center')}
  else text(ctx,match?match.home+'  –  '+match.away:'Maç seçin',640,385,34,'#fff','center',1120);
 }
 if(score){
  const v=broadcastScore(match),hc=safeKitColor(homeColor),ac=safeKitColor(awayColor),purple=graphic==='light'?'#f5f5f5':'#39144c',ink=graphic==='light'?'#222':'#fff';
  ctx.fillStyle=hc;ctx.fillRect(32,28,135,48);ctx.fillStyle=purple;ctx.fillRect(167,28,132,48);ctx.fillStyle=ac;ctx.fillRect(299,28,135,48);
  text(ctx,teamShort(v.home),99,52,27,kitTextColor(hc),'center',126);text(ctx,v.score,233,52,30,ink,'center',125);text(ctx,teamShort(v.away),366,52,27,kitTextColor(ac),'center',126);
  ctx.fillStyle='#39144c';ctx.fillRect(167,76,132,30);text(ctx,v.time,233,91,17,'#fff','center',128);
 }
 if(showLogo){contain(ctx,logo,1170,24,76,76)}
 if(showSponsor&&sponsorName){ctx.fillStyle='#fff';ctx.fillRect(926,592,322,90);contain(ctx,sponsor,936,602,156,68);text(ctx,sponsorName,sponsor?1100:1087,638,19,'#83132a',sponsor?'left':'center',sponsor?140:304)}
 if(goal&&scene==='camera'){
  const gc=goal==='home'?safeKitColor(homeColor):safeKitColor(awayColor);
  ctx.fillStyle=gc;ctx.fillRect(32,116,402,42);text(ctx,goalText||('GOL! · '+(goal==='home'?match?.home:match?.away)),47,137,23,kitTextColor(gc),'left',372);
  ctx.fillStyle='#39144c';ctx.fillRect(32,158,402,39);text(ctx,broadcastScore(match).score+'  •  '+(goal==='home'?match?.home:match?.away),47,177,21,'#fff','left',372);
 }
 if(eventBanner&&scene==='camera'&&!goal){ctx.fillStyle='#39144c';ctx.fillRect(32,116,510,54);ctx.fillStyle='#ffcd27';ctx.fillRect(32,116,7,54);text(ctx,eventBanner,48,143,23,'#fff','left',479)}
 if(lowerThird&&scene==='camera'){ctx.fillStyle='#18191e';ctx.fillRect(32,555,766,78);ctx.fillStyle='#b3102a';ctx.fillRect(32,555,12,78);text(ctx,lowerThird,62,594,29,'#fff','left',718)}
 if(test){ctx.fillStyle='#611022';ctx.fillRect(32,656,265,30);text(ctx,'DENEME • YAYIN YOK',45,671,19,'#fff')}
 ctx.restore();
}
export function broadcastStudioView({document:doc=globalThis.document,matches=[],getMatches=()=>matches,sponsors=[],players=[],crestFor=()=>null,videoID='',openTVSettings=()=>{},onExit=()=>{},media=navigator.mediaDevices,ImageClass=globalThis.Image,origin=location.origin}={}){
 const root=node(doc,'section','card broadcast-studio'),select=node(doc,'select',''),quality=node(doc,'select',''),sponsorSelect=node(doc,'select',''),scene=node(doc,'select','');
 const ordered=[...matches].sort((a,b)=>(a.status==='live'?-1:b.status==='live'?1:a.status==='scheduled'&&b.status!=='scheduled'?-1:b.status==='scheduled'&&a.status!=='scheduled'?1:String(a.date).localeCompare(String(b.date))));
 select.append(option(doc,'','Maç seç'));for(const m of ordered)select.append(option(doc,m.id,m.home+' – '+m.away+' · '+String(m.date||'').slice(0,10)));if(ordered.length)select.value=ordered[0].id;
 for(const [v,t] of [['720','720p / 30 FPS (önerilen)'],['1080','1080p / 30 FPS']])quality.append(option(doc,v,t));
 sponsorSelect.append(option(doc,'','Sponsor yok'));for(const s of sponsors)sponsorSelect.append(option(doc,s.id,s.name));
 for(const [v,t] of [['camera','Kamera'],['ready','Birazdan'],['lineup','İlk 11'],['half','Devre arası'],['sponsor','Sponsor'],['end','Maç sonu']])scene.append(option(doc,v,t));
 const checkbox=(title,on=true)=>{const e=node(doc,'input');e.type='checkbox';e.checked=on;return {e,l:label(doc,title,e)}};
 const score=checkbox('Skor tabelası'),logoToggle=checkbox('TV logosu'),sponsorToggle=checkbox('Sponsor logosu');const video=node(doc,'video','broadcast-source');video.muted=true;video.playsInline=true;video.setAttribute('playsinline','');video.setAttribute('aria-hidden','true');
 const canvas=node(doc,'canvas','broadcast-canvas');canvas.width=1280;canvas.height=720;canvas.setAttribute('aria-label','Canlı yayın prova görüntüsü');let stream=null,active=true,request=0,logo=null,sponsor=null,sponsorName='',animation=0,loaded=false,homeCrest=null,awayCrest=null,manual=true,muted=false,lastDraw=0,lastClock='',eventBanner='',eventUntil=0,goalText='',goalDeadline=0,lowerThird='',clip=null,clipURL='',wakeLock=null;const control=new FootballBroadcastControl();
 const toolbar=node(doc,'div','broadcast-fullscreen-toolbar');
 const cameraStatus=node(doc,'span','cast-camera-chip','KAMERA KAPALI');
 let room='',revision=0,role='local',remoteState=null,remoteSeen=0,readTimer=null,publishTimer=null,writeBusy=false,publishPaused=false,retryAfter=0,lastSignature='',remoteOperation=0;
 const sceneStatus=node(doc,'span','cast-camera-chip','PROVA');
 const graphic=node(doc,'select','');graphic.append(option(doc,'classic','Premier tarzı · mor'),option(doc,'light','Açık merkez'));
 const homeColor=node(doc,'input','cast-kit-color'),awayColor=node(doc,'input','cast-kit-color');for(const x of [homeColor,awayColor])x.type='color';homeColor.value='#a91c37';awayColor.value='#efc523';
 const colorRow=node(doc,'div','cast-kit-colors');colorRow.append(label(doc,'Ev sahibi forma rengi',homeColor),label(doc,'Rakip forma rengi',awayColor));
 const lower=node(doc,'input','');lower.maxLength=80;lower.placeholder='Örn. Deniz Kerem Kaçar';
 const bannerBtn=button(doc,'Alt yazıyı göster',()=>{lowerThird=lowerThird?'':lower.value.trim();bannerBtn.textContent=lowerThird?'Alt yazıyı gizle':'Alt yazıyı göster';schedulePublish()},'outline');
 const settings=node(doc,'section','cast-section');settings.append(node(doc,'h3','','GRAFİK MASASI'),label(doc,'Skor grafik stili',graphic),node(doc,'p','meta','Forma renklerini maç öncesi iki takım için seçin; bunlar varsayılan örnek renklerdir.'),colorRow,label(doc,'Alt yazı (isim veya duyuru)',lower),bannerBtn);
 const destination=node(doc,'section','cast-section');
 const overlayURL=node(doc,'input','');overlayURL.readOnly=true;overlayURL.setAttribute('aria-label','OBS tarayıcı kaynağı');
 const links=node(doc,'div','cast-link-row');
 function safeLink(title,url){const a=node(doc,'a','outline',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
 const destStatus=node(doc,'p','meta','');
 const monitorID=youtubeVideoID(videoID);
 links.append(safeLink('YouTube Studio','https://studio.youtube.com/'),button(doc,'TV yayın bağlantısını ayarla',openTVSettings));
 if(monitorID)links.append(safeLink('Yayın bağlantısını izle','https://www.youtube.com/watch?v='+monitorID));
 const copy=button(doc,'OBS grafiğini kopyala',async()=>{if(!overlayURL.value)return;try{await navigator.clipboard.writeText(overlayURL.value);destStatus.textContent='Bağlantı kopyalandı.'}catch{overlayURL.select();destStatus.textContent='Bağlantıyı seçip kopyala.'}});
 destination.append(node(doc,'h3','','YAYIN ÇIKIŞI'),node(doc,'p','broadcast-note','OBS için şeffaf yayın grafiği: Tarayıcı Kaynağı, 1920 × 1080. Rejisör odası açınca bu adres odanın seçili sahnesini ve grafikleri gerçek OBS yayınına taşır. YouTube’a video göndermek için OBS veya imzalı iPhone yayın motoru gerekir.'),label(doc,'Tarayıcı kaynağı adresi',overlayURL),copy,destStatus,links);
 const clips=node(doc,'section','cast-section'),clipStatus=node(doc,'p','meta','Klipler yalnızca bu cihazda kalır; 30 saniye ile sınırlıdır.'),clipDownload=node(doc,'a','outline','Klibi indir');clipDownload.hidden=true;
 const clipPreview=node(doc,'video','cast-clip-preview');clipPreview.controls=true;clipPreview.playsInline=true;clipPreview.hidden=true;
 const clipBtn=button(doc,'● 30 sn klip kaydet',()=>{if(clip){clip.stop();return}try{if(!stream)throw Error('Önce kamerayı aç.');clip=makeLocalClip(canvas,stream.getAudioTracks(),blob=>{clip=null;clipBtn.textContent='● 30 sn klip kaydet';if(!active)return;if(clipURL)URL.revokeObjectURL(clipURL);clipURL=URL.createObjectURL(blob);clipDownload.href=clipURL;clipDownload.download='KayaliCast-klip.'+(blob.type.includes('mp4')?'mp4':'webm');clipDownload.hidden=false;clipPreview.src=clipURL;clipPreview.hidden=false;clipStatus.textContent='Klip hazır. İstersen kaydet.'},err=>{clip=null;clipBtn.textContent='● 30 sn klip kaydet';clipStatus.textContent=err});clipBtn.textContent='■ Kaydı durdur';clipStatus.textContent='KAYIT • Sadece cihazda.'}catch(e){clipStatus.textContent=e.message||'Bu tarayıcı klip kaydını desteklemiyor.'}});
 const still=button(doc,'▣ Grafikle birlikte kare al',()=>{canvas.toBlob(blob=>{if(!blob||!active)return;const url=URL.createObjectURL(blob);const a=node(doc,'a');a.href=url;a.download='KayaliCast-kare.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)},'image/png')});
 clips.append(node(doc,'h3','','KLİP VE KARE'),clipBtn,still,clipStatus,clipPreview,clipDownload);
 async function keepAwake(){try{if(navigator.wakeLock&&stream&&active&&!doc.hidden){wakeLock=await navigator.wakeLock.request('screen')}}catch{}}
 function releaseAwake(){if(wakeLock){void wakeLock.release().catch(()=>{});wakeLock=null}}

 const portraitHint=node(doc,'span','broadcast-rotate-hint','Yayın masası');
 const fullscreen=button(doc,'⛶ Yatay yayın',()=>applyLayout({type:'toggle'}));
 const exit=button(doc,'✕ Çık',()=>{cleanup();onExit()});
 exit.setAttribute('aria-label','Yayın stüdyosundan çık');
 const rejiJump=button(doc,'Reji',()=>roomPanel.scrollIntoView({block:'start',behavior:'instant'})),boardJump=button(doc,'Maç',()=>board.scrollIntoView({block:'start',behavior:'instant'}));toolbar.append(cameraStatus,sceneStatus,portraitHint,boardJump,rejiJump,fullscreen,exit);
 const phoneMedia=doc.defaultView?.matchMedia?.('(pointer: coarse) and (max-width: 650px), (pointer: coarse) and (max-height: 650px) and (max-width: 1000px)');
 const landscapeMedia=doc.defaultView?.matchMedia?.('(orientation: landscape)');
 const screenOrientation=doc.defaultView?.screen?.orientation;
 let layout={phone:false,landscape:false,full:false,rotated:false},orientationRequest=0,ownsLock=false;
 function releaseOrientation(){++orientationRequest;if(ownsLock){ownsLock=false;try{screenOrientation?.unlock?.()}catch{}}}
 async function requestLandscape(){if(!layout.phone||!screenOrientation?.lock)return;const token=++orientationRequest;try{await screenOrientation.lock('landscape');if(token!==orientationRequest||!active||!layout.full){try{screenOrientation.unlock?.()}catch{}return}ownsLock=true}catch{/* iPhone Safari/PWA: dedicated CSS landscape fallback */}}
 function applyLayout(action){
  if(!active)return;
  const wasFull=layout.full;layout=studioLayout(layout,action);
  root.classList.toggle('broadcast-fullscreen',layout.full);
  root.classList.toggle('broadcast-virtual-landscape',layout.rotated);
  doc.body.classList.toggle('broadcast-fullscreen-active',layout.full&&root.isConnected);
  fullscreen.textContent=layout.full?'Dikey görünüm':'⛶ Yatay yayın';
  fullscreen.setAttribute('aria-pressed',String(layout.full));
  if(layout.full&&!wasFull)void requestLandscape();else if(!layout.full&&wasFull)releaseOrientation();
 }
 function orient(){applyLayout({type:'orientation',landscape:!!landscapeMedia?.matches})}
 const orientationListener=()=>orient();
 landscapeMedia?.addEventListener?.('change',orientationListener);
 if(!landscapeMedia?.addEventListener)landscapeMedia?.addListener?.(orientationListener);
 function key(e){if(e.key==='Escape'&&layout.full)applyLayout({type:'toggle'})}
 doc.addEventListener('keydown',key);
 const msg=node(doc,'p','broadcast-status','PROVA • YouTube’a görüntü gönderilmez.');msg.setAttribute('role','status');
 const start=button(doc,'Kamera ve mikrofonu aç',async()=>{if(!media?.getUserMedia){msg.textContent='Kamera erişimi bu tarayıcıda kullanılamıyor.';return}const token=++request;start.disabled=true;try{const incoming=await media.getUserMedia(localCameraConstraints(quality.value));if(!active||token!==request){stopMedia(incoming);return}stream=incoming;canvas.width=quality.value==='1080'?1920:1280;canvas.height=quality.value==='1080'?1080:720;for(const track of stream.getAudioTracks())track.enabled=!muted;video.srcObject=stream;await video.play();if(!active||token!==request)return;const v=stream.getVideoTracks()[0]?.getSettings?.()||{};msg.textContent='Kamera açık · '+(v.width||'')+'×'+(v.height||'')+' · mikrofon '+(stream.getAudioTracks().length?'bağlı':'yok')+' · yalnızca bu cihazda.';stop.disabled=false;quality.disabled=true;cameraStatus.textContent='KAMERA · '+(v.width||'?')+'×'+(v.height||'?');cameraStatus.classList.add('active');void keepAwake()}catch(e){stopMedia(stream);stream=null;video.srcObject=null;msg.textContent='Kamera / mikrofon açılamadı. Telefon izinlerini ve tarayıcıyı kontrol edin.';start.disabled=false;stop.disabled=true}});
 const stop=button(doc,'Kamerayı kapat',()=>closeCamera());stop.disabled=true;
 function closeCamera(){++request;if(clip){clip.stop();clip=null;clipBtn.textContent='● 30 sn klip kaydet'}releaseAwake();cameraStatus.textContent='KAMERA KAPALI';cameraStatus.classList.remove('active');stopMedia(stream);stream=null;video.srcObject=null;quality.disabled=false;start.disabled=false;stop.disabled=true;msg.textContent='Deneme modu · kamera ve mikrofon kapalı.'}
 function cleanup(){if(!active)return;active=false;releaseOrientation();closeCamera();clearTimeout(readTimer);clearTimeout(publishTimer);++remoteOperation;if(clipURL)URL.revokeObjectURL(clipURL);cancelAnimationFrame(animation);observer.disconnect();doc.body.classList.remove('broadcast-fullscreen-active');landscapeMedia?.removeEventListener?.('change',orientationListener);if(!landscapeMedia?.removeEventListener)landscapeMedia?.removeListener?.(orientationListener);doc.removeEventListener('keydown',key);doc.removeEventListener('visibilitychange',visibility);globalThis.removeEventListener?.('pagehide',cleanup)}
 function visibility(){if(doc.hidden){closeCamera();clearTimeout(readTimer);readTimer=null}else if(role==='camera'&&!readTimer)void pollCamera()}
 const observer=new MutationObserver(()=>{if(loaded&&!root.isConnected)cleanup()});observer.observe(doc.body,{childList:true,subtree:true});doc.addEventListener('visibilitychange',visibility);globalThis.addEventListener?.('pagehide',cleanup);
 async function setSponsor(){const s=sponsors.find(v=>v.id===sponsorSelect.value);sponsorName=s?.name||'';sponsor=null;if(s?.image){const id=s.id,im=await naturalImage(s.image,ImageClass,origin);if(id===sponsorSelect.value)sponsor=im}schedulePublish()}
 sponsorSelect.addEventListener('change',setSponsor);naturalImage('/media/ks-tv-broadcast-logo.png',ImageClass,origin).then(i=>{logo=i});
 const board=node(doc,'section','broadcast-operator'),mode=node(doc,'select','');mode.append(option(doc,'manual','Yayın kontrolü (resmî skordan ayrı)'),option(doc,'sync','Kulüpten otomatik skor'));mode.value='manual';
 const scoreLine=node(doc,'div','broadcast-operator-score'),clockLine=node(doc,'div','broadcast-operator-clock'),log=node(doc,'ol','broadcast-event-log');
 const left=node(doc,'strong',''),right=node(doc,'strong',''),numbers=node(doc,'strong',''),timer=node(doc,'strong','');scoreLine.append(left,numbers,right);clockLine.append(timer);
 const clockBtn=button(doc,'▶ Kronometre',()=>{if(manual){control.toggle();updateBoard()}});
 const minute=node(doc,'input','');minute.type='number';minute.min='0';minute.max='180';minute.step='1';minute.placeholder='Dakika';minute.inputMode='numeric';
 const adjustMinute=button(doc,'Dakikayı ayarla',()=>{if(manual&&minute.value!==''&&control.setMinute(+minute.value)){minute.value='';updateBoard()}});
 const actions=node(doc,'div','broadcast-control-actions');
 const rosters={home:{field:[],bench:[],pool:[]},away:{field:[],bench:[],pool:[]}},teamUI={};
 const sideActions=['home','away'].map((side,index)=>{
  const group=node(doc,'div','broadcast-team-actions'),player=node(doc,'select','cast-player'),out=node(doc,'select','cast-out'),incoming=node(doc,'select','cast-in'),manualName=node(doc,'input','cast-player-name'),rosterEdit=node(doc,'details','cast-roster-editor'),first=node(doc,'textarea',''),subs=node(doc,'textarea','');
  manualName.placeholder='Listede yoksa isim';manualName.maxLength=80;first.placeholder='Her satıra forma no ve oyuncu';subs.placeholder='Her satıra yedek oyuncu';first.rows=4;subs.rows=4;
  rosterEdit.append(node(doc,'summary','','Kadroyu düzenle / rakip esamesi'),label(doc,'Sahadaki oyuncular',first),label(doc,'Yedekler',subs),button(doc,'Kadroyu uygula',()=>{if(!manual)return;const field=parseRoster(first.value),bench=parseRoster(subs.value).filter(p=>!field.includes(p));rosters[side]={field,bench,pool:[...new Set([...field,...bench,...rosters[side].pool])]};populateRoster(side);updateBoard()}));
  const selection=node(doc,'div','cast-player-selection');selection.append(label(doc,'Olayın oyuncusu',player),manualName);
  const subRow=node(doc,'div','cast-sub-row');subRow.append(label(doc,'Çıkan',out),label(doc,'Giren',incoming),button(doc,'⇄ Değişikliği uygula',()=>{if(!manual)return;const r=substituteRoster(rosters[side],out.value,incoming.value);if(!r){msg.textContent='Giren ve çıkan oyuncuyu doğrulanmış kadrodan seçin.';return}const caption='⇄ '+playerName(out.value)+' ÇIKTI · '+playerName(incoming.value)+' GİRDİ';rosters[side]=r;first.value=r.field.join('\n');subs.value=r.bench.join('\n');control.event(caption,side);flashEvent(side,caption);populateRoster(side);updateBoard()}));
  const eventButtons=node(doc,'div','cast-event-buttons');for(const [id,caption,graphicTitle] of CAST_EVENTS){eventButtons.append(button(doc,caption,()=>{if(!manual||role==='camera')return;const name=playerName(manualName.value||player.value);const eventTitle=graphicTitle+(name?' · '+name:'');if(id==='goal'||id==='penaltyGoal'||id==='ownGoal'){const awarded=id==='ownGoal'?(side==='home'?'away':'home'):side;if(control.adjust(awarded,1,name,graphicTitle)){if(control.phase==='ready')control.phase='first';goalText=name?eventTitle:graphicTitle+' · Golcü henüz belli değil';goalDeadline=Date.now()+7000;eventBanner='';eventUntil=0}}else if(id==='disallowed'){if(control.adjust(side,-1)){goalText='';goalDeadline=0;flashEvent(side,eventTitle)}else{control.event(graphicTitle,side);flashEvent(side,eventTitle)}}else{control.event(eventTitle,side);flashEvent(side,eventTitle)}manualName.value='';updateBoard()},['goal','penaltyGoal','ownGoal'].includes(id)?'broadcast-goal':'outline'))}
  const scorerCorrection=button(doc,'Golcüyü düzelt',()=>{if(!manual||role==='camera')return;const name=playerName(manualName.value||player.value);if(!name||!control.goal||control.goal.side!==side){msg.textContent='Son golün oyuncusunu ve doğru takımı seçin.';return}const label=control.goal.label||'GOL';control.goal={...control.goal,player:name,until:control.now()+7000};goalText=label+' · '+name;goalDeadline=Date.now()+7000;eventBanner='';eventUntil=0;control.event('Golcü düzeltildi • '+name,side);updateBoard()});eventButtons.append(scorerCorrection);
 const correction=button(doc,'− Skor düzelt',()=>{if(manual&&role!=='camera'&&control.adjust(side,-1)){flashEvent(side,'SKOR DÜZELTİLDİ');updateBoard()}});eventButtons.append(correction);group.append(node(doc,'b','',index?'Deplasman':'Ev sahibi'),selection,eventButtons,subRow,rosterEdit);teamUI[side]={player,out,incoming,first,subs};return group;
 });
 function fillSelect(sel,rows,title){const old=sel.value;sel.replaceChildren(option(doc,'',title),...rows.map(p=>option(doc,p,p)));if(rows.includes(old))sel.value=old}
 function populateRoster(side){const ui=teamUI[side],r=rosters[side];fillSelect(ui.player,r.field.length?r.field:r.pool,'Oyuncu seç (isteğe bağlı)');fillSelect(ui.out,r.field,'Çıkan oyuncu');fillSelect(ui.incoming,r.bench,'Giren oyuncu')}
 function resetRosters(){const m=currentMatch();for(const side of ['home','away']){rosters[side]=rosterForMatch(m,side,players);teamUI[side].first.value=rosters[side].field.join('\n');teamUI[side].subs.value=rosters[side].bench.join('\n');populateRoster(side)}homeColor.value=clubSide(m?.home)?'#ad142e':'#24252b';awayColor.value=clubSide(m?.away)?'#ad142e':'#f5f5f5';goalText='';goalDeadline=0}

 for(const [phase,caption] of [['first','İlk yarı'],['half','Devre arası'],['second','2. yarı'],['end','Maç sonu']])actions.append(button(doc,caption,()=>{if(manual&&role!=='camera'&&control.phase!==phase){control.setPhase(phase);scene.value=phase==='half'?'half':phase==='end'?'end':'camera';updateBoard()}}));
 const added=node(doc,'input','');added.type='number';added.min='0';added.max='30';added.placeholder='+ dk';added.inputMode='numeric';const addedBtn=button(doc,'Uzatma dakikası',()=>{if(!manual||role==='camera'||added.value===''||+added.value<0||+added.value>30)return;control.event('İlave süre +'+Math.floor(+added.value)+' dk');eventBanner='İLAVE SÜRE +'+Math.floor(+added.value)+' DK';goalText='';goalDeadline=0;eventUntil=Date.now()+6500;updateBoard()});actions.append(added,addedBtn);
 const mute=button(doc,'🎙 Mikrofonu kapat',()=>{muted=!muted;for(const track of stream?.getAudioTracks()||[])track.enabled=!muted;mute.textContent=muted?'🎙 Mikrofonu aç':'🎙 Mikrofonu kapat';mute.setAttribute('aria-pressed',String(muted))});
 const sceneBar=node(doc,'div','broadcast-scene-bar');for(const [v,t] of [['camera','Kamera'],['ready','Birazdan'],['lineup','İlk 11'],['half','Devre arası'],['sponsor','Sponsor'],['end','Maç sonu']])sceneBar.append(button(doc,t,()=>{scene.value=v;updateBoard()}));
 const localControls=node(doc,'div','broadcast-manual-controls'),teamsGrid=node(doc,'div','cast-two-teams');teamsGrid.append(...sideActions);localControls.append(clockLine,actions,node(doc,'div','broadcast-minute-row'),teamsGrid,log);localControls.querySelector('.broadcast-minute-row').append(clockBtn,minute,adjustMinute);localControls.hidden=false;
 const sourceNote=node(doc,'p','meta','Otomatik mod kulüp verisini okur. Yayın grafikleri ayrı tutulur; resmî skor veya bildirimleri değiştirmez.');
 board.append(node(doc,'h3','','MAÇ YAYIN KONTROLÜ'),scoreLine,label(doc,'Skor kaynağı',mode),localControls,sourceNote);
 function currentMatch(){return getMatches().find(x=>x.id===select.value)||matches.find(x=>x.id===select.value)}
 function flashEvent(side,title){const m=currentMatch();goalText='';goalDeadline=0;control.goal=null;eventBanner=(title+' • '+(side==='home'?m?.home||'Ev sahibi':m?.away||'Deplasman')).slice(0,200);eventUntil=Date.now()+6500}
 function currentOverlay(){if(role==='camera')return remoteMatch(remoteState,remoteSeen&&Date.now()-remoteSeen>6000?remoteSeen+6000:Date.now());const m=currentMatch();return manual?control.overlay(m):m}
 function updateBoard(){const m=currentOverlay(),v=broadcastScore(m);overlayURL.value=room?origin+'/cast-overlay.html#room='+room:castOverlayURL(origin,currentMatch());left.textContent=v.home;right.textContent=v.away;sideActions[0].querySelector('b').textContent=v.home;sideActions[1].querySelector('b').textContent=v.away;numbers.textContent=v.score;timer.textContent=manual&&role!=='camera'?control.clock:v.time;for(const b of localControls.querySelectorAll('button,input,select,textarea'))b.disabled=!manual||role==='camera';clockBtn.textContent=control.running?'⏸ Duraklat':'▶ Kronometre';clockBtn.disabled=!manual||role==='camera'||control.phase==='half'||control.phase==='end';log.replaceChildren(...control.events.slice(0,10).map(event=>node(doc,'li','',event.minute+' • '+event.label+(event.side?' • '+(event.side==='home'?m?.home:m?.away):''))));schedulePublish();}
 async function loadCrests(){const id=select.value,m=currentMatch();homeCrest=awayCrest=null;if(!m)return;const [home,away]=await Promise.all([naturalImage(crestFor(m.home),ImageClass,origin),naturalImage(crestFor(m.away),ImageClass,origin)]);if(select.value===id){homeCrest=home;awayCrest=away}}
 select.addEventListener('change',()=>{control.reset(currentMatch());resetRosters();updateBoard();void loadCrests()});
 mode.addEventListener('change',()=>{manual=mode.value==='manual';if(manual){control.reset(currentMatch());resetRosters()}updateBoard()});
 function draw(now=0){if(root.isConnected&&!loaded){loaded=true;applyLayout({type:'enter',phone:!!phoneMedia?.matches,landscape:!!landscapeMedia?.matches&&!!phoneMedia?.matches})}if(!active)return;const m=currentOverlay();for(const b of sceneBar.querySelectorAll('button'))b.classList.toggle('cast-scene-active',b.textContent===scene.options[scene.selectedIndex]?.textContent);sceneStatus.textContent=(clip?'KAYIT · ':role==='director'?'REJİ · ':role==='camera'?'KAMERA/REJİ · ':'PROVA · ')+(role==='camera'?(remoteState?.scene||'BAĞLANTI'):scene.options[scene.selectedIndex]?.textContent||'');if(now-lastDraw>=33){const rs=role==='camera'?remoteState:null,remoteFresh=role!=='camera'||(rs&&Date.now()-remoteSeen<15000),remoteActive=rs&&remoteFresh&&Date.now()<(rs.eventUntil||0);drawBroadcastFrame(canvas,{video,match:m,logo,sponsor,scene:remoteFresh?(rs?.scene||scene.value):'camera',score:remoteFresh&&(rs?.score??score.e.checked),showLogo:remoteFresh&&(rs?.showLogo??logoToggle.e.checked),showSponsor:remoteFresh&&(rs?.showSponsor??sponsorToggle.e.checked),sponsorName:remoteFresh?(rs?.sponsorName??sponsorName):'',goal:rs?(remoteActive?rs.goalSide:''):(manual&&Date.now()<goalDeadline?control.activeGoal():''),goalText:rs?(remoteActive?rs.goalText:''):goalText,homeCrest,awayCrest,eventBanner:rs?(remoteActive?rs.eventText:''):(Date.now()<eventUntil?eventBanner:''),lowerThird:remoteFresh?(rs?.lowerThird??lowerThird):'',graphic:rs?.graphic??graphic.value,homeColor:rs?.homeColor??homeColor.value,awayColor:rs?.awayColor??awayColor.value});lastDraw=now}const display=broadcastScore(m);const clock=(manual&&role!=='camera'?control.clock:display.time)+'|'+display.score;if(clock!==lastClock){lastClock=clock;updateBoard()}animation=requestAnimationFrame(draw)}
 // Rejisör room: only the authenticated creator writes; cameras and OBS read a
 // time-limited capability URL. Nothing touches the official match or starts YouTube.
 const roomPanel=node(doc,'section','cast-section cast-room-panel'),roomStatus=node(doc,'p','meta','Oda kapalı. Her iki cihazda da uygulamayı açın.'),roomInput=node(doc,'input',''),roomCodeBox=node(doc,'input','');
 roomInput.placeholder='Rejisörün oda kodu / bağlantısı';roomInput.autocomplete='off';roomInput.spellcheck=false;roomCodeBox.readOnly=true;roomCodeBox.placeholder='Oda oluşturulunca kod burada';
 function snapshot(){
  const m=currentOverlay(),goal=manual&&Date.now()<goalDeadline?control.activeGoal():'';
  const cleanMatch=m?{id:String(m.id||''),home:String(m.home||''),away:String(m.away||''),homeScore:m.homeScore??null,awayScore:m.awayScore??null,minute:String(m.minute||''),status:m.status||'scheduled',lineup:String(m.lineup||''),substitutes:String(m.substitutes||'')}:null;
  if(cleanMatch&&manual){const own=clubSide(cleanMatch.home)?'home':clubSide(cleanMatch.away)?'away':null;if(own&&rosters[own].field.length){cleanMatch.lineup=rosters[own].field.join('\n');cleanMatch.substitutes=rosters[own].bench.join('\n')}}
  return {match:cleanMatch,homeColor:homeColor.value,awayColor:awayColor.value,running:manual&&control.running,seconds:manual?control.time:0,phase:manual?control.phase:(m?.status==='finished'?'end':m?.status==='live'?'first':'ready'),scene:scene.value,score:score.e.checked,showLogo:logoToggle.e.checked,showSponsor:sponsorToggle.e.checked,sponsorName:sponsorName.slice(0,120),sponsorImage:String(sponsors.find(s=>s.id===sponsorSelect.value)?.image||''),goalSide:goal||'',goalText:goal?goalText:'',eventText:Date.now()<eventUntil?eventBanner:'',eventUntil:Math.max(goalDeadline,eventUntil),lowerThird,graphic:graphic.value,updatedAt:Date.now()};
 }
 function signature(state){return JSON.stringify({...state,seconds:manual?control.base:state.seconds,updatedAt:0,match:state.match?{...state.match,minute:manual?'':state.match.minute}:null,started:manual?control.startedAt:null})}
 async function roomApi(action,body){const url='/api/club?action='+encodeURIComponent(action);const r=await globalThis.fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:body?'same-origin':'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});const j=await r.json();if(!r.ok){const err=Error(j.error||'Reji işlemi başarısız');err.status=r.status;throw err}return j}
 function updateRole(){const receiving=role==='camera';roomCodeBox.value=room;mode.disabled=receiving||role==='director';select.disabled=receiving;for(const c of [scene,graphic,homeColor,awayColor,score.e,logoToggle.e,sponsorToggle.e,lower,bannerBtn,sponsorSelect,...sceneBar.querySelectorAll('button')])c.disabled=receiving;startRoom.disabled=role!=='local';joinRoom.disabled=role!=='local';leaveRoom.disabled=role==='local';copyRoom.disabled=!room;copy.disabled=!room&&!currentMatch();updateBoard()}
 function schedulePublish(){if(role!=='director'||!room||!active||publishPaused||Date.now()<retryAfter)return;const state=snapshot(),sig=signature(state);if(sig===lastSignature)return;clearTimeout(publishTimer);publishTimer=setTimeout(()=>{publishTimer=null;void publish()},160)}
 async function publish(){if(writeBusy||role!=='director'||!room||!active||publishPaused)return;const state=snapshot(),sig=signature(state),id=room;if(sig===lastSignature)return;writeBusy=true;try{const j=await roomApi('castUpdate',{room:id,revision,state});if(room!==id||role!=='director')return;revision=j.revision;lastSignature=sig;retryAfter=0;roomStatus.textContent='REJİSÖR BAĞLI · Grafik güncellendi';}catch(e){if(room===id){clearTimeout(publishTimer);publishTimer=null;if([401,403,404].includes(e.status)){detachRoom();roomStatus.textContent=e.message}else if(e.status===409){publishPaused=true;resyncRoom.hidden=false;roomStatus.textContent='Oda sürümü uyuşmadı. Son grafiği yeniden göndermek için onaylayın.'}else{roomStatus.textContent='REJİ BAĞLANTISI · '+e.message+' · Yeniden deneniyor';retryAfter=Date.now()+3500;publishTimer=setTimeout(()=>{publishTimer=null;void publish()},3500)}}}finally{writeBusy=false;if(room===id&&role==='director'&&signature(snapshot())!==lastSignature&&!publishTimer) schedulePublish()}}
 async function pollCamera(){if(!active||role!=='camera'||!room||doc.hidden)return;const code=room,token=remoteOperation;try{const r=await globalThis.fetch('/api/club?action=castRead&room='+encodeURIComponent(code),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});if(r.status===404){if(token===remoteOperation){roomStatus.textContent='Reji odası kapatıldı veya süresi doldu.';detachRoom();}return}if(!r.ok)throw Error('Bağlantı yok');const j=await r.json();if(!active||token!==remoteOperation||role!=='camera'||code!==room)return;if(!j.state||j.room!==code||!Number.isInteger(j.revision))throw Error('Geçersiz oda');if(!remoteState||j.revision>=revision){revision=j.revision;remoteState=j.state;remoteSeen=Date.now();roomStatus.textContent='KAMERA BAĞLI · Rejisör grafikleri alınıyor';const im=remoteState.sponsorImage;if(im!==remoteSponsorURL){remoteSponsorURL=im;sponsor=null;if(im){const loaded=await naturalImage(im,ImageClass,origin);if(remoteSponsorURL===im&&role==='camera')sponsor=loaded}}updateBoard()}}catch(e){if(token===remoteOperation&&role==='camera')roomStatus.textContent='REJİ BAĞLANTISI KESİLDİ · Son grafik korunuyor';}finally{if(active&&role==='camera'&&token===remoteOperation&&!doc.hidden)readTimer=setTimeout(()=>{readTimer=null;void pollCamera()},3000)}}
 let remoteSponsorURL='';
 function detachRoom(){++remoteOperation;clearTimeout(readTimer);clearTimeout(publishTimer);readTimer=publishTimer=null;room='';revision=0;role='local';remoteState=null;remoteSeen=0;lastSignature='';remoteSponsorURL='';retryAfter=0;publishPaused=false;resyncRoom.hidden=true;updateRole();void setSponsor()}
 const startRoom=button(doc,'Rejisör odası oluştur',async()=>{if(role!=='local')return;startRoom.disabled=true;try{if(!manual){mode.value='manual';manual=true;control.reset(currentMatch());resetRosters()}const state=snapshot(),j=await roomApi('castCreate',{state});if(!active)return;if(!roomCode(j.room)||!Number.isInteger(j.revision))throw Error('Oda açılamadı');room=j.room;revision=j.revision;role='director';lastSignature=signature(state);roomStatus.textContent='REJİSÖR BAĞLI · Oda kodunu kamera telefonunda aç.';updateRole()}catch(e){roomStatus.textContent=e.message;startRoom.disabled=false}});
 const joinRoom=button(doc,'Kamera olarak bağlan',async()=>{const code=roomCode(roomInput.value);if(!code){roomStatus.textContent='Geçerli oda kodunu yapıştırın.';return}if(role!=='local')return;role='camera';room=code;revision=0;remoteState=null;remoteSeen=0;++remoteOperation;roomStatus.textContent='Reji odasına bağlanılıyor…';updateRole();void pollCamera()});
 const leaveRoom=button(doc,'Odayı kapat / ayrıl',async()=>{const id=room,wasDirector=role==='director';if(wasDirector){try{await roomApi('castClose',{room:id})}catch(e){roomStatus.textContent='Oda kapatılamadı: '+e.message;return}}detachRoom();roomStatus.textContent=wasDirector?'Reji odası kapatıldı.':'Kamera rejiden ayrıldı.'});
 const resyncRoom=button(doc,'Son grafiği yeniden gönder',async()=>{if(role!=='director'||!room||!publishPaused)return;try{const r=await globalThis.fetch('/api/club?action=castRead&room='+encodeURIComponent(room),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Oda artık açık değil.');const j=await r.json();if(j.room!==room||!Number.isInteger(j.revision))throw Error('Oda doğrulanamadı.');revision=j.revision;publishPaused=false;lastSignature='';resyncRoom.hidden=true;schedulePublish()}catch(e){roomStatus.textContent=e.message}});resyncRoom.hidden=true;
 const copyRoom=button(doc,'Oda kodunu kopyala',async()=>{if(!room)return;try{await navigator.clipboard.writeText(room);roomStatus.textContent='Oda kodu kopyalandı.'}catch{roomCodeBox.select();roomStatus.textContent='Kodu seçip kopyalayın.'}});
 roomPanel.append(node(doc,'h3','','UZAKTAN REJİ'),node(doc,'p','broadcast-note','Rejisör: ikinci telefon/bilgisayarda oda oluştur. Kamera telefonu: kodu girip bağlan. OBS bağlantısını gerçek yayına ekleyebilirsin; bu PWA kamera görüntüsünü YouTube’a doğrudan göndermez.'),startRoom,label(doc,'Oda kodu',roomCodeBox),copyRoom,label(doc,'Kamera bağlantısı',roomInput),joinRoom,leaveRoom,resyncRoom,roomStatus);leaveRoom.disabled=true;copyRoom.disabled=true;
 for(const input of [graphic,homeColor,awayColor,scene,score.e,logoToggle.e,sponsorToggle.e])input.addEventListener('change',schedulePublish);
 control.reset(currentMatch());resetRosters();updateBoard();void loadCrests();

 const monitor=node(doc,'div','broadcast-monitor');
 const cameraActions=node(doc,'div','broadcast-actions cast-camera-actions');cameraActions.append(start,stop,mute);
 monitor.append(canvas,cameraActions,sceneBar);
 const grid=node(doc,'div','broadcast-grid');grid.append(label(doc,'Karşılaşma',select),label(doc,'Kamera kalitesi',quality),label(doc,'Yayın sahnesi',scene),label(doc,'Sponsor',sponsorSelect),score.l,logoToggle.l,sponsorToggle.l);
 const panel=node(doc,'div','broadcast-settings-panel');panel.setAttribute('aria-label','Tüm yayın kontrolleri');
 panel.append(board,roomPanel,msg,grid,settings,clips,destination,node(doc,'p','meta','Yerel prova skorları kulüp maç kaydını ve bildirimleri değiştirmez.'));
 root.append(node(doc,'h2','','KayalıCast Pro • Yayın Masası'),node(doc,'p','broadcast-note','Kamera, maç grafikleri, klipler ve OBS yayın grafiği. iPhone’dan doğrudan YouTube gönderimi için imzalı yayın motoru gerekir; bu ekran prova yapar.'),toolbar,video,monitor,panel);
 requestAnimationFrame(draw);return root;
}
