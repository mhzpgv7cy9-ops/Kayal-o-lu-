(function(){
 const splash=document.getElementById('club-splash'),video=document.getElementById('club-intro-video');
 if(!splash)return;
 const start=performance.now(),reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
 if(direct){close(true);return}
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
