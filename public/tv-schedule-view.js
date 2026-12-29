import {programmeAt,TV_LIBRARY,TV_PROGRAM_SOURCES} from './tv-program-library.js?v=224';
import {EDITION,PROGRAMS,HEADLINES,clockSlot,scheduledCard} from './tv-schedule.js?v=224';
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
 const watch=el('button','outline','▶ Akhisar grubu sesli haber bültenini izle'),programmeWatch=el('button','outline','▶ 24 saatlik programı izle'),pause=el('button','outline','Altyazıyı duraklat'),video=el('video','tv24-video'),programmeStatus=el('p','tv24-edition'),programmeCredits=el('a','tv24-program-source','Program kaynakları ve lisansları');
 video.controls=true;video.playsInline=true;video.preload='none';video.hidden=true;video.setAttribute('aria-label','Kayalıoğluspor TV video programı');programmeStatus.hidden=true;programmeCredits.href=TV_PROGRAM_SOURCES;programmeCredits.target='_blank';programmeCredits.rel='noopener noreferrer';
 let videoMode='',programKey='',seekTo=0;
 function showScreen(){videoMode='';programKey='';video.pause();video.removeAttribute('src');video.load();video.hidden=true;screen.hidden=false;programmeStatus.hidden=true;watch.textContent='▶ Akhisar grubu sesli haber bültenini izle';programmeWatch.textContent='▶ 24 saatlik programı izle'}
 function showVideo(mode){videoMode=mode;video.hidden=false;screen.hidden=true;programmeStatus.hidden=false;watch.textContent=mode==='news'?'Bilgi ekranına dön':'▶ Akhisar grubu sesli haber bültenini izle';programmeWatch.textContent=mode==='schedule'?'■ Programı durdur':'▶ 24 saatlik programı izle'}
 function playScheduled(){if(videoMode!=='schedule')return;const p=programmeAt();if(p.key===programKey)return;programKey=p.key;seekTo=p.offset;programmeStatus.textContent=p.title+' · '+p.edition+' · TEKRAR | Sırada: '+p.next;video.src=p.url;video.play()?.catch(()=>{if(videoMode==='schedule')programmeStatus.textContent+=' · Oynatmak için video üzerindeki ▶ düğmesine dokunun.'})}
 watch.addEventListener('click',()=>{if(videoMode==='news'){showScreen();return}showVideo('news');programKey='';programmeStatus.textContent='29 Aralık 2026 • Akhisar grubu sesli haber bülteni';video.src='/media/cast-news-bulletin.mp4';video.play()?.catch(()=>{})});
 programmeWatch.addEventListener('click',()=>{if(videoMode==='schedule'){showScreen();return}showVideo('schedule');programKey='';playScheduled()});
 video.addEventListener('loadedmetadata',()=>{if(videoMode==='schedule'&&Number.isFinite(video.duration))try{video.currentTime=Math.min(Math.max(0,video.duration-.15),seekTo)}catch{}});
 video.addEventListener('ended',()=>{if(videoMode==='news')showScreen();else if(videoMode==='schedule')playScheduled()});
 video.addEventListener('error',()=>{if(videoMode==='schedule')programmeStatus.textContent='Video yüklenemedi; sıradaki programa otomatik geçilecek. İzlemek için internet bağlantınızı kontrol edin.'});
  pause.addEventListener('click',()=>{const p=track.classList.toggle('paused');pause.textContent=p?'Altyazıyı sürdür':'Altyazıyı duraklat';pause.setAttribute('aria-pressed',String(p))});
 const details=el('details','tv24-programs');details.append(el('summary','','24 saatlik yayın planı'));const list=el('ol','');for(const [i,title] of PROGRAMS.entries())list.append(el('li','',String(i).padStart(2,'0')+'.00  '+title));details.append(list);const archive=el('details','tv24-programs');archive.append(el('summary','','Hazır video programları (24)'));const archiveList=el('ol','');for(const item of Object.values(TV_LIBRARY)){const row=el('li',''),a=el('a','',item.title+' · '+Math.floor(item.duration/60)+':'+String(item.duration%60).padStart(2,'0'));a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';row.append(a);archiveList.append(row)}archive.append(archiveList);
 bar.append(logo,mode,clock);content.append(group,heading,body,source);screen.append(cover,content);timing.append(now,next);shell.append(bar,screen,video,programmeStatus,news,timing,el('p','tv24-edition','Haber derlemesi: '+EDITION+' • 24 farklı program • Arşiv/tekrar içerikleri. Her saat ilgili program önceliklidir.'),programmeWatch,watch,pause,programmeCredits,details,archive);
 let last=null,slot=-1;
 function refresh(){
  playScheduled();const time=clockSlot();clock.textContent=[time.hour,time.minute,time.second].map(v=>String(v).padStart(2,'0')).join(':')+' TSİ';if(slot!==time.hour){slot=time.hour;now.textContent='Yayın planı: '+time.title;next.textContent='Sırada: '+time.next;[...list.children].forEach((n,i)=>n.classList.toggle('current',i===slot))}
  const card=scheduledCard();if(card===last)return;last=card;group.textContent=card.group.toLocaleUpperCase('tr-TR');heading.textContent=card.title;body.textContent=card.body;source.textContent=card.source;source.href=card.url;if(card.image){cover.src=card.image;cover.hidden=false}else{cover.removeAttribute('src');cover.hidden=true}
 }
 refresh();let mounted=false;const timer=setInterval(()=>{if(shell.isConnected){mounted=true;refresh()}else if(mounted){clearInterval(timer);video.pause()}else{clearInterval(timer)}},1000);
 return shell;
}
