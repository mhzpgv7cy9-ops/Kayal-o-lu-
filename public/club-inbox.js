// Private inbox views. Content exists only in the currently rendered UI; no
// localStorage, public feed, background polling, broadcast or automatic reply.
const fmt=value=>Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'';
export function createInboxRequest(fetcher=globalThis.fetch?.bind(globalThis),scope='fan'){
 return async({action,id,subject,text}={})=>{
  const body=action?{scope,action,...(id?{id}:{}),...(subject!==undefined?{subject}:{}),...(text!==undefined?{text}:{})}:null;
  const url=body?'/api/messages':'/api/messages?scope='+scope+(id?'&id='+encodeURIComponent(id):'');
  let r,j;try{r=await fetcher(url,{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});j=await r.json()}catch{throw Error('Mesaj kutusuna ulaşılamıyor. Daha sonra yeniden deneyin.')}
  if(!r.ok)throw Error(typeof j.error==='string'?j.error:'Mesaj işlemi başarısız.');return j
 }
}
function inputField(E,label,tag,placeholder,max){
 const input=E(tag,'club-inbox-input');if(tag==='input')input.type='text';else input.rows=4;
 input.placeholder=placeholder;input.maxLength=max;input.required=true;input.setAttribute('aria-label',label);
 return {input,node:E('label','club-inbox-label',label,input)}
}
function view({E,button,member,onMembership,toast=()=>{},onUnread=()=>{},fetcher=globalThis.fetch?.bind(globalThis)},scope){
 const admin=scope==='admin';
 const root=E('section','card club-inbox',E('h2','',admin?'Taraftar mesaj kutusu':'Kulübe mesaj gönder'),E('p','meta','Yalnızca taraftar hesabı ve yetkili kulüp yönetimi görüşmeleri okuyabilir. Yanıtlar kulüp yönetimi tarafından yazılır; otomatik yanıt yoktur. Son işlemden sonra 90 gün saklanır.'));
 if(!admin&&!member){root.append(E('p','meta','Mesaj göndermek ve yanıt almak için taraftar hesabınıza giriş yapın.'),button('Taraftar üyeliği',()=>onMembership?.()));return root}
 const request=createInboxRequest(fetcher,scope),list=E('div','club-inbox-list',E('p','meta','Mesajlar yükleniyor…')),detail=E('div','club-inbox-detail'),error=E('p','meta club-inbox-error','');
 let selected='',listTicket=0,detailTicket=0,busy=false;
 const visible=()=>root.isConnected!==false;
 function showError(e){if(!visible())return;error.textContent=e.message||'Mesaj işlemi başarısız.';toast(error.textContent)}
 function showThread(t){
  if(!visible())return;selected=t.id;
  const entries=E('div','club-inbox-conversation',...t.messages.map(m=>E('article','club-inbox-message '+(m.role==='club'?'club-reply':'fan-reply'),E('strong','meta',m.role==='club'?'Kulüp yönetimi':'Taraftar'),E('p','',m.text),E('span','meta',fmt(m.created)))));
  const reply=inputField(E,'Yanıt','textarea','Mesajınızı yazın…',1500);
  const send=button('Yanıt gönder',async()=>{if(busy||!visible())return;if(reply.input.value.trim().length<3){showError(Error('Yanıt en az 3 karakter olmalı.'));return}busy=true;send.disabled=true;try{const j=await request({action:'reply',id:t.id,text:reply.input.value});if(visible()&&selected===t.id){showThread(j.thread);reply.input.value=''}await refreshList();if(visible())toast('Mesajınız kaydedildi.')}catch(e){showError(e)}finally{busy=false;send.disabled=false}});
  const close=admin&&t.status==='open'?button('Görüşmeyi kapat',async()=>{if(busy||!visible()||typeof globalThis.confirm==='function'&&!globalThis.confirm('Bu görüşmeyi kapatmak istiyor musunuz?'))return;busy=true;close.disabled=true;try{const j=await request({action:'close',id:t.id});if(visible()&&selected===t.id)showThread(j.thread);await refreshList();if(visible())toast('Görüşme kapatıldı.')}catch(e){showError(e)}finally{busy=false;close.disabled=false}},'outline'):null;
  detail.replaceChildren(...[E('div','section-top',E('h3','',t.subject),E('span','meta',t.status==='closed'?'Kapalı':'Açık')),admin?E('p','meta',t.alias):null,entries,...(t.status==='open'?[reply.node,send,close]:[E('p','meta','Görüşme kapatıldı.')])].filter(Boolean));
 }
 async function open(id){
  if(!visible())return;const ticket=++detailTicket;selected=id;detail.replaceChildren(E('p','meta','Mesaj açılıyor…'));
  try{const j=await request({id});if(!visible()||ticket!==detailTicket||selected!==id)return;showThread(j.thread);
   if(visible()&&j.thread.unread>0){const r=await request({action:'read',id});if(visible()&&ticket===detailTicket&&selected===id)showThread(r.thread);await refreshList();}
  }catch(e){if(ticket===detailTicket)showError(e)}
 }
 async function refreshList(){
  if(!visible())return;const ticket=++listTicket;
  try{
   const j=await request();if(!visible()||ticket!==listTicket)return;
   if(!admin)onUnread(Number.isInteger(j.unreadCount)?j.unreadCount:0);
   const rows=Array.isArray(j.threads)?j.threads:[];
   list.replaceChildren(E('p','meta',j.unreadCount+' okunmamış mesaj'),...(rows.length?rows.map(t=>{
    const label=[t.subject,t.status==='closed'?'Kapalı':'Açık',admin?t.alias:'',fmt(t.updated),t.unread?t.unread+' okunmamış':''].filter(Boolean).join(' • ');
    return button(label,()=>open(t.id),'outline club-inbox-thread'+(t.unread?' unread':''))
   }):[E('p','meta','Henüz görüşme yok.')]));
  }catch(e){if(ticket===listTicket)showError(e)}
 }
 const refresh=button('Mesajları yenile',async()=>{await refreshList();if(visible()&&selected)await open(selected)},'outline');
 if(!admin){
  const subject=inputField(E,'Konu','input','Kısa bir konu',80),text=inputField(E,'Mesaj','textarea','Kulübe iletmek istediğiniz mesaj',1500);
  const submit=button('Mesaj gönder',async()=>{if(busy||!visible())return;if(subject.input.value.trim().length<3||text.input.value.trim().length<3){showError(Error('Konu ve mesaj en az 3 karakter olmalı.'));return}busy=true;submit.disabled=true;
   try{const j=await request({action:'new',subject:subject.input.value,text:text.input.value});if(visible()){subject.input.value='';text.input.value='';showThread(j.thread)}await refreshList();if(visible())toast('Mesajınız kulüp mesaj kutusuna gönderildi.')}
   catch(e){showError(e)}finally{busy=false;submit.disabled=false}});
  root.append(E('section','club-inbox-compose',E('h3','','Yeni görüşme'),E('p','meta','Kimlik numarası, telefon, e-posta, ödeme bilgisi veya bağlantı paylaşmayın.'),subject.node,text.node,submit));
 }
 root.append(error,refresh,list,detail);
 // Load only on entry, never poll or cache private messages.
 queueMicrotask(()=>{if(root.isConnected!==false)void refreshList()});
 return root
}
export function clubInboxView(options){return view(options,'fan')}
export function adminInboxView(options){return view(options,'admin')}
