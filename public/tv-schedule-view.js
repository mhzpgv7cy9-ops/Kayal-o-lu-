import {EDITION,PROGRAMS,HEADLINES,clockSlot,scheduledCard} from './tv-schedule.js?v=221';
import {CAST_NEWS_LOGO} from './cast-news.js?v=212';
export function tvScheduleView(doc=document){
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
 const shell=el('section','card tv24-shell'),bar=el('div','tv24-bar'),logo=el('img','tv24-logo');logo.src=CAST_NEWS_LOGO;logo.alt='Kayalıoğluspor TV';
 const mode=el('span','tv24-mode','24 SAAT • SPOR BİLGİ YAYINI'),clock=el('time','tv24-clock'),screen=el('div','tv24-screen'),cover=el('img','tv24-cover');cover.alt='Kulüp arşiv fotoğrafı';cover.hidden=true;
 const content=el('div','tv24-content'),group=el('div','tv24-group'),heading=el('h2','tv24-title'),body=el('p','tv24-body'),source=el('a','tv24-source');source.target='_blank';source.rel='noopener noreferrer';
 const timing=el('div','tv24-timing'),now=el('strong',''),next=el('span','');
 const news=el('div','tv24-news'),label=el('strong','tv24-news-label','HABER'),viewport=el('div','tv24-crawl'),track=el('div','tv24-track');
 for(let repeat=0;repeat<2;repeat++){const cycle=el('div','tv24-cycle');if(repeat)cycle.setAttribute('aria-hidden','true');for(const line of HEADLINES){let text=el('span','',line),im=el('img','');im.src=CAST_NEWS_LOGO;im.alt='';cycle.append(text,im)}track.append(cycle)}
 viewport.append(track);news.append(label,viewport);
 const watch=el('button','outline','▶ Akhisar grubu sesli haber bültenini izle'),pause=el('button','outline','Altyazıyı duraklat'),video=el('video','tv24-video');video.controls=true;video.playsInline=true;video.preload='none';video.hidden=true;video.setAttribute('aria-label','29 Aralık Akhisar grubu haber bülteni');video.src='/media/cast-news-bulletin.mp4';
 watch.addEventListener('click',()=>{video.hidden=!video.hidden;screen.hidden=!video.hidden;watch.textContent=video.hidden?'▶ Akhisar grubu sesli haber bültenini izle':'Bilgi ekranına dön';if(video.hidden)video.pause();else video.play()?.catch(()=>{})});video.addEventListener('ended',()=>{video.hidden=true;screen.hidden=false;watch.textContent='▶ Akhisar grubu sesli haber bültenini izle'});
 pause.addEventListener('click',()=>{const p=track.classList.toggle('paused');pause.textContent=p?'Altyazıyı sürdür':'Altyazıyı duraklat';pause.setAttribute('aria-pressed',String(p))});
 const details=el('details','tv24-programs');details.append(el('summary','','24 saatlik yayın planı'));const list=el('ol','');for(const [i,title] of PROGRAMS.entries())list.append(el('li','',String(i).padStart(2,'0')+'.00  '+title));details.append(list);
 bar.append(logo,mode,clock);content.append(group,heading,body,source);screen.append(cover,content);timing.append(now,next);shell.append(bar,screen,video,news,timing,el('p','tv24-edition','Haber derlemesi: '+EDITION+' • Arşiv/tekrar içerikleri. Program başlıkları yayın planıdır; mevcut bilgi ekranı döner.'),watch,pause,details);
 let last=null,slot=-1;
 function refresh(){
  const time=clockSlot();clock.textContent=[time.hour,time.minute,time.second].map(v=>String(v).padStart(2,'0')).join(':')+' TSİ';if(slot!==time.hour){slot=time.hour;now.textContent='Yayın planı: '+time.title;next.textContent='Sırada: '+time.next;[...list.children].forEach((n,i)=>n.classList.toggle('current',i===slot))}
  const card=scheduledCard();if(card===last)return;last=card;group.textContent=card.group.toLocaleUpperCase('tr-TR');heading.textContent=card.title;body.textContent=card.body;source.textContent=card.source;source.href=card.url;if(card.image){cover.src=card.image;cover.hidden=false}else{cover.removeAttribute('src');cover.hidden=true}
 }
 refresh();let mounted=false;const timer=setInterval(()=>{if(shell.isConnected){mounted=true;refresh()}else if(mounted){clearInterval(timer);video.pause()}else{clearInterval(timer)}},1000);
 return shell;
}
