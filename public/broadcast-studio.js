import {castOverlayURL,makeLocalClip,youtubeVideoID} from './cast-tools.js?v=147';
import {FootballBroadcastControl} from './broadcast-control.js?v=147';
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
export function drawBroadcastFrame(canvas,{video,match,logo,sponsor,scene='camera',score=true,showSponsor=true,showLogo=true,sponsorName='',test=true,goal='',homeCrest=null,awayCrest=null,eventBanner='',lowerThird='',graphic='classic'}={}){
 const ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height,s=w/1280;ctx.save();ctx.scale(s,s);ctx.fillStyle='#15171a';ctx.fillRect(0,0,1280,720);
 if(scene==='camera'&&video?.readyState>=2&&video.videoWidth&&video.videoHeight){const f=Math.min(1280/video.videoWidth,720/video.videoHeight),vw=video.videoWidth*f,vh=video.videoHeight*f;ctx.drawImage(video,(1280-vw)/2,(720-vh)/2,vw,vh)}
 else{ctx.fillStyle='#631023';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#eec527';ctx.fillRect(0,0,1280,9);ctx.fillRect(0,711,1280,9);contain(ctx,logo,530,104,220,150);text(ctx,scene==='half'?'DEVRE ARASI':scene==='lineup'?'İLK 11':scene==='end'?'MAÇ SONU':scene==='ready'?'BİRAZDAN':scene==='sponsor'?'DESTEKÇİLERİMİZ':'KAMERA ÖNİZLEMESİ',640,310,54,'#ffcd27','center',1100);
  if(scene==='lineup'){const players=String(match?.lineup||'').split('\n').map(v=>v.trim()).filter(Boolean).slice(0,11);if(!players.length)text(ctx,'Onaylı ilk 11 henüz girilmedi',640,385,29,'#fff','center');else players.forEach((v,i)=>text(ctx,v,80+Math.floor(i/6)*630,355+i%6*49,25,'#fff','left',555))}
  else if(scene==='sponsor'){contain(ctx,sponsor,340,360,600,220);if(sponsorName)text(ctx,sponsorName,640,610,32,'#fff','center',1140);else text(ctx,'Sponsor seçin',640,395,34,'#fff','center')}
  else text(ctx,match?match.home+'  –  '+match.away:'Maç seçin',640,385,34,'#fff','center',1120);
 }
 if(score){const v=broadcastScore(match);ctx.fillStyle='#141416';ctx.fillRect(32,28,638,105);ctx.fillStyle='#ad142e';ctx.fillRect(32,28,638,6);ctx.fillStyle=graphic==='classic'?'#ffcc26':'#f5f5f5';ctx.fillRect(286,34,180,64);contain(ctx,homeCrest,42,42,42,48);text(ctx,v.home,homeCrest?90:46,65,23,'#fff','left',homeCrest?188:230);text(ctx,v.score,376,65,29,'#181818','center',166);contain(ctx,awayCrest,606,42,47,48);text(ctx,v.away,awayCrest?601:655,65,23,'#fff','right',awayCrest?132:180);text(ctx,v.time,351,114,21,'#fff','center',600)}
 if(showLogo){ctx.fillStyle='#171717';ctx.fillRect(1030,28,218,76);contain(ctx,logo,1040,36,58,58);text(ctx,'KAYALIOĞLU',1106,54,17,'#ffcd27','left',135);text(ctx,'SPOR TV',1106,80,19,'#fff','left',132)}
 if(showSponsor&&sponsorName){ctx.fillStyle='#fff';ctx.fillRect(926,592,322,90);contain(ctx,sponsor,936,602,156,68);text(ctx,sponsorName,sponsor?1100:1087,638,19,'#83132a',sponsor?'left':'center',sponsor?140:304)}
 if(goal&&scene==='camera'){ctx.fillStyle='#ad142e';ctx.fillRect(32,148,638,78);ctx.fillStyle='#ffcd27';ctx.fillRect(32,148,10,78);text(ctx,'GOL!  '+(goal==='home'?match?.home:match?.away),58,184,36,'#fff','left',600)}
 if(eventBanner&&scene==='camera'&&!goal){ctx.fillStyle='#18191e';ctx.fillRect(32,148,638,63);ctx.fillStyle='#ffcd27';ctx.fillRect(32,148,9,63);text(ctx,eventBanner,55,179,26,'#fff','left',605)}
 if(lowerThird&&scene==='camera'){ctx.fillStyle='#18191e';ctx.fillRect(32,555,766,78);ctx.fillStyle='#b3102a';ctx.fillRect(32,555,12,78);text(ctx,lowerThird,62,594,29,'#fff','left',718)}
 if(test){ctx.fillStyle='#611022';ctx.fillRect(32,656,265,30);text(ctx,'DENEME • YAYIN YOK',45,671,19,'#fff')}
 ctx.restore();
}
export function broadcastStudioView({document:doc=globalThis.document,matches=[],getMatches=()=>matches,sponsors=[],crestFor=()=>null,videoID='',openTVSettings=()=>{},onExit=()=>{},media=navigator.mediaDevices,ImageClass=globalThis.Image,origin=location.origin}={}){
 const root=node(doc,'section','card broadcast-studio'),select=node(doc,'select',''),quality=node(doc,'select',''),sponsorSelect=node(doc,'select',''),scene=node(doc,'select','');
 const ordered=[...matches].sort((a,b)=>(a.status==='live'?-1:b.status==='live'?1:a.status==='scheduled'&&b.status!=='scheduled'?-1:b.status==='scheduled'&&a.status!=='scheduled'?1:String(a.date).localeCompare(String(b.date))));
 select.append(option(doc,'','Maç seç'));for(const m of ordered)select.append(option(doc,m.id,m.home+' – '+m.away+' · '+String(m.date||'').slice(0,10)));if(ordered.length)select.value=ordered[0].id;
 for(const [v,t] of [['720','720p / 30 FPS (önerilen)'],['1080','1080p / 30 FPS']])quality.append(option(doc,v,t));
 sponsorSelect.append(option(doc,'','Sponsor yok'));for(const s of sponsors)sponsorSelect.append(option(doc,s.id,s.name));
 for(const [v,t] of [['camera','Kamera'],['ready','Birazdan'],['lineup','İlk 11'],['half','Devre arası'],['sponsor','Sponsor'],['end','Maç sonu']])scene.append(option(doc,v,t));
 const checkbox=(title,on=true)=>{const e=node(doc,'input');e.type='checkbox';e.checked=on;return {e,l:label(doc,title,e)}};
 const score=checkbox('Skor tabelası'),logoToggle=checkbox('TV logosu'),sponsorToggle=checkbox('Sponsor logosu');const video=node(doc,'video','broadcast-source');video.muted=true;video.playsInline=true;video.setAttribute('playsinline','');video.setAttribute('aria-hidden','true');
 const canvas=node(doc,'canvas','broadcast-canvas');canvas.width=1280;canvas.height=720;canvas.setAttribute('aria-label','Canlı yayın prova görüntüsü');let stream=null,active=true,request=0,logo=null,sponsor=null,sponsorName='',animation=0,loaded=false,homeCrest=null,awayCrest=null,manual=false,muted=false,lastDraw=0,lastClock='',eventBanner='',eventUntil=0,lowerThird='',clip=null,clipURL='',wakeLock=null;const control=new FootballBroadcastControl();
 const toolbar=node(doc,'div','broadcast-fullscreen-toolbar');
 const cameraStatus=node(doc,'span','cast-camera-chip','KAMERA KAPALI');
 const sceneStatus=node(doc,'span','cast-camera-chip','PROVA');
 const graphic=node(doc,'select','');graphic.append(option(doc,'classic','Sarı-kırmızı'),option(doc,'light','Beyaz skor'));
 const lower=node(doc,'input','');lower.maxLength=80;lower.placeholder='Örn. Deniz Kerem Kaçar';
 const bannerBtn=button(doc,'Alt yazıyı göster',()=>{lowerThird=lowerThird?'':lower.value.trim();bannerBtn.textContent=lowerThird?'Alt yazıyı gizle':'Alt yazıyı göster'},'outline');
 const settings=node(doc,'section','cast-section');settings.append(node(doc,'h3','','GRAFİK MASASI'),label(doc,'Skor grafik stili',graphic),label(doc,'Alt yazı (isim veya duyuru)',lower),bannerBtn);
 const destination=node(doc,'section','cast-section');
 const overlayURL=node(doc,'input','');overlayURL.readOnly=true;overlayURL.setAttribute('aria-label','OBS tarayıcı kaynağı');
 const links=node(doc,'div','cast-link-row');
 function safeLink(title,url){const a=node(doc,'a','outline',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
 const destStatus=node(doc,'p','meta','');
 const monitorID=youtubeVideoID(videoID);
 links.append(safeLink('YouTube Studio','https://studio.youtube.com/'),button(doc,'TV yayın bağlantısını ayarla',openTVSettings));
 if(monitorID)links.append(safeLink('Yayın bağlantısını izle','https://www.youtube.com/watch?v='+monitorID));
 const copy=button(doc,'OBS grafiğini kopyala',async()=>{if(!overlayURL.value)return;try{await navigator.clipboard.writeText(overlayURL.value);destStatus.textContent='Bağlantı kopyalandı.'}catch{overlayURL.select();destStatus.textContent='Bağlantıyı seçip kopyala.'}});
 destination.append(node(doc,'h3','','YAYIN ÇIKIŞI'),node(doc,'p','broadcast-note','OBS için şeffaf skor grafiği: Tarayıcı Kaynağı, 1920 × 1080. Gerçek yayın OBS veya ScoreCast Pro üzerinden gönderilir; bu ekran yayın anahtarı saklamaz.'),label(doc,'Tarayıcı kaynağı adresi',overlayURL),copy,destStatus,links);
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
 toolbar.append(cameraStatus,sceneStatus,portraitHint,fullscreen,exit);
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
 function cleanup(){if(!active)return;active=false;releaseOrientation();closeCamera();if(clipURL)URL.revokeObjectURL(clipURL);cancelAnimationFrame(animation);observer.disconnect();doc.body.classList.remove('broadcast-fullscreen-active');landscapeMedia?.removeEventListener?.('change',orientationListener);if(!landscapeMedia?.removeEventListener)landscapeMedia?.removeListener?.(orientationListener);doc.removeEventListener('keydown',key);doc.removeEventListener('visibilitychange',visibility);globalThis.removeEventListener?.('pagehide',cleanup)}
 function visibility(){if(doc.hidden)closeCamera()}
 const observer=new MutationObserver(()=>{if(loaded&&!root.isConnected)cleanup()});observer.observe(doc.body,{childList:true,subtree:true});doc.addEventListener('visibilitychange',visibility);globalThis.addEventListener?.('pagehide',cleanup);
 async function setSponsor(){const s=sponsors.find(v=>v.id===sponsorSelect.value);sponsorName=s?.name||'';sponsor=null;if(s?.image){const id=s.id,im=await naturalImage(s.image,ImageClass,origin);if(id===sponsorSelect.value)sponsor=im}}
 sponsorSelect.addEventListener('change',setSponsor);naturalImage('/media/ks-tv-nav-logo.webp',ImageClass,origin).then(i=>{logo=i});
 const board=node(doc,'section','broadcast-operator'),mode=node(doc,'select','');mode.append(option(doc,'sync','Kulüpten otomatik skor'),option(doc,'manual','Yerel yayın kontrolü (prova)'));
 const scoreLine=node(doc,'div','broadcast-operator-score'),clockLine=node(doc,'div','broadcast-operator-clock'),log=node(doc,'ol','broadcast-event-log');
 const left=node(doc,'strong',''),right=node(doc,'strong',''),numbers=node(doc,'strong',''),timer=node(doc,'strong','');scoreLine.append(left,numbers,right);clockLine.append(timer);
 const clockBtn=button(doc,'▶ Kronometre',()=>{if(manual){control.toggle();updateBoard()}});
 const minute=node(doc,'input','');minute.type='number';minute.min='0';minute.max='180';minute.step='1';minute.placeholder='Dakika';minute.inputMode='numeric';
 const adjustMinute=button(doc,'Dakikayı ayarla',()=>{if(manual&&minute.value!==''&&control.setMinute(+minute.value)){minute.value='';updateBoard()}});
 const actions=node(doc,'div','broadcast-control-actions');
 const sideActions=['home','away'].map((side,index)=>{const group=node(doc,'div','broadcast-team-actions');group.append(node(doc,'b','',index?'Deplasman':'Ev sahibi'),button(doc,'⚽ Gol +',()=>{if(manual){control.adjust(side,1);updateBoard()}},'broadcast-goal'),button(doc,'− Gol düzelt',()=>{if(manual){control.adjust(side,-1);updateBoard()}}),button(doc,'🟨 Sarı kart',()=>{if(manual){control.card(side,'Sarı kart');flashEvent(side,'SARI KART');updateBoard()}}),button(doc,'🟥 Kırmızı kart',()=>{if(manual){control.card(side,'Kırmızı kart');flashEvent(side,'KIRMIZI KART');updateBoard()}}),button(doc,'⇄ Değişiklik',()=>{if(manual){control.card(side,'Oyuncu değişikliği');flashEvent(side,'OYUNCU DEĞİŞİKLİĞİ');updateBoard()}}));return group});
 for(const [phase,caption] of [['first','İlk yarı'],['half','Devre arası'],['second','2. yarı'],['end','Maç sonu']])actions.append(button(doc,caption,()=>{if(manual){control.setPhase(phase);scene.value=phase==='half'?'half':phase==='end'?'end':'camera';updateBoard()}}));
 const mute=button(doc,'🎙 Mikrofonu kapat',()=>{muted=!muted;for(const track of stream?.getAudioTracks()||[])track.enabled=!muted;mute.textContent=muted?'🎙 Mikrofonu aç':'🎙 Mikrofonu kapat';mute.setAttribute('aria-pressed',String(muted))});
 const sceneBar=node(doc,'div','broadcast-scene-bar');for(const [v,t] of [['camera','Kamera'],['ready','Birazdan'],['lineup','İlk 11'],['half','Devre arası'],['sponsor','Sponsor'],['end','Maç sonu']])sceneBar.append(button(doc,t,()=>{scene.value=v;updateBoard()}));
 const localControls=node(doc,'div','broadcast-manual-controls');localControls.append(clockLine,...sideActions,actions,node(doc,'div','broadcast-minute-row'),log);localControls.querySelector('.broadcast-minute-row').append(clockBtn,minute,adjustMinute);localControls.hidden=false;
 const sourceNote=node(doc,'p','meta','Otomatik mod gerçek kulüp verisini okur. Yerel prova skorları hiçbir maç kaydını veya bildirimi DEĞİŞTİRMEZ.');
 board.append(node(doc,'h3','','MAÇ YAYIN KONTROLÜ'),scoreLine,label(doc,'Skor kaynağı',mode),localControls,sourceNote);
 function currentMatch(){return getMatches().find(x=>x.id===select.value)||matches.find(x=>x.id===select.value)}
 function flashEvent(side,title){const m=currentMatch();eventBanner=title+' • '+(side==='home'?m?.home||'Ev sahibi':m?.away||'Deplasman');eventUntil=performance.now()+4500}
 function currentOverlay(){const m=currentMatch();return manual?control.overlay(m):m}
 function updateBoard(){const m=currentOverlay(),v=broadcastScore(m);overlayURL.value=castOverlayURL(origin,currentMatch());left.textContent=v.home;right.textContent=v.away;sideActions[0].querySelector('b').textContent=v.home;sideActions[1].querySelector('b').textContent=v.away;numbers.textContent=v.score;timer.textContent=manual?control.clock:v.time;for(const b of localControls.querySelectorAll('button,input'))b.disabled=!manual;clockBtn.textContent=control.running?'⏸ Duraklat':'▶ Kronometre';clockBtn.disabled=!manual||control.phase==='half'||control.phase==='end';log.replaceChildren(...control.events.slice(0,10).map(event=>node(doc,'li','',event.minute+' • '+event.label+(event.side?' • '+(event.side==='home'?m?.home:m?.away):''))));}
 async function loadCrests(){const id=select.value,m=currentMatch();homeCrest=awayCrest=null;if(!m)return;const [home,away]=await Promise.all([naturalImage(crestFor(m.home),ImageClass,origin),naturalImage(crestFor(m.away),ImageClass,origin)]);if(select.value===id){homeCrest=home;awayCrest=away}}
 select.addEventListener('change',()=>{control.reset(currentMatch());updateBoard();void loadCrests()});
 mode.addEventListener('change',()=>{manual=mode.value==='manual';if(manual)control.reset(currentMatch());updateBoard()});
 function draw(now=0){if(root.isConnected&&!loaded){loaded=true;applyLayout({type:'enter',phone:!!phoneMedia?.matches,landscape:!!landscapeMedia?.matches&&!!phoneMedia?.matches})}if(!active)return;const m=currentOverlay();for(const b of sceneBar.querySelectorAll('button'))b.classList.toggle('cast-scene-active',b.textContent===scene.options[scene.selectedIndex]?.textContent);sceneStatus.textContent=(clip?'KAYIT · ':'PROVA · ')+(scene.options[scene.selectedIndex]?.textContent||'');if(now-lastDraw>=33){drawBroadcastFrame(canvas,{video,match:m,logo,sponsor,scene:scene.value,score:score.e.checked,showLogo:logoToggle.e.checked,showSponsor:sponsorToggle.e.checked,sponsorName,goal:manual?control.activeGoal():'',homeCrest,awayCrest,eventBanner:now<eventUntil?eventBanner:'',lowerThird,graphic:graphic.value});lastDraw=now}const display=broadcastScore(m);const clock=(manual?control.clock:display.time)+'|'+display.score;if(clock!==lastClock){lastClock=clock;updateBoard()}animation=requestAnimationFrame(draw)}
 updateBoard();void loadCrests();

 const monitor=node(doc,'div','broadcast-monitor');
 const cameraActions=node(doc,'div','broadcast-actions cast-camera-actions');cameraActions.append(start,stop,mute);
 monitor.append(canvas,cameraActions,sceneBar);
 const grid=node(doc,'div','broadcast-grid');grid.append(label(doc,'Karşılaşma',select),label(doc,'Kamera kalitesi',quality),label(doc,'Yayın sahnesi',scene),label(doc,'Sponsor',sponsorSelect),score.l,logoToggle.l,sponsorToggle.l);
 const panel=node(doc,'div','broadcast-settings-panel');panel.setAttribute('aria-label','Tüm yayın kontrolleri');
 panel.append(board,msg,grid,settings,clips,destination,node(doc,'p','meta','Yerel prova skorları kulüp maç kaydını ve bildirimleri değiştirmez.'));
 root.append(node(doc,'h2','','KayalıCast Pro • Yayın Masası'),node(doc,'p','broadcast-note','Kamera, maç grafikleri, klipler ve OBS yayın grafiği. iPhone’dan doğrudan YouTube gönderimi için imzalı yayın motoru gerekir; bu ekran prova yapar.'),toolbar,video,monitor,panel);
 requestAnimationFrame(draw);return root;
}
