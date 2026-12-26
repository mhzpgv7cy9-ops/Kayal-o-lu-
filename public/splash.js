(function(){
 const splash=document.getElementById('club-splash');
 if(!splash)return;
 const start=performance.now(),reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const direct=new URLSearchParams(location.search).has('notice')||location.hash.startsWith('#notifications');
 let finished=false;
 const finish=()=>{if(finished)return;finished=true;const delay=direct||reduced?0:Math.max(0,630-(performance.now()-start));setTimeout(()=>splash.classList.add('is-ready'),delay)};
 if(direct){splash.classList.add('is-skipped');finished=true}
 window.KSSplash={finish};
 // Never obstruct offline or failed launches: CSS additionally fails open without JS.
 setTimeout(finish,1900);
 window.addEventListener('pageshow',e=>{if(e.persisted){splash.classList.add('is-skipped');finished=true}});
})();
