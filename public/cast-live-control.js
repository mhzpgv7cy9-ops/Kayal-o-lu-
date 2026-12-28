import {DASH_FORMAT,dashProfile,openCastAudio,loadCastEncoder,createCastLiveEncoder} from './cast-live-encoder.js?v=193';
const make=(doc,tag,text)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;return e};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const CLUB_CHANNEL='UC5hDAWoPiNP-qc9fmiwo7CA';
export function createCastLiveControl(doc,{request,getProgramCanvas,getProgramAudioTrack,getProgramAudioGain,isProgramReady,getProgramBlockReason=()=> 'Önce reji ekranını aç. Reklam provası kapalı olmalıdır.',getPrivacy=()=> 'private',onLiveStatus=()=>{},onProfile=()=>{},windowRef=doc.defaultView}={}){
 const element=make(doc,'section');element.className='broadcast-operator cast-live-control';
 const heading=make(doc,'h3','DOĞRUDAN YOUTUBE YAYINI'),note=make(doc,'p','OBS gerekmez. Reji görüntüsü, ses ve grafikler tarayıcıdan gönderilir. Deneme için Gizli seçin. 1080p60 seçeneği güçlü cihaz ve bağlantı ister; kameranın da 60 FPS üretmesi gerekir. Yayın boyunca reji sekmesini açık ve ön planda tutun. YouTube Studio’yu başka cihazdan kontrol edin.');note.className='broadcast-note';
 const status=make(doc,'p','Önce Google hesabınızı bağlayın.');status.className='broadcast-status';status.setAttribute('role','status');
 const row=make(doc,'div');row.className='broadcast-grid';const channel=make(doc,'select'),title=make(doc,'input'),privacy=make(doc,'select'),videoQuality=make(doc,'select');title.type='text';title.maxLength=100;title.value='Kayalıoğluspor TV • Canlı yayın';
 const field=(name,control)=>{const l=make(doc,'label',name);l.className='field';l.append(control);row.append(l)};
 field('YouTube kanalı',channel);field('Yayın başlığı',title);field('Görünürlük',privacy);field('YouTube görüntü kalitesi',videoQuality);
 const option=(el,value,label)=>{const opt=make(doc,'option',label);opt.value=value;el.append(opt)};
 option(videoQuality,'720p30','720p / 30 FPS (daha kararlı)');option(videoQuality,'1080p60','1080p / 60 FPS (Full HD)');
 option(privacy,'private','Gizli (deneme)');option(privacy,'unlisted','Liste dışı');option(privacy,'public','Herkese açık');
 const actions=make(doc,'div');actions.className='broadcast-actions';const start=make(doc,'button','● YouTube yayını başlat'),stop=make(doc,'button','■ Yayını durdur');start.type=stop.type='button';actions.append(start,stop);
 const watch=make(doc,'button','Yayın bağlantısını kopyala');watch.type='button';watch.hidden=true;watch.addEventListener('click',async()=>{if(!videoId)return;try{await windowRef.navigator.clipboard.writeText('https://www.youtube.com/watch?v='+videoId);status.textContent='Yayın bağlantısı kopyalandı. İzlemek için başka cihaz kullanın.'}catch{status.textContent='Yayın bağlantısı: https://www.youtube.com/watch?v='+videoId}});
 element.append(heading,actions,status,row,note,watch);
 let connected=false,channels=[],sessionId='',encoder=null,audio=null,phase='idle',generation=0,segments=0,polling=false,disposed=false,stopping=false,stopPromise=null,videoId='',lastUpload=0,started=false,selectedPrivacy='private',terminalMessage='',verifiedOnce=false,prepareStarted=0,lastWarn='',dropped=0,localPublisher=false;
 const active=()=>phase!=='idle';
 function setPhase(p,text){phase=p;if(text)status.textContent=text;start.disabled=active()||!connected||!channel.value||!getProgramCanvas;stop.disabled=!active()||stopping;channel.disabled=active()||!connected;title.disabled=privacy.disabled=videoQuality.disabled=active();onLiveStatus(p,status.textContent);element.setAttribute('data-live-phase',p)}
 function setConnection(data){connected=!!data?.connected;const prior=channel.value;channels=(Array.isArray(data?.channels)?data.channels:[]).filter(c=>c.id===CLUB_CHANNEL);if(!active()){channel.replaceChildren();option(channel,'','Kanal seçin');for(const c of channels)option(channel,c.id,c.title);if(channels.some(c=>c.id===prior))channel.value=prior;else if(channels.length===1)channel.value=channels[0].id;status.textContent=terminalMessage|| (connected?(channels.length?'Kayalıoğluspor TV bağlı. Kamerayı açıp yayın başlatabilirsiniz.':'Kayalıoğluspor TV bu Google hesabına bağlı değil. Doğru hesabı seçin.'):'Önce Google hesabınızı bağlayın.');setPhase('idle');if(data?.activeDash?.sessionId&&/^[a-f0-9]{64}$/.test(data.activeDash.sessionId)){sessionId=data.activeDash.sessionId;videoId=data.activeDash.broadcastId||'';watch.hidden=true;setPhase('stop-error','Önceki yayın oturumu açık kaldı. Yayını durdurup yeni yayın başlatın.')}}}
 function syncPrivacy(){if(!active()){const val=getPrivacy();if(['private','unlisted','public'].includes(val))privacy.value=val}}
 function assertCurrent(gen){if(disposed||gen!==generation||stopping)throw Error('Yayın başlatma iptal edildi.')}
 async function progress(gen){
  if(polling||!sessionId||stopping||gen!==generation)return;polling=true;
  try{
   while(sessionId&&!stopping&&!disposed&&gen===generation){
    await pause(7000);if(!sessionId||stopping||disposed||gen!==generation)break;
    let state;try{state=await request('dashStatus',{sessionId})}catch(e){if([401,403,404,410].includes(e?.status))throw e;setPhase('buffering','YouTube bağlantısı geçici olarak yavaşladı; yeniden deneniyor.');await pause(3000);continue}if(gen!==generation||stopping)break;
    if(state.lifecycleStatus==='complete'||state.lifecycleStatus==='revoked')throw Error('YouTube yayını sona erdi.');
    if(lastUpload&&Date.now()-lastUpload>20000){setPhase('buffering','Görüntü aktarımı yavaş; yeniden deneniyor. Yayın durdurulmadı.');continue;}
    if(!started&&state.canStart&&segments>0){try{await request('dashStart',{sessionId,confirm:true});assertCurrent(gen);started=true;setPhase('starting','YouTube yayınınızı başlatıyor…')}catch(e){if([401,403,404,410].includes(e?.status))throw e;setPhase('buffering','YouTube yayını henüz hazır değil; yeniden deneniyor.');continue}}
    const issues=state.issues?.length?' · '+state.issues.join(', '):'';
    if(state.lifecycleStatus==='live'&&state.signalReady===true&&segments>0&&Date.now()-lastUpload<15000){
     verifiedOnce=true;watch.hidden=!/^[A-Za-z0-9_-]{11}$/.test(videoId);
     setPhase('live','🔴 YOUTUBE CANLI • Görüntü sinyali alınıyor · '+segments+' son parça'+(dropped?' · '+dropped+' gecikmiş parça atlandı':'')+(doc.hidden?' · Rejiyi ön planda tutun.':''));
    }else{
     watch.hidden=true;
     setPhase(started||state.lifecycleStatus==='live'?'starting':'buffering','YouTube görüntü sinyali bekleniyor · '+segments+' parça · '+(state.streamStatus||'Hazırlanıyor')+' / '+(state.healthStatus||'veri bekleniyor')+issues);
    }
    if(!verifiedOnce&&Date.now()-prepareStarted>150000)setPhase('buffering','YouTube henüz sinyali onaylamadı; aktarım devam ediyor.'+issues+(lastWarn?' '+lastWarn:''));
   }
  }catch(e){if(gen===generation&&!stopping&&!disposed)void finish(e.message||'YouTube yayın durumu okunamadı.')}
  finally{polling=false}
 }
 async function finish(message='Yayın durduruldu.'){
  if(stopPromise)return stopPromise;
  stopping=true;const old=++generation,session=sessionId;setPhase('stopping','Yayın durduruluyor…');
  const task=(async()=>{
   const enc=encoder;encoder=null;try{await enc?.stop()}catch{}try{await audio?.close()}catch{}audio=null;localPublisher=false;
   if(session){try{let result;for(let i=0;i<5;i++){result=await request('dashStop',{sessionId:session});if(result.ok===true&&result.status!=='stopping')break;if(i<4)await pause(3500)}if(result?.ok!==true||result.status==='stopping')throw Error('YouTube yayını hâlâ sonlandırıyor.');if(result.draftRemaining)message+=' YouTube Studio’da başlamamış bir taslak kalmış olabilir.';}catch(e){if(!disposed&&old===generation){stopping=false;setPhase('stop-error','Görüntü gönderimi durdu ancak YouTube kapanışı doğrulanamadı. '+(e.message||'')+' Durdur’a tekrar basın.');}return}}
   sessionId='';started=false;segments=0;lastUpload=0;stopping=false;watch.hidden=!verifiedOnce;terminalMessage=message;
   if(!disposed&&old===generation){onProfile(null);setPhase('idle',message);}
  })();
  stopPromise=task;try{await task}finally{stopPromise=null}
 }
 async function begin(){
  if(active()||disposed||!connected||!channel.value)return;
  if(!isProgramReady?.()){status.textContent=getProgramBlockReason();return}
  const name=title.value.trim();if(!name){status.textContent='Yayın başlığını yazın.';return}
  selectedPrivacy=privacy.value;const profile=dashProfile(videoQuality.value);
  if(selectedPrivacy==='public'&&!windowRef.confirm('Bu yayın herkese açık olacaktır. Canlı yayını başlatmak istediğinize emin misiniz?'))return;
  const gen=++generation;localPublisher=true;segments=0;started=false;lastUpload=0;terminalMessage='';verifiedOnce=false;prepareStarted=Date.now();lastWarn='';dropped=0;watch.hidden=true;setPhase('preparing','Yayın kodlayıcısı hazırlanıyor…');
  try{
   audio=openCastAudio(doc);onProfile(profile);const media=await loadCastEncoder(profile);assertCurrent(gen);await audio.ready();assertCurrent(gen);
   const prepared=await request('dashPrepare',{channelId:channel.value,title:name,privacy:selectedPrivacy,confirm:true,container:profile.container,width:profile.width,height:profile.height,frameRate:profile.frameRate,codecs:profile.codecs});
   if(typeof prepared.sessionId!=='string'||!prepared.sessionId)throw Error('YouTube yayın oturumu oluşturulamadı.');
   if(gen!==generation||disposed||stopping){try{await request('dashStop',{sessionId:prepared.sessionId})}catch{}return}
   sessionId=prepared.sessionId;videoId=prepared.broadcastId||'';
   watch.hidden=true;
   if(!isProgramReady?.())throw Error('Reji ekranı kapalı veya reklam provası açık.');
   setPhase('buffering','YouTube’a '+profile.height+'p / '+profile.frameRate+' FPS ilk görüntü gönderiliyor…');lastUpload=Date.now();
   const thisSession=sessionId;
   encoder=await createCastLiveEncoder({doc,media,audio,profile,getCanvas:getProgramCanvas,getAudioTrack:getProgramAudioTrack,getAudioGain:getProgramAudioGain,
    upload:body=>{if(gen!==generation||disposed||stopping)throw Object.assign(Error('Yayın durduruldu.'),{permanent:true});return request('dashUpload',{sessionId:thisSession,...body})},
    onSegment:s=>{segments=Math.max(segments,s.number);dropped=Math.max(dropped,s.dropped||0);lastUpload=Date.now();lastWarn='';if(gen===generation&&!stopping&&phase!=='live'){status.textContent='YouTube’a aktarılıyor · '+segments+' parça; canlı sinyal doğrulanıyor.';onLiveStatus(phase,status.textContent)}},
    onWarning:w=>{if(gen===generation&&!stopping){lastWarn=w.message;dropped=Math.max(dropped,w.dropped||0);status.textContent=w.message+' · Yayın sürüyor.';onLiveStatus(phase,status.textContent)}},
    onError:e=>{if(gen===generation&&!stopping)void finish(e.message||'Yayın kodlayıcısı durdu.')}
   });
   if(gen!==generation||disposed||stopping){await encoder.stop();encoder=null;return}
   void progress(gen);
  }catch(e){if(gen===generation&&!stopping)await finish(e.message||'Yayın başlatılamadı.')}
 }
 channel.addEventListener('change',()=>setPhase(phase));start.addEventListener('click',()=>void begin());stop.addEventListener('click',()=>void finish());
 const hidden=()=>{if(doc.hidden&&active()){status.textContent='Reji arka planda. Tarayıcı aktarımı yavaşlatabilir; rejiyi ön planda tutun.';onLiveStatus(phase,status.textContent)}};
 doc.addEventListener('visibilitychange',hidden);
 function dispose(){if(disposed)return;disposed=true;doc.removeEventListener('visibilitychange',hidden);if(localPublisher&&active())void finish()}
 setPhase('idle');
 return {element,setConnection,syncPrivacy,isActive:active,isLocalPublisher:()=>localPublisher&&active(),canReconnect:()=>phase==='stop-error',dispose,stop:finish};
}
