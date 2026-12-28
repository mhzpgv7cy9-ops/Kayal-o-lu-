(function(){
 const splash=document.getElementById('club-splash'),video=document.getElementById('club-intro-video');
 if(!splash)return;
 // Cold installed-app launches open the public homepage even when Safari
 // retained an ordinary tab hash from the last visit. Explicit notification,
 // match-detail and QR/stamp links must retain their target.
 const installed=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const hash=location.hash,ordinary=/^#(?:home|admin|matches|news|standings|players|tv|fans|sponsors|membership|messages|polls|magazine|store|archive|travel|academy|install|instagram|kayai)$/.test(hash);
 if(installed&&ordinary&&!new URLSearchParams(location.search).has('notice'))history.replaceState(null,'','/'+location.search);
 const slow=!!navigator.connection?.saveData||/^(?:slow-2g|2g|3g)$/.test(navigator.connection?.effectiveType||'');
 const start=performance.now(),reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches||slow;
 const direct=new URLSearchParams(location.search).has('notice')||location.hash.startsWith('#notifications');
 let done=false,playing=false,ready=false;
 const close=(skip=false)=>{
  if(done)return;done=true;video?.pause();splash.classList.add(skip?'is-skipped':'is-ready');
 };
 const finish=()=>{
  if(done)return;ready=true;
  if(reduced){close();return}
  // Let a started clip finish, but do not block entry while media is loading.
  if(!playing)setTimeout(()=>{if(!playing)close()},Math.max(0,1050-(performance.now()-start)));
 };
 window.KSSplash={finish};
 if(direct||slow){close(true);return}
 if(video&&!reduced){
  video.muted=true;video.defaultMuted=true;video.playsInline=true;
  video.addEventListener('playing',()=>{if(done){video.pause();return}playing=true;splash.classList.add('has-video')},{once:true});
  video.addEventListener('ended',()=>close(),{once:true});
  video.addEventListener('error',()=>{playing=false;if(ready)finish()},{once:true});
  video.src='/splash/tribun-intro.mp4';
  const play=video.play();if(play?.catch)play.catch(()=>{if(done)return;playing=false;if(ready)finish()});
 }
 // Skip on a tap, initial deep link, warm restoration, or when the user leaves.
 splash.addEventListener('click',()=>close(true));
 window.addEventListener('pageshow',e=>{if(e.persisted)close(true)});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')close(true)});
 setTimeout(()=>close(),3370);
})();
