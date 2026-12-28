(async()=>{
const status=document.getElementById('connection');
if(location.hash==='#connected'){history.replaceState(null,'',location.pathname);status.textContent='Google bağlantısı tamamlandı. Asıl KayalıCast ekranına dönün; kanal otomatik olarak görünür. Bu sekmeyi kapatabilirsiniz.';return}
try{
 const response=await fetch('/api/cast-youtube?action=status',{method:'POST',credentials:'same-origin',cache:'no-store',referrerPolicy:'origin',headers:{'Content-Type':'application/json'},body:'{}'});
 const data=await response.json();
 if(!response.ok)status.textContent=data.error||'Bağlantı doğrulanamadı.';
 else if(data.connected){status.textContent='Google bağlantısı başarılı: '+data.channels.map(c=>c.title).join(', ')+'. Yönetim paneline dönülüyor…';let popup=false;try{popup=sessionStorage.getItem('ks-youtube-auth-popup')==='1';sessionStorage.removeItem('ks-youtube-auth-popup')}catch{}if(popup){status.textContent='Google bağlantısı başarılı. KayalıCast yayın ekranına dönün; mevcut kamera sekmesi korunuyor.';setTimeout(()=>window.close(),600)}else setTimeout(()=>window.location.replace('/#admin'),1800);}
 else status.textContent=data.message||'Google bağlantısı tamamlanmadı. Yönetim paneline dönüp tekrar dene.';
}catch{status.textContent='Bağlantı durumu kontrol edilemedi. Yönetim paneline dönüp yeniden dene.'}
})();
