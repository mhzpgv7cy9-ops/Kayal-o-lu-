(async()=>{
const status=document.getElementById('connection');
try{
 const response=await fetch('/api/cast-youtube?action=status',{method:'POST',credentials:'same-origin',cache:'no-store',referrerPolicy:'origin',headers:{'Content-Type':'application/json'},body:'{}'});
 const data=await response.json();
 if(!response.ok)status.textContent=data.error||'Bağlantı doğrulanamadı.';
 else if(data.connected){status.textContent='Google bağlantısı başarılı: '+data.channels.map(c=>c.title).join(', ')+'. Yönetim paneline dönülüyor…';setTimeout(()=>window.location.replace('/#admin'),1800);}
 else status.textContent=data.message||'Google bağlantısı tamamlanmadı. Yönetim paneline dönüp tekrar dene.';
}catch{status.textContent='Bağlantı durumu kontrol edilemedi. Yönetim paneline dönüp yeniden dene.'}
})();
