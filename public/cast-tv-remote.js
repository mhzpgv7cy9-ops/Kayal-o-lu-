// Companion controller: opt-in from the publishing tab, admin on both ends.
// Never starts/stops YouTube, camera, microphone or the audio encoder.
export const TV_REMOTE_POLL_MS=12000;
export function tvRemoteCode(cryptoApi=globalThis.crypto){
 return Array.from(cryptoApi.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
}
export function remoteNextDecision(command,state,now=Date.now()){
 return command?.action==='next'&&/^[a-f0-9]{32}$/.test(command.id||'')&&command.expiresAt>now&&state?.ready&&command.currentKey===state.current?.key;
}
export function createTvRemotePanel(doc,{api,getState,next,cryptoApi=globalThis.crypto,clock=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n};
 const button=(text,fn)=>{const b=el('button',text);b.className='outline';b.type='button';b.addEventListener('click',fn);return b};
 const root=el('section');root.className='cast-section';
 const status=el('p','Uzaktan kumanda kapalı.');status.className='meta';status.setAttribute('role','status');
 const codeField=el('input');codeField.readOnly=true;codeField.setAttribute('aria-label','Bu TV yayıncısının özel kumanda kodu');codeField.hidden=true;
 const hostHint=el('p','Yayıncıda bir kez aç, özel kodu diğer yönetici cihazına ver. Program değişir; YouTube bağlantısı ve ses ayarları değişmez.');hostHint.className='meta';
 let host='',generation=0,hostTimer=null,hostBusy=false,ack=null,applied=new Set(),disposed=false;
 let controller='',controllerGeneration=0,controllerTimer=null,controllerBusy=false,controllerSending=false,lastView=null,requestedId='';
 const hostStart=button('Uzaktan TV kumandasını aç',()=>{if(disposed||host)return;if(!getState()){status.textContent='Önce 24 saatlik TV programını başlat.';return}try{host=tvRemoteCode(cryptoApi)}catch{status.textContent='Bu cihaz güvenli kod üretemiyor.';return}generation++;ack=null;applied=new Set();codeField.hidden=false;codeField.value=host;hostStart.disabled=true;hostClose.disabled=false;hostCopy.disabled=false;status.textContent='TV kumandası açılıyor…';void pulse()});
 const hostClose=button('Uzaktan kumandayı kapat',()=>stopHost());
 const hostCopy=button('Kodu kopyala',async()=>{try{await doc.defaultView.navigator.clipboard.writeText(host);status.textContent='Kumanda kodu kopyalandı.'}catch{codeField.select();status.textContent='Kodu seçip kopyalayın.'}});
 hostClose.disabled=hostCopy.disabled=true;
 function stopHost(){const code=host;host='';generation++;clearTimer(hostTimer);hostTimer=null;hostBusy=false;codeField.value='';codeField.hidden=true;hostStart.disabled=false;hostClose.disabled=hostCopy.disabled=true;status.textContent='Uzaktan kumanda kapalı; yayın devam eder.';if(code)void api('tvRemoteClose',{code}).catch(()=>{})}
 async function pulse(){
  if(disposed||!host||hostBusy)return;
  const state=getState();if(!state){stopHost();return}
  const code=host,g= generation;hostBusy=true;let immediate=false;
  try{
   const reply=await api('tvRemotePulse',{code,...state,ack});
   if(disposed||g!==generation||code!==host)return;
   status.textContent='Kumanda bağlı · '+(reply.live?'YAYINDA':'PROVA')+' · '+reply.current.title;
   const cmd=reply.command;
   if(cmd&&!applied.has(cmd.id)){
    applied.add(cmd.id);if(applied.size>64)applied.delete(applied.values().next().value);
    const ok=remoteNextDecision(cmd,getState(),clock())&&next()===true;
    ack={id:cmd.id,status:ok?'applied':'stale'};immediate=true;
    status.textContent=ok?'Uzaktan sonraki program komutu uygulandı.':'Program zaten değişmiş; eski komut uygulanmadı.';
   }else if(!cmd)ack=null;
  }catch(e){if(g===generation)status.textContent=e.status===401?'Yönetici oturumu sona erdi; yayın etkilenmedi.':'Kumanda bağlantısı geçici olarak yok; yayın devam eder.'}
  finally{if(g===generation){hostBusy=false;if(host&&!disposed)hostTimer=setTimer(()=>void pulse(),immediate?300:TV_REMOTE_POLL_MS)}}
 }
 const srcCode=el('input');srcCode.type='text';srcCode.autocomplete='off';srcCode.spellcheck=false;srcCode.placeholder='TV kumanda kodu';srcCode.setAttribute('aria-label','Yayıncıdan alınan TV kumanda kodu');
 const remoteStatus=el('p','Bir kodla yayıncıya bağlan.');remoteStatus.className='meta';remoteStatus.setAttribute('role','status');
 const remoteCurrent=el('p');remoteCurrent.className='meta';
 const remoteConnect=button('TV kumandasına bağlan',()=>{const code=srcCode.value.trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(code)){remoteStatus.textContent='32 haneli özel TV kodunu gir.';return}disconnectController();controller=code;srcCode.disabled=true;remoteConnect.disabled=true;remoteDisconnect.disabled=false;remoteStatus.textContent='Bağlanıyor…';void readController()});
 const remoteDisconnect=button('Kumanda bağlantısını kes',()=>disconnectController());
 const remoteNext=button('Sıradaki TV programına geç',async()=>{
  if(!controller||!lastView?.ready||lastView.pending||requestedId||controllerSending)return;
  const c=controller,g=controllerGeneration;controllerSending=true;remoteNext.disabled=true;
  try{const reply=await api('tvRemoteNext',{code:c,currentKey:lastView.current.key});if(g!==controllerGeneration)return;requestedId=reply.id;remoteStatus.textContent='Geçiş komutu gönderildi; yayıncı onayı bekleniyor.';clearTimer(controllerTimer);controllerTimer=setTimer(()=>void readController(),800)}
  catch(e){if(g===controllerGeneration){remoteStatus.textContent=e.message||'Komut gönderilemedi.';clearTimer(controllerTimer);controllerTimer=setTimer(()=>void readController(),1000)}}finally{if(g===controllerGeneration)controllerSending=false}
 });remoteNext.disabled=remoteDisconnect.disabled=true;
 function disconnectController(){controller='';controllerGeneration++;clearTimer(controllerTimer);controllerTimer=null;controllerBusy=false;controllerSending=false;lastView=null;requestedId='';srcCode.disabled=false;remoteConnect.disabled=false;remoteDisconnect.disabled=true;remoteNext.disabled=true;remoteCurrent.textContent='';remoteStatus.textContent='Bir kodla yayıncıya bağlan.'}
 async function readController(){
  if(!controller||controllerBusy||disposed)return;
  const c=controller,g=controllerGeneration;controllerBusy=true;
  try{
   const v=await api('tvRemoteStatus',{code:c});if(g!==controllerGeneration||disposed)return;
   lastView=v;
   if(requestedId&&v.lastAck?.id===requestedId){remoteStatus.textContent=v.lastAck.status==='applied'?'Geçiş komutu yayıncıda uygulandı.':'Program değişti; eski komut uygulanmadı.';requestedId=''}
   else if(requestedId&&!v.pending){remoteStatus.textContent='Komut artık beklemiyor; güncel programı kontrol et.';requestedId=''}
   else if(!requestedId)remoteStatus.textContent=v.pending?'Yayıncı geçiş komutunu bekliyor.':'Bağlı · '+(v.live?'YAYINDA':'PROVA');
   remoteCurrent.textContent='Şimdi: '+v.current.title+' | Sırada: '+(v.next||'Arşiv hazırlanıyor');
   remoteNext.disabled=!v.ready||v.pending||!!requestedId||controllerSending;
  }catch(e){if(g===controllerGeneration){lastView=null;remoteNext.disabled=true;remoteStatus.textContent=e.message||'TV kumandası bağlantısı yok.'}}
  finally{if(g===controllerGeneration){controllerBusy=false;if(controller&&!disposed)controllerTimer=setTimer(()=>void readController(),requestedId?3000:TV_REMOTE_POLL_MS)}}
 }
 const localNext=button('Bu cihazda sonraki TV programı',()=>{if(!getState()?.ready||!next())status.textContent='TV programı veya sıradaki içerik henüz hazır değil.';else status.textContent='Sonraki TV programına geçiliyor; yayın bağlantısı korunuyor.'});
 root.append(el('h3','UZAKTAN TV PROGRAM KUMANDASI'),hostHint,hostStart,codeField,hostCopy,hostClose,status,localNext,el('h3','BAŞKA CİHAZDAN KONTROL'),srcCode,remoteConnect,remoteDisconnect,remoteCurrent,remoteStatus,remoteNext);
 return {element:root,stopHost,dispose(){disposed=true;stopHost();disconnectController()}};
}
