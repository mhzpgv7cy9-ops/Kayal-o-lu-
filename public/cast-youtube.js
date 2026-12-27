import {createCastLiveControl} from './cast-live-control.js?v=160';
// Google chooses and authenticates the YouTube channel. The app never asks for
// a Google password, stores an OAuth token, or sends a stream key to a room.
const STUDIO='https://studio.youtube.com/';
const CONSOLE='https://console.cloud.google.com/apis/credentials';
const API_ENABLE='https://console.cloud.google.com/apis/library/youtube.googleapis.com';
const GOOGLE_PERMISSIONS='https://myaccount.google.com/permissions';
const make=(doc,tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
export function castYouTubeAuthUrl(value){try{const u=new URL(value);return u.origin==='https://accounts.google.com'&&u.pathname==='/o/oauth2/v2/auth'&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function createCastYouTubeControl(doc=globalThis.document,{fetchImpl=globalThis.fetch,origin=globalThis.location?.origin||'',windowRef=doc.defaultView||globalThis.window,getProgramCanvas,getProgramAudioTrack,isProgramReady,getPrivacy,onLiveStatus=()=>{}}={}){
 const root=make(doc,'section','broadcast-operator cast-youtube');
 const title=make(doc,'h3','','YOUTUBE HESABI');
 const status=make(doc,'p','broadcast-status','YouTube bağlantısı kontrol ediliyor…');status.setAttribute('role','status');
 const note=make(doc,'p','broadcast-note','Google hesabınla YouTube kanalını bağla. Ardından reji görüntüsü, grafikler ve sesi doğrudan gönderebilirsin. Yayın yalnızca başlatma düğmesine bastığında açılır.');
 const help=make(doc,'div','cast-youtube-help');help.hidden=true;
 const setup=make(doc,'p','broadcast-note','Kurulum gerekli: Google Cloud’da YouTube Data API v3 etkinleştirilir, OAuth Web uygulaması oluşturulur ve üretim yönlendirme adresi tanımlanır. Yönetici, OAuth istemci kimliğini ve sırrını Vercel sunucu ayarlarına ekler.');
 function link(label,href){const a=make(doc,'a','outline',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a}
 help.append(setup,link('Google Cloud OAuth kurulumu',CONSOLE),link('YouTube Data API v3 etkinleştir',API_ENABLE));
 const redirect=make(doc,'p','broadcast-note','Yönlendirme adresi: '+origin+'/api/cast-youtube');help.append(redirect);
 const envNote=make(doc,'p','broadcast-note','Sunucu değişkenleri: GOOGLE_YOUTUBE_CLIENT_ID, GOOGLE_YOUTUBE_CLIENT_SECRET, GOOGLE_YOUTUBE_REDIRECT_URI. Gizli istemci sırrını burada veya sohbette paylaşmayın.');help.append(envNote);
 const actions=make(doc,'div','broadcast-actions');
 const btn=(label,fn)=>{const b=make(doc,'button','outline',label);b.type='button';b.addEventListener('click',fn);actions.append(b);return b};
 const connect=btn('Google ile YouTube hesabına bağlan',()=>void start());
 const reload=btn('Bağlantıyı yenile',()=>void refresh(true));
 const disconnect=btn('Bağlantıyı kaldır',()=>void clearConnection());
 const authLink=link('Google hesabında izin ver', '#');authLink.hidden=true;
 const studio=link('YouTube Studio’yu aç',STUDIO);
 const permissions=link('Google izinlerini yönet',GOOGLE_PERMISSIONS);const dataPolicy=link('YouTube veri ve gizlilik bildirimi',origin+'/youtube-privacy.html');
 const channel=make(doc,'p','broadcast-note','');const streamRow=make(doc,'div','broadcast-grid');streamRow.hidden=true;
 const selectLabel=make(doc,'label','field','Mevcut yayın anahtarı');const select=make(doc,'select','');selectLabel.append(select);
 const keyButton=make(doc,'button','outline','Yayın anahtarını kopyala');keyButton.type='button';keyButton.disabled=true;
 const address=make(doc,'p','broadcast-note','');address.hidden=true;
 const secretBox=make(doc,'section','broadcast-operator');secretBox.hidden=true;
 const secretLabel=make(doc,'label','field','Yayın anahtarı · yalnızca bu cihaz');const secret=make(doc,'input','');secret.type='password';secret.readOnly=true;secret.autocomplete='off';secret.spellcheck=false;secretLabel.append(secret);
 const secretActions=make(doc,'div','broadcast-actions');
 const reveal=make(doc,'button','outline','Göster / gizle');reveal.type='button';
 const copyFallback=make(doc,'button','outline','Kopyala');copyFallback.type='button';
 const dismiss=make(doc,'button','outline','Temizle');dismiss.type='button';
 secretActions.append(reveal,copyFallback,dismiss);secretBox.append(secretLabel,secretActions,make(doc,'p','broadcast-note','Anahtar 30 saniye sonra bu ekrandan silinir. Paylaşmayın; yalnızca kodlayıcınıza yapıştırın.'));
 streamRow.append(selectLabel,keyButton);
 root.append(title,status,note,dataPolicy,actions,authLink,channel,help,streamRow,address,secretBox,studio,permissions);
 const direct=getProgramCanvas?createCastLiveControl(doc,{request,getProgramCanvas,getProgramAudioTrack,isProgramReady,getPrivacy,windowRef,onLiveStatus:p=>{onLiveStatus(p);Promise.resolve().then(()=>{if(!disposed)updateButtons()})}}):null;
 if(direct)root.insertBefore(direct.element,streamRow);
 let connected=false,configured=false,busy=false,generation=0,streamLoaded=false,clearTimer=null,disposed=false;
 function clearSecret(){clearTimeout(clearTimer);clearTimer=null;secret.value='';secret.type='password';secretBox.hidden=true;address.textContent='';address.hidden=true}
 function updateButtons(){const live=!!direct?.isActive();connect.disabled=busy||!configured||(live&&!direct.canReconnect());reload.disabled=busy||(live&&!direct.canReconnect());disconnect.disabled=busy||!connected||live;keyButton.disabled=busy||!connected||!select.value||live;select.disabled=busy||!connected||live;streamRow.hidden=!connected;help.hidden=configured}
 function busyState(v){busy=v;root.setAttribute('aria-busy',String(v));updateButtons()}
 async function request(action,body={}){
  const controller=typeof AbortController==='function'?new AbortController():null;const timeout=setTimeout(()=>controller?.abort(),action==='dashPrepare'?70000:action==='dashUpload'?14000:35000);let response;try{response=await fetchImpl('/api/cast-youtube?action='+encodeURIComponent(action),{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',keepalive:action==='dashStop',signal:controller?.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch{throw Error('YouTube sunucusundan yanıt alınamadı.')}finally{clearTimeout(timeout)}
  let data;try{data=await response.json()}catch{throw Error('YouTube bağlantısı yanıt vermedi.')}
  if(!response.ok)throw Object.assign(Error(typeof data.error==='string'?data.error:'YouTube isteği tamamlanamadı.'),{status:response.status,permanent:response.status>=400&&response.status<500&&response.status!==408&&response.status!==429});
  return data
 }
 function setStatus(text){status.textContent=text}
 function resetStreams(){select.replaceChildren();streamLoaded=false;updateButtons()}
 function option(v,label){const o=make(doc,'option','',label);o.value=v;return o}
 async function loadStreams(gen,channels){
  const data=await request('streams');if(disposed||gen!==generation)return false;
  const names=new Map(channels.map(c=>[c.id,c.title]));
  select.replaceChildren(option('','Yayın anahtarını seçin'));
  for(const row of data.streams||[]){if(typeof row.id!=='string'||!names.has(row.channelId))continue;select.append(option(row.id,(names.size>1?names.get(row.channelId)+' · ':'')+row.title))}
  streamLoaded=true;
  if(select.options.length<=1)setStatus('Kanal bağlı; mevcut yeniden kullanılabilir RTMPS anahtarı bulunamadı. YouTube Studio’dan yayın anahtarını hazırlayın.');
  else setStatus((select.options.length-1)+' mevcut RTMPS yayın anahtarı bulundu.'+(data.more?' Diğer anahtarlar için YouTube Studio’yu kullanın.':''));
  updateButtons();return true
 }
 async function refresh(force=false){
  if(disposed||busy||(direct?.isActive()&&!direct.canReconnect()))return false;
  const gen=++generation;busyState(true);clearSecret();
  try{
   const data=await request('status');if(disposed||gen!==generation)return false;
   const wasConnected=connected;configured=!!data.configured;connected=!!data.connected;
   const channels=Array.isArray(data.channels)?data.channels:[];direct?.setConnection(data);
   channel.textContent=connected?'Bağlı YouTube kanalı: '+channels.map(c=>c.title).join(', '):'';
   if(!configured){resetStreams();setStatus('Google OAuth kurulumu gerekli. Kurulum bağlantıları aşağıda.');return false}
   if(!connected){resetStreams();setStatus(data.message||'Google hesabınızı bağlayın.');return false}
   authLink.hidden=true;authLink.href='#';setStatus('YouTube kanalı bağlı.');
   if(force||!wasConnected||!streamLoaded){try{await loadStreams(gen,channels)}catch(e){if(gen===generation&&!disposed){resetStreams();setStatus(e.message||'Kanal bağlı; yayın anahtarları okunamadı.')}}}
   return true
  }catch(e){if(gen===generation&&!disposed){connected=false;direct?.setConnection({connected:false});resetStreams();setStatus(e.message||'YouTube bağlantısı kontrol edilemedi.')}return false}
  finally{if(gen===generation&&!disposed)busyState(false)}
 }
 async function start(){
  if(busy||!configured||disposed)return;
  clearSecret();authLink.hidden=true;
  // Open only after the explicit Google button click. Never navigate the live
  // studio itself; a blocked popup instead presents an exact official link.
  let popup;try{popup=windowRef?.open?.('about:blank','_blank');if(popup)popup.opener=null}catch{}
  const gen=++generation;busyState(true);
  try{
   const data=await request('start'),href=castYouTubeAuthUrl(data.authorizationUrl);
   if(disposed||gen!==generation||!href){try{popup?.close()}catch{}if(!href)throw Error('Google yetkilendirme adresi geçersiz.');return}
   authLink.href=href;authLink.hidden=false;
   try{if(popup&&!popup.closed)popup.location.replace(href)}catch{}
   setStatus('Google hesabınızı seçin ve izin verin. İşlem bitince bu stüdyoya dönüp bağlantıyı yenileyin.');
  }catch(e){try{popup?.close()}catch{}if(gen===generation&&!disposed)setStatus(e.message||'Google bağlantısı açılamadı.')}
  finally{if(gen===generation&&!disposed)busyState(false)}
 }
 async function clearConnection(){
  if(busy||disposed||direct?.isActive())return;const gen=++generation;clearSecret();busyState(true);
  try{await request('disconnect');if(disposed||gen!==generation)return;connected=false;direct?.setConnection({connected:false});channel.textContent='';authLink.hidden=true;authLink.href='#';resetStreams();setStatus('YouTube bağlantısı bu yönetici oturumundan kaldırıldı.')}
  catch(e){if(gen===generation&&!disposed)setStatus(e.message||'Bağlantı kaldırılamadı.')}
  finally{if(gen===generation&&!disposed)busyState(false)}
 }
 async function copyKey(){
  if(busy||!connected||!select.value||disposed)return;
  clearSecret();const gen=++generation,streamId=select.value;busyState(true);
  try{
   const data=await request('key',{streamId});if(disposed||gen!==generation)return;
   if(typeof data.streamKey!=='string'||!data.streamKey||typeof data.ingestionAddress!=='string')throw Error('Yayın anahtarı okunamadı.');
   // Keep no application or persistent state with the key. Clipboard access can
   // require a fresh gesture on Safari; fallback is masked and timed.
   address.textContent='RTMPS sunucu adresi: '+data.ingestionAddress;address.hidden=false;
   try{if(!windowRef?.navigator?.clipboard?.writeText)throw Error('clipboard');await windowRef.navigator.clipboard.writeText(data.streamKey);if(gen!==generation||disposed)return;setStatus('Yayın anahtarı panoya kopyalandı. Yalnızca kodlayıcınıza yapıştırın.');clearTimer=setTimeout(clearSecret,30000)}
   catch{if(gen!==generation||disposed)return;secret.value=data.streamKey;secret.type='password';secretBox.hidden=false;clearTimer=setTimeout(clearSecret,30000);setStatus('Telefon panoya doğrudan erişim vermedi. Maskeli anahtarı buradan kopyalayabilirsiniz.')}
  }catch(e){if(gen===generation&&!disposed)setStatus(e.message||'Yayın anahtarı alınamadı.')}
  finally{if(gen===generation&&!disposed)busyState(false)}
 }
 reveal.addEventListener('click',()=>{if(secret.value)secret.type=secret.type==='password'?'text':'password'});
 copyFallback.addEventListener('click',async()=>{if(!secret.value)return;try{await windowRef.navigator.clipboard.writeText(secret.value);clearSecret();setStatus('Yayın anahtarı panoya kopyalandı.')}catch{secret.type='text';secret.focus();secret.select();setStatus('Anahtarı seçip telefonunuzun Kopyala komutunu kullanın.')}});
 dismiss.addEventListener('click',clearSecret);select.addEventListener('change',()=>{clearSecret();updateButtons()});keyButton.addEventListener('click',()=>void copyKey());
 const focus=()=>{if(!disposed&&root.isConnected&&!busy)void refresh(false)};
 const visibility=()=>{if(doc.hidden)clearSecret();else focus()};
 windowRef?.addEventListener?.('focus',focus);doc.addEventListener?.('visibilitychange',visibility);
 function dispose(){direct?.dispose();disposed=true;generation++;clearSecret();windowRef?.removeEventListener?.('focus',focus);doc.removeEventListener?.('visibilitychange',visibility);authLink.href='#';authLink.hidden=true}
 updateButtons();void refresh(false);
 return {element:root,refresh,dispose,clearSecret,syncPrivacy:()=>direct?.syncPrivacy(),isPublishing:()=>!!direct?.isActive(),stopPublishing:()=>direct?.stop()}
}
