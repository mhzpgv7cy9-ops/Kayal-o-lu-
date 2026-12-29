// A small, independent entry point for camera-only phones. Does not load app.js,
// splash assets, news, AI, membership, or the notification subsystem.
const doc=document,root=doc.getElementById('camera-root'),welcome=doc.getElementById('camera-welcome'),status=doc.getElementById('camera-status'),form=doc.getElementById('camera-login'),retry=doc.getElementById('camera-retry');
let busy=false;
async function request(action,body){
 const response=await fetch('/api/club?action='+encodeURIComponent(action),{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Bağlantı kurulamadı.');return data
}
async function enter(){
 status.textContent='Kamera ekranı açılıyor…';
 const {broadcastStudioView}=await import('./broadcast-studio.js?v=217');
 const params=new URLSearchParams(location.hash.slice(1)),room=params.get('room'),slot=params.get('slot');const initialPairing=/^[a-f0-9]{32}$/i.test(room||'')&&/^[1-4]$/.test(slot||'')?room+':'+slot:'';
 if(!navigator.mediaDevices||typeof navigator.mediaDevices.getUserMedia!=='function')throw Error('Kamera erişimi bulunamadı. Safari ile HTTPS adresini açın.');
 root.replaceChildren(broadcastStudioView({document:doc,cameraOnly:true,initialPairing,matches:[],onExit:()=>location.replace('/camera.html')}));
}
async function check(){
 if(busy)return;busy=true;form.hidden=true;retry.hidden=true;status.textContent='Bağlantı kontrol ediliyor…';
 try{const result=await request('session');if(result.authenticated)await enter();else{status.textContent='Ek kamera için yönetici oturumunu aç.';form.hidden=false}}
 catch(e){status.textContent=e.message||'Bağlantı kurulamadı.';retry.hidden=false}
 finally{busy=false}
}
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;busy=true;const input=form.querySelector('input'),button=form.querySelector('button');button.disabled=true;
 try{status.textContent='Giriş yapılıyor…';await request('login',{password:input.value});input.value='';form.hidden=true;await enter()}
 catch(e){status.textContent=e.message||'Giriş başarısız.';form.hidden=false;retry.hidden=false}
 finally{busy=false;button.disabled=false}
});
retry.addEventListener('click',check);void check();
