import {DASH_FORMAT,CAST_TV_PROFILE,dashProfile,encodeBase64,openCastAudio,loadCastEncoder,chooseCastVideoEncoding,chooseCastAudioEncoding,createCastLiveEncoder} from './cast-live-encoder.js?v=232';
import {benchmarkCastVideo} from './cast-device.js?v=211';
import {chooseCastProfile,measureCastUpload,initialCastVideoBitrate,safeCastVideoCeiling,castLiveQualityCeiling,CAST_PROFILE_CHOICES} from './cast-adaptive.js?v=232';
const make=(doc,tag,text)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;return e};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const CLUB_CHANNEL='UC5hDAWoPiNP-qc9fmiwo7CA';
export function createCastLiveControl(doc,{request,getProgramCanvas,getProgramAudioTrack,getProgramAudioGain,getProgramVoice,getProgramSourceInfo=()=>({}),prepareProgramSource=async()=>{},isProgramReady,getProgramBlockReason=()=> 'Önce reji ekranını aç. Reklam provası kapalı olmalıdır.',getPrivacy=()=> 'private',onPrivacyChanged=()=>{},onLiveStatus=()=>{},onProfile=()=>{},windowRef=doc.defaultView}={}){
 const element=make(doc,'section');element.className='broadcast-operator cast-live-control';
 const heading=make(doc,'h3','DOĞRUDAN YOUTUBE YAYINI'),note=make(doc,'p','OBS gerekmez. Reji görüntüsü, ses ve grafikler tarayıcıdan gönderilir. Deneme için Gizli seçin. Otomatik mod upload ve kamera kapasitesine göre 720p30, 720p60, 1080p30 veya 1080p60 seçer. Yayın sırasında aşağıdaki Canlı kalite ayarıyla veri hızını değiştirebilirsiniz. YouTube oturumu, çözünürlük ve FPS sabit kalır. Akıcılık önceliklidir. 60 FPS için kamera da 60 FPS üretmelidir. Yayın boyunca reji sekmesini açık ve ön planda tutun. YouTube Studio’yu başka cihazdan kontrol edin.');note.className='broadcast-note';
 const status=make(doc,'p','Önce Google hesabınızı bağlayın.');const localEngine=make(doc,'a','KayalıCast yerel yayın motorunu indir');localEngine.href='/downloads/KayaliCast24-Mac.zip';localEngine.className='outline';localEngine.hidden=true;status.className='broadcast-status';status.setAttribute('role','status');
 const row=make(doc,'div');row.className='broadcast-grid';const channel=make(doc,'select'),title=make(doc,'input'),privacy=make(doc,'select'),videoQuality=make(doc,'select'),liveQuality=make(doc,'select');title.type='text';title.maxLength=100;title.value='Kayalıoğluspor TV • Canlı yayın';
 const field=(name,control)=>{const l=make(doc,'label',name);l.className='field';l.append(control);row.append(l)};
 field('YouTube kanalı',channel);field('Yayın başlığı',title);field('Görünürlük',privacy);field('Başlangıç çözünürlüğü / FPS',videoQuality);field('Canlı kalite (bit hızı)',liveQuality);videoQuality.setAttribute('aria-label','YouTube görüntü kalitesi');liveQuality.setAttribute('aria-label','Canlı kalite (bit hızı)');
 const option=(el,value,label)=>{const opt=make(doc,'option',label);opt.value=value;el.append(opt)};
 option(videoQuality,'auto','Otomatik · Akıcılık öncelikli');option(videoQuality,'720p30','720p / 30 FPS (daha kararlı)');option(videoQuality,'720p60','720p / 60 FPS (spor)');option(videoQuality,'1080p30','1080p / 30 FPS (Full HD dengeli)');option(videoQuality,'1080p60','1080p / 60 FPS (Full HD dengeli)');
 option(liveQuality,'auto','Otomatik · bağlantıya göre');option(liveQuality,'smooth','Akıcılık');option(liveQuality,'balanced','Dengeli');option(liveQuality,'high','Yüksek (bağlantı uygunsa)');liveQuality.value='balanced';liveQuality.disabled=true;
 option(privacy,'private','Gizli (deneme)');option(privacy,'unlisted','Liste dışı');option(privacy,'public','Herkese açık');
 const privacyApply=make(doc,'button','Canlı görünürlüğü uygula'),privacyStatus=make(doc,'p','');privacyApply.type='button';privacyApply.className='outline';privacyStatus.className='broadcast-note';privacyStatus.setAttribute('role','status');row.append(privacyApply,privacyStatus);
 const privacyLabels={private:'Gizli',unlisted:'Liste dışı',public:'Herkese açık'},validPrivacy=v=>Object.prototype.hasOwnProperty.call(privacyLabels,v);
 const actions=make(doc,'div');actions.className='broadcast-actions';const start=make(doc,'button','● YouTube yayını başlat'),stop=make(doc,'button','■ Yayını durdur');start.type=stop.type='button';actions.append(start,stop);
 const watch=make(doc,'button','Yayın bağlantısını kopyala');watch.type='button';watch.hidden=true;watch.addEventListener('click',async()=>{if(!videoId)return;try{await windowRef.navigator.clipboard.writeText('https://www.youtube.com/watch?v='+videoId);status.textContent='Yayın bağlantısı kopyalandı. İzlemek için başka cihaz kullanın.'}catch{status.textContent='Yayın bağlantısı: https://www.youtube.com/watch?v='+videoId}});
 element.append(heading,actions,status,row,note,watch);element.append(localEngine);
 let nativeOnly=false,connected=false,channels=[],sessionId='',encoder=null,audio=null,phase='idle',generation=0,segments=0,polling=false,disposed=false,stopping=false,stopPromise=null,videoId='',lastUpload=0,started=false,selectedPrivacy='private',terminalMessage='',verifiedOnce=false,prepareStarted=0,lastWarn='',dropped=0,localPublisher=false,qualityDetail='',frameDetail='',audioDetail='',liveProfile=null,liveCeiling=0,liveUploadMbps=null,starveAt=-Infinity,liveConfirmed=false,privacyBusy=false,privacyRevision=0;
 const active=()=>phase!=='idle';
 function setPhase(p,text){phase=p;if(text)status.textContent=text+(qualityDetail&&p!=='idle'&&p!=='stopping'?' · '+qualityDetail+(frameDetail?' · '+frameDetail:'')+(audioDetail?' · '+audioDetail:''):'');start.disabled=nativeOnly||active()||!connected||!channel.value||!getProgramCanvas;stop.disabled=!active()||stopping;channel.disabled=active()||!connected;title.disabled=videoQuality.disabled=active();paintPrivacyAction();liveQuality.disabled=!encoder?.canAdjust||stopping;onLiveStatus(p,status.textContent);element.setAttribute('data-live-phase',p)}
 function canChangePrivacy(){return localPublisher&&!!sessionId&&liveConfirmed&&active()&&!stopping&&!disposed}
 function paintPrivacyAction(){privacy.disabled=active()&&(!canChangePrivacy()||privacyBusy);privacyApply.hidden=!active();privacyApply.disabled=!canChangePrivacy()||privacyBusy||!validPrivacy(privacy.value)||privacy.value===selectedPrivacy;privacyStatus.hidden=!active()}
 function acceptPrivacy(value){if(!validPrivacy(value))return;const previous=selectedPrivacy;selectedPrivacy=value;if(privacy.value===previous||!validPrivacy(privacy.value))privacy.value=value;if(previous!==value)onPrivacyChanged(value);paintPrivacyAction()}
 async function setPrivacy(value){
  if(!canChangePrivacy()||privacyBusy||!validPrivacy(value))return false;
  if(value===selectedPrivacy){privacy.value=selectedPrivacy;paintPrivacyAction();return true}
  if(value==='public'&&!windowRef.confirm('Devam eden YouTube yayını herkese açık olacak. Onaylıyor musunuz?')){privacy.value=selectedPrivacy;paintPrivacyAction();return false}
  privacyBusy=true;++privacyRevision;const gen=generation,id=sessionId;privacy.value=value;paintPrivacyAction();privacyStatus.textContent='YouTube görünürlüğü güncelleniyor; yayın devam ediyor…';
  try{const result=await request('dashPrivacy',{sessionId:id,privacy:value,confirm:true});if(gen!==generation||id!==sessionId||disposed||stopping)return false;if(result.ok!==true||result.privacy!==value||result.lifecycleStatus!=='live')throw Error('Yeni görünürlük YouTube tarafından doğrulanmadı.');acceptPrivacy(value);privacy.value=value;privacyStatus.textContent='YouTube: '+privacyLabels[value]+' · Aynı canlı yayın devam ediyor.';return true}
  catch(e){if(gen===generation&&!disposed&&!stopping){privacy.value=selectedPrivacy;privacyStatus.textContent=(e.message||'Görünürlük değiştirilemedi.')+' Yayın durdurulmadı.'}return false}
  finally{if(gen===generation&&id===sessionId&&!disposed){privacyBusy=false;paintPrivacyAction()}}
 }
 privacy.addEventListener('change',paintPrivacyAction);privacyApply.addEventListener('click',()=>void setPrivacy(privacy.value));
 function setLiveQuality(choice){if(!encoder?.canAdjust||!liveProfile||!['auto','smooth','balanced','high'].includes(choice)||stopping)return false;const ceiling=castLiveQualityCeiling(choice,liveProfile,liveUploadMbps);if(!encoder.setVideoCeiling(ceiling))return false;liveQuality.value=choice;liveCeiling=ceiling;status.textContent='Canlı veri hızı sınırı '+(ceiling/1000)+' Kbps. Çözünürlük/FPS ve YouTube oturumu korunuyor.';onLiveStatus(phase,status.textContent);return true}
 liveQuality.addEventListener('change',()=>setLiveQuality(liveQuality.value));
 function setConnection(data){if(data?.transport==='native'){nativeOnly=true;localEngine.hidden=false;note.textContent='Bu kulüp sunucusu görüntü akışını taşımaz. KayalıCast yerel yayın motoru görüntüyü doğrudan YouTube’a gönderir. Kanal bağlantısı ve güvenli yayın anahtarı burada kullanılabilir.'}connected=!!data?.connected;const prior=channel.value;channels=(Array.isArray(data?.channels)?data.channels:[]).filter(c=>c.id===CLUB_CHANNEL);if(!active()){channel.replaceChildren();option(channel,'','Kanal seçin');for(const c of channels)option(channel,c.id,c.title);if(channels.some(c=>c.id===prior))channel.value=prior;else if(channels.length===1)channel.value=channels[0].id;status.textContent=terminalMessage|| (connected?(channels.length?(nativeOnly?'Kayalıoğluspor TV bağlı. Yerel yayın motoruyla doğrudan bağlanın.':'Kayalıoğluspor TV bağlı. Kamerayı açıp yayın başlatabilirsiniz.'):'Kayalıoğluspor TV bu Google hesabına bağlı değil. Doğru hesabı seçin.'):'Önce Google hesabınızı bağlayın.');setPhase('idle');if(data?.activeDash?.sessionId&&/^[a-f0-9]{64}$/.test(data.activeDash.sessionId)){sessionId=data.activeDash.sessionId;videoId=data.activeDash.broadcastId||'';watch.hidden=true;setPhase('stop-error','Önceki yayın oturumu açık kaldı. Yayını durdurup yeni yayın başlatın.')}}}
 function syncPrivacy(){if(!active()){const val=getPrivacy();if(validPrivacy(val))privacy.value=val;paintPrivacyAction()}}
 function assertCurrent(gen){if(disposed||gen!==generation||stopping)throw Error('Yayın başlatma iptal edildi.')}
 async function progress(gen){
  if(polling||!sessionId||stopping||gen!==generation)return;polling=true;
  try{
   while(sessionId&&!stopping&&!disposed&&gen===generation){
    await pause(7000);if(!sessionId||stopping||disposed||gen!==generation)break;
    const visRevision=privacyRevision;let state;try{state=await request('dashStatus',{sessionId})}catch(e){if([401,403,404,410].includes(e?.status))throw e;setPhase('buffering','YouTube bağlantısı geçici olarak yavaşladı; yeniden deneniyor.');await pause(3000);continue}if(gen!==generation||stopping)break;
    if(state.lifecycleStatus==='complete'||state.lifecycleStatus==='revoked')throw Error('YouTube yayını sona erdi.');
    if(state.lifecycleStatus==='live'){liveConfirmed=true;if(!privacyBusy&&visRevision===privacyRevision&&validPrivacy(state.privacy)){acceptPrivacy(state.privacy);privacyStatus.textContent='YouTube: '+privacyLabels[selectedPrivacy]+' · Yayını kesmeden değiştirilebilir.'}}
    const starved=Array.isArray(state.issues)&&state.issues.some(x=>/video.*(starved|insufficient)|ingestionstarved/i.test(x));if(starved&&Date.now()-starveAt>10000){starveAt=Date.now();encoder?.relievePressure('YouTube yetersiz video bildiriyor; veri hızı azaltıldı')};
    if(lastUpload&&Date.now()-lastUpload>10000){encoder?.relievePressure('YouTube aktarımı gecikti; akıcılık korunuyor');setPhase('buffering','Görüntü aktarımı yavaş; yeniden deneniyor. Yayın durdurulmadı.');continue;}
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
   sessionId='';started=false;liveConfirmed=false;privacyBusy=false;segments=0;qualityDetail='';frameDetail='';audioDetail='';liveProfile=null;liveCeiling=0;liveUploadMbps=null;liveQuality.value='balanced';liveQuality.disabled=true;lastUpload=0;stopping=false;watch.hidden=!verifiedOnce;terminalMessage=message;
   if(!disposed&&old===generation){onProfile(null);setPhase('idle',message);}
  })();
  stopPromise=task;try{await task}finally{stopPromise=null}
 }
 async function begin(){
  if(nativeOnly||active()||disposed||!connected||!channel.value)return;
  if(!isProgramReady?.()){status.textContent=getProgramBlockReason();return}
  const name=title.value.trim();if(!name){status.textContent='Yayın başlığını yazın.';return}
  selectedPrivacy=privacy.value;const automatic=videoQuality.value==='auto';let profile=dashProfile(videoQuality.value),adaptive=false,initialBitrate=profile.bitrate;
  if(selectedPrivacy==='public'&&!windowRef.confirm('Bu yayın herkese açık olacaktır. Canlı yayını başlatmak istediğinize emin misiniz?'))return;
  const gen=++generation;localPublisher=true;segments=0;started=false;liveConfirmed=false;privacyBusy=false;lastUpload=0;terminalMessage='';verifiedOnce=false;prepareStarted=Date.now();lastWarn='';dropped=0;starveAt=-Infinity;watch.hidden=true;setPhase('preparing','Yayın kodlayıcısı hazırlanıyor…');
  try{
   audio=openCastAudio(doc);let media,mbps=null,videoMode='variable',hardwareAcceleration='no-preference',benchmarkNote='';
   setPhase('preparing','Upload ve kamera kapasitesi ölçülüyor…');
   mbps=await measureCastUpload(request,{encode:encodeBase64});assertCurrent(gen);
   if(getProgramSourceInfo(false).tvOnly===true&&(automatic||videoQuality.value==='720p30')){profile=CAST_TV_PROFILE;media=await loadCastEncoder(profile);assertCurrent(gen);benchmarkNote='Kamerasız TV için sabit 30 FPS';}
   else if(automatic){
    const caps=getProgramSourceInfo(true);if(mbps>=4.5&&Math.min(caps.width||0,caps.height||0)>=1080){const larger=await measureCastUpload(request,{bytes:1024*1024,encode:encodeBase64});assertCurrent(gen);if(larger!==null)mbps=larger}
    const requested=chooseCastProfile(mbps??0,getProgramSourceInfo(true));await prepareProgramSource(dashProfile(requested));assertCurrent(gen);
    const actual=getProgramSourceInfo(false),preferred=chooseCastProfile(mbps??0,actual);
    const long=Math.max(actual.width||0,actual.height||0),short=Math.min(actual.width||0,actual.height||0);const candidates=[preferred,...CAST_PROFILE_CHOICES.filter(p=>p.id!==preferred&&p.minimumMbps<=(mbps??0)&&long>=p.width&&short>=p.height&&(actual.frameRate||0)>=p.frameRate-1).map(p=>p.id),'720p30'];
    let last,probes=0;for(const name of [...new Set(candidates)]){try{
     const candidate=dashProfile(name),candidateMedia=await loadCastEncoder(candidate);assertCurrent(gen);
     if((candidate.height===1080||candidate.frameRate===60)&&probes<2){
      probes++;setPhase('preparing',candidate.height+'p'+candidate.frameRate+' kodlayıcı performansı ölçülüyor (yerel test)…');
      const plan=await chooseCastVideoEncoding(candidateMedia,candidate);onProfile(candidate);
      const tested=await benchmarkCastVideo({getSource:getProgramCanvas,profile:candidate,bitrate:safeCastVideoCeiling({...candidate,bitrate:plan.bitrate}),mode:plan.mode});assertCurrent(gen);
      if(tested.status==='measured'&&!tested.suitable){benchmarkNote='Kodlayıcı sınırında daha akıcı profil seçildi';continue}
      if(tested.status==='measured'&&tested.suitable){hardwareAcceleration=tested.hardwareAcceleration||'no-preference';benchmarkNote='Yerel kodlayıcı testi '+tested.fps+' FPS'}
     }else if(candidate.height===1080||candidate.frameRate===60){continue}
     profile=candidate;media=candidateMedia;break;
    }catch(e){last=e;assertCurrent(gen)}}
    if(media){await prepareProgramSource(profile);assertCurrent(gen)}
    if(!media)throw last||Error('Kamera için yayın profili bulunamadı.');
   }else media=await loadCastEncoder(profile);
   const videoEncoding=await chooseCastVideoEncoding(media,profile);profile={...profile,bitrate:videoEncoding.bitrate};videoMode=videoEncoding.mode;
   const audioProfile=await chooseCastAudioEncoding(media);
   let native=await globalThis.VideoEncoder?.isConfigSupported?.({codec:'vp8',width:profile.width,height:profile.height,framerate:profile.frameRate,bitrate:profile.bitrate,bitrateMode:videoMode,latencyMode:'realtime',hardwareAcceleration}).catch(()=>null);if(!native?.supported&&hardwareAcceleration!=='no-preference'){hardwareAcceleration='no-preference';native=await globalThis.VideoEncoder?.isConfigSupported?.({codec:'vp8',width:profile.width,height:profile.height,framerate:profile.frameRate,bitrate:profile.bitrate,bitrateMode:videoMode,latencyMode:'realtime',hardwareAcceleration}).catch(()=>null)}
   adaptive=!!native?.supported&&typeof globalThis.VideoFrame==='function'&&!!media.EncodedVideoPacketSource;
   const stableCeiling=safeCastVideoCeiling(profile);initialBitrate=initialCastVideoBitrate(mbps,stableCeiling,audioProfile.bitrate);
   liveProfile=profile;liveUploadMbps=mbps;liveQuality.value=automatic?'auto':'balanced';liveCeiling=castLiveQualityCeiling(liveQuality.value,profile,mbps);
   qualityDetail=profile.height+'p'+profile.frameRate+' · '+(mbps===null?'Upload ölçülemedi':mbps.toFixed(1)+' Mb/sn upload tahmini')+' · '+(initialBitrate/1000000).toFixed(2)+' Mb/sn hedef · '+(adaptive?'Akıcılık koruması':'Sabit kararlı profil');
   if(profile.height===1080&&profile.bitrate<6800000)qualityDetail+=' · Cihaz uyumlu hız';if(benchmarkNote)qualityDetail+=' · '+benchmarkNote;
   assertCurrent(gen);onProfile(profile);await audio.ready();assertCurrent(gen);
   const prepared=await request('dashPrepare',{channelId:channel.value,title:name,privacy:selectedPrivacy,confirm:true,container:profile.container,width:profile.width,height:profile.height,frameRate:profile.frameRate,codecs:profile.codecs,audioBitrate:audioProfile.bitrate,videoBitrate:profile.bitrate});
   if(typeof prepared.sessionId!=='string'||!prepared.sessionId)throw Error('YouTube yayın oturumu oluşturulamadı.');
   if(gen!==generation||disposed||stopping){try{await request('dashStop',{sessionId:prepared.sessionId})}catch{}return}
   sessionId=prepared.sessionId;videoId=prepared.broadcastId||'';onPrivacyChanged(selectedPrivacy);
   watch.hidden=true;
   if(!isProgramReady?.())throw Error('Reji ekranı kapalı veya reklam provası açık.');
   setPhase('buffering','YouTube’a '+profile.height+'p / '+profile.frameRate+' FPS ilk görüntü gönderiliyor…');lastUpload=Date.now();
   const thisSession=sessionId;
   encoder=await createCastLiveEncoder({doc,media,audio,profile,audioProfile,videoMode,hardwareAcceleration,adaptive,initialBitrate,initialCeiling:liveCeiling,onFrameStats:f=>{frameDetail='Kodlanan '+f.fps+'/'+f.target+' FPS · Görüntü '+f.kbps+' Kbps'+(f.fps<f.target*.65?' · Kare hızı düşük; gerekirse 720p30 ile yeni yayın':'')},onAdaptive:q=>{liveCeiling=q.ceiling;qualityDetail=profile.height+'p'+profile.frameRate+' · '+(q.bitrate/1000000).toFixed(2)+' Mb/sn hedef / '+(q.ceiling/1000000).toFixed(2)+' sınır · '+q.reason},getCanvas:getProgramCanvas,getAudioTrack:getProgramAudioTrack,getAudioGain:getProgramAudioGain,getVoiceSettings:getProgramVoice,onAudioState:a=>{audioDetail=(!a.connected?'Mikrofon bağlı değil':a.muted?'Mikrofon sessiz':a.voiceBypassed?'Efekt atlandı · ham ses açık':a.level>.003?'Ses algılanıyor':'Mikrofon açık · ses bekleniyor')+' · Ses '+(a.encodedKbps==null?'':a.encodedKbps.toFixed(1)+'/')+a.targetKbps+' Kbps '+(a.bitrateMode==='constant'?'sabit':'uyumlu')+(a.targetKbps<128?' (cihaz sınırı)':'')},
    upload:body=>{if(gen!==generation||disposed||stopping)throw Object.assign(Error('Yayın durduruldu.'),{permanent:true});return request('dashUpload',{sessionId:thisSession,...body})},
    onSegment:s=>{segments=Math.max(segments,s.number);dropped=Math.max(dropped,s.dropped||0);lastUpload=Date.now();lastWarn='';if(gen===generation&&!stopping&&phase!=='live'){status.textContent='YouTube’a aktarılıyor · '+segments+' parça; canlı sinyal doğrulanıyor. · '+qualityDetail;onLiveStatus(phase,status.textContent)}},
    onWarning:w=>{if(gen===generation&&!stopping){lastWarn=w.message;dropped=Math.max(dropped,w.dropped||0);status.textContent=w.message+' · Yayın sürüyor. · '+qualityDetail;onLiveStatus(phase,status.textContent)}},
    onError:e=>{if(gen===generation&&!stopping)void finish(e.message||'Yayın kodlayıcısı durdu.')}
   });
   if(gen!==generation||disposed||stopping){await encoder.stop();encoder=null;return}
   liveQuality.disabled=!encoder.canAdjust;void progress(gen);
  }catch(e){if(gen===generation&&!stopping)await finish(e.message||'Yayın başlatılamadı.')}
 }
 channel.addEventListener('change',()=>setPhase(phase));start.addEventListener('click',()=>void begin());stop.addEventListener('click',()=>void finish());
 const hidden=()=>{if(doc.hidden&&active()){status.textContent='Reji arka planda. Tarayıcı aktarımı yavaşlatabilir; rejiyi ön planda tutun.';onLiveStatus(phase,status.textContent)}};
 doc.addEventListener('visibilitychange',hidden);
 function dispose(){if(disposed)return;disposed=true;doc.removeEventListener('visibilitychange',hidden);if(localPublisher&&active())void finish()}
 setPhase('idle');
 return {element,setConnection,syncPrivacy,isActive:active,isLocalPublisher:()=>localPublisher&&active(),canReconnect:()=>phase==='stop-error',dispose,stop:finish,setPrivacy,canChangePrivacy,setLiveQuality,canAdjust:()=>!!encoder?.canAdjust};
}
