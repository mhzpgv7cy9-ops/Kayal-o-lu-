import {DASH_FORMAT,openCastAudio,loadCastEncoder,createCastLiveEncoder} from './cast-live-encoder.js?v=162';
const make=(doc,tag,text)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;return e};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const CLUB_CHANNEL='UC5hDAWoPiNP-qc9fmiwo7CA';
export function createCastLiveControl(doc,{request,getProgramCanvas,getProgramAudioTrack,isProgramReady,getPrivacy=()=> 'private',onLiveStatus=()=>{},windowRef=doc.defaultView}={}){
 const element=make(doc,'section');element.className='broadcast-operator cast-live-control';
 const heading=make(doc,'h3','DOĞRUDAN YOUTUBE YAYINI'),note=make(doc,'p','OBS gerekmez. Reji görüntüsü, ses ve grafikler tarayıcıdan gönderilir. Deneme için Gizli seçin. Yayın boyunca bu ekranı açık tutun.');note.className='broadcast-note';
 const status=make(doc,'p','Önce Google hesabınızı bağlayın.');status.className='broadcast-status';status.setAttribute('role','status');
 const row=make(doc,'div');row.className='broadcast-grid';const channel=make(doc,'select'),title=make(doc,'input'),privacy=make(doc,'select');title.type='text';title.maxLength=100;title.value='Kayalıoğluspor TV • Canlı yayın';
 const field=(name,control)=>{const l=make(doc,'label',name);l.className='field';l.append(control);row.append(l)};
 field('YouTube kanalı',channel);field('Yayın başlığı',title);field('Görünürlük',privacy);
 const option=(el,value,label)=>{const opt=make(doc,'option',label);opt.value=value;el.append(opt)};
 option(privacy,'private','Gizli (deneme)');option(privacy,'unlisted','Liste dışı');option(privacy,'public','Herkese açık');
 const actions=make(doc,'div');actions.className='broadcast-actions';const start=make(doc,'button','● YouTube yayını başlat'),stop=make(doc,'button','■ Yayını durdur');start.type=stop.type='button';actions.append(start,stop);
 const watch=make(doc,'button','Yayın bağlantısını kopyala');watch.type='button';watch.hidden=true;watch.addEventListener('click',async()=>{if(!videoId)return;try{await windowRef.navigator.clipboard.writeText('https://www.youtube.com/watch?v='+videoId);status.textContent='Yayın bağlantısı kopyalandı. İzlemek için başka cihaz kullanın.'}catch{status.textContent='Yayın bağlantısı: https://www.youtube.com/watch?v='+videoId}});
 element.append(heading,note,row,actions,status,watch);
 let connected=false,channels=[],sessionId='',encoder=null,audio=null,phase='idle',generation=0,segments=0,polling=false,disposed=false,stopping=false,stopPromise=null,videoId='',lastUpload=0,started=false,selectedPrivacy='private';
 const active=()=>phase!=='idle';
 function setPhase(p,text){phase=p;if(text)status.textContent=text;start.disabled=active()||!connected||!channel.value||!getProgramCanvas;stop.disabled=!active()||stopping;channel.disabled=active()||!connected;title.disabled=privacy.disabled=active();onLiveStatus(p);element.setAttribute('data-live-phase',p)}
 function setConnection(data){connected=!!data?.connected;const prior=channel.value;channels=(Array.isArray(data?.channels)?data.channels:[]).filter(c=>c.id===CLUB_CHANNEL);if(!active()){channel.replaceChildren();option(channel,'','Kanal seçin');for(const c of channels)option(channel,c.id,c.title);if(channels.some(c=>c.id===prior))channel.value=prior;else if(channels.length===1)channel.value=channels[0].id;status.textContent=connected?(channels.length?'Kayalıoğluspor TV bağlı. Kamerayı açıp yayın başlatabilirsiniz.':'Kayalıoğluspor TV bu Google hesabına bağlı değil. Doğru hesabı seçin.'):'Önce Google hesabınızı bağlayın.';setPhase('idle');if(data?.activeDash?.sessionId&&/^[a-f0-9]{64}$/.test(data.activeDash.sessionId)){sessionId=data.activeDash.sessionId;videoId=data.activeDash.broadcastId||'';if(/^[A-Za-z0-9_-]{11}$/.test(videoId)){watch.hidden=false}setPhase('stop-error','Önceki yayın oturumu açık kaldı. Yayını durdurup yeni yayın başlatın.')}}}
 function syncPrivacy(){if(!active()){const val=getPrivacy();if(['private','unlisted','public'].includes(val))privacy.value=val}}
 function assertCurrent(gen){if(disposed||gen!==generation||stopping)throw Error('Yayın başlatma iptal edildi.')}
 async function progress(gen){
  if(polling||!sessionId||stopping||gen!==generation)return;polling=true;
  try{
   while(sessionId&&!stopping&&!disposed&&gen===generation){
    await pause(5000);if(!sessionId||stopping||disposed||gen!==generation)break;
    let state;try{state=await request('dashStatus',{sessionId})}catch(e){if(e?.status===429){await pause(1500);continue}throw e}if(gen!==generation||stopping)break;
    if(state.lifecycleStatus==='complete'||state.lifecycleStatus==='revoked')throw Error('YouTube yayını sona erdi.');
    if(lastUpload&&Date.now()-lastUpload>20000)throw Error('YouTube’a 20 saniyedir medya gönderilemiyor.');
    if(!started&&state.canStart&&segments>0){await request('dashStart',{sessionId,confirm:true});assertCurrent(gen);started=true;setPhase('starting','YouTube yayınınızı başlatıyor…')}
    if(state.lifecycleStatus==='live')setPhase('live','🔴 YOUTUBE CANLI • '+(state.healthStatus||'Görüntü gönderiliyor')+' · '+segments+' parça');
    else if(!started)setPhase('buffering','YouTube sinyali bekleniyor · '+segments+' parça · '+(state.streamStatus||'Hazırlanıyor'));
    if(!started&&lastUpload&&Date.now()-lastUpload<20000&&segments>75)throw Error('YouTube sinyali 2 dakika içinde onaylamadı. Kanal ayarlarını kontrol edin.');
   }
  }catch(e){if(gen===generation&&!stopping&&!disposed)void finish(e.message||'YouTube yayın durumu okunamadı.')}
  finally{polling=false}
 }
 async function finish(message='Yayın durduruldu.'){
  if(stopPromise)return stopPromise;
  stopping=true;const old=++generation,session=sessionId;setPhase('stopping','Yayın durduruluyor…');
  const task=(async()=>{
   const enc=encoder;encoder=null;try{await enc?.stop()}catch{}try{await audio?.close()}catch{}audio=null;
   if(session){try{let result;for(let i=0;i<5;i++){result=await request('dashStop',{sessionId:session});if(result.ok===true&&result.status!=='stopping')break;if(i<4)await pause(3500)}if(result?.ok!==true||result.status==='stopping')throw Error('YouTube yayını hâlâ sonlandırıyor.');}catch(e){if(!disposed&&old===generation){stopping=false;setPhase('stop-error','Görüntü gönderimi durdu ancak YouTube kapanışı doğrulanamadı. '+(e.message||'')+' Durdur’a tekrar basın.');}return}}
   sessionId='';started=false;segments=0;lastUpload=0;stopping=false;
   if(!disposed&&old===generation)setPhase('idle',message);
  })();
  stopPromise=task;try{await task}finally{stopPromise=null}
 }
 async function begin(){
  if(active()||disposed||!connected||!channel.value)return;
  if(!isProgramReady?.()){status.textContent='Önce kamera görüntüsünü aç veya bir kamera rejide seç. Reklam provası kapalı olmalıdır.';return}
  const name=title.value.trim();if(!name){status.textContent='Yayın başlığını yazın.';return}
  selectedPrivacy=privacy.value;
  if(selectedPrivacy==='public'&&!windowRef.confirm('Bu yayın herkese açık olacaktır. Canlı yayını başlatmak istediğinize emin misiniz?'))return;
  const gen=++generation;segments=0;started=false;lastUpload=0;watch.hidden=true;setPhase('preparing','Yayın kodlayıcısı hazırlanıyor…');
  try{
   audio=openCastAudio(doc);const media=await loadCastEncoder();assertCurrent(gen);await audio.ready();assertCurrent(gen);
   const prepared=await request('dashPrepare',{channelId:channel.value,title:name,privacy:selectedPrivacy,confirm:true,...DASH_FORMAT});
   if(typeof prepared.sessionId!=='string'||!prepared.sessionId)throw Error('YouTube yayın oturumu oluşturulamadı.');
   if(gen!==generation||disposed||stopping){try{await request('dashStop',{sessionId:prepared.sessionId})}catch{}return}
   sessionId=prepared.sessionId;videoId=prepared.broadcastId||'';
   if(/^[A-Za-z0-9_-]{11}$/.test(videoId)){watch.hidden=false}
   if(!isProgramReady?.())throw Error('Kamera görüntüsü yok. Yayın iptal edildi.');
   setPhase('buffering','YouTube’a ilk görüntü gönderiliyor…');lastUpload=Date.now();
   const thisSession=sessionId;
   encoder=await createCastLiveEncoder({doc,media,audio,getCanvas:getProgramCanvas,getAudioTrack:getProgramAudioTrack,
    upload:body=>{if(gen!==generation||disposed||stopping)throw Object.assign(Error('Yayın durduruldu.'),{permanent:true});return request('dashUpload',{sessionId:thisSession,...body})},
    onSegment:s=>{segments=s.number;lastUpload=Date.now();if(gen===generation&&!stopping)status.textContent=(phase==='live'?'🔴 YOUTUBE CANLI':'YouTube’a aktarılıyor')+' · '+segments+' parça'},
    onError:e=>{if(gen===generation&&!stopping)void finish(e.message||'Yayın kodlayıcısı durdu.')}
   });
   if(gen!==generation||disposed||stopping){await encoder.stop();encoder=null;return}
   void progress(gen);
  }catch(e){if(gen===generation&&!stopping)await finish(e.message||'Yayın başlatılamadı.')}
 }
 channel.addEventListener('change',()=>setPhase(phase));start.addEventListener('click',()=>void begin());stop.addEventListener('click',()=>void finish());
 const hidden=()=>{if(doc.hidden&&active())void finish('Reji arka plana geçtiği için yayın güvenli şekilde durduruldu.')};
 doc.addEventListener('visibilitychange',hidden);
 function dispose(){if(disposed)return;disposed=true;doc.removeEventListener('visibilitychange',hidden);if(active())void finish()}
 setPhase('idle');
 return {element,setConnection,syncPrivacy,isActive:active,canReconnect:()=>phase==='stop-error',dispose,stop:finish};
}
