// Local rehearsal only. The browser never receives a YouTube key or sends media.
export function broadcastScore(match,now=Date.now()){
 const score=v=>v===null||v===undefined||v===''?'–':Number.isInteger(Number(v))&&Number(v)>=0?String(v):'–';
 if(!match)return {home:'EV SAHİBİ',away:'DEPLASMAN',score:'–  :  –',time:'MAÇ SEÇİN'};
 const status=match.status==='finished'?'MAÇ SONU':match.status==='scheduled'?'MAÇ ÖNCESİ':String(match.minute||'CANLI');
 return {home:String(match.home||'Ev sahibi'),away:String(match.away||'Deplasman'),score:score(match.homeScore)+'  :  '+score(match.awayScore),time:status};
}
export function localCameraConstraints(quality='720'){
 const high=quality==='1080';return {video:{facingMode:{ideal:'environment'},width:{ideal:high?1920:1280},height:{ideal:high?1080:720},frameRate:{ideal:30,max:30}},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}};
}
export function stopMedia(stream){for(const track of stream?.getTracks?.()||[])track.stop()}
const node=(doc,tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function button(doc,text,act,cls='outline'){const b=node(doc,'button',cls,text);b.type='button';b.addEventListener('click',act);return b}
function label(doc,text,child){const e=node(doc,'label','field',text);e.append(child);return e}
function option(doc,value,text){const o=node(doc,'option','',text);o.value=value;return o}
function naturalImage(url,ImageClass,origin){
 return new Promise(resolve=>{try{const u=new URL(url,origin);if(u.origin!==origin||!['http:','https:'].includes(u.protocol))return resolve(null);const i=new ImageClass();i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src=u.href}catch{resolve(null)}});
}
function contain(ctx,img,x,y,w,h){if(!img)return;const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)return;const ratio=Math.min(w/iw,h/ih);ctx.drawImage(img,x+(w-iw*ratio)/2,y+(h-ih*ratio)/2,iw*ratio,ih*ratio)}
function text(ctx,str,x,y,size,color='#fff',align='left',maxWidth=1000){ctx.font='800 '+size+'px system-ui, sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(str||''),x,y,maxWidth)}
export function drawBroadcastFrame(canvas,{video,match,logo,sponsor,scene='camera',score=true,showSponsor=true,showLogo=true,sponsorName='',test=true}={}){
 const ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height,s=w/1280;ctx.save();ctx.scale(s,s);ctx.fillStyle='#15171a';ctx.fillRect(0,0,1280,720);
 if(scene==='camera'&&video?.readyState>=2&&video.videoWidth&&video.videoHeight){const f=Math.min(1280/video.videoWidth,720/video.videoHeight),vw=video.videoWidth*f,vh=video.videoHeight*f;ctx.drawImage(video,(1280-vw)/2,(720-vh)/2,vw,vh)}
 else{ctx.fillStyle='#631023';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#eec527';ctx.fillRect(0,0,1280,9);ctx.fillRect(0,711,1280,9);contain(ctx,logo,530,104,220,150);text(ctx,scene==='half'?'DEVRE ARASI':scene==='lineup'?'İLK 11':scene==='end'?'MAÇ SONU':'KAMERA ÖNİZLEMESİ',640,310,54,'#ffcd27','center',1100);
  if(scene==='lineup'){const players=String(match?.lineup||'').split('\n').map(v=>v.trim()).filter(Boolean).slice(0,11);if(!players.length)text(ctx,'Onaylı ilk 11 henüz girilmedi',640,385,29,'#fff','center');else players.forEach((v,i)=>text(ctx,v,80+Math.floor(i/6)*630,355+i%6*49,25,'#fff','left',555))}
  else text(ctx,match?match.home+'  –  '+match.away:'Maç seçin',640,385,34,'#fff','center',1120);
 }
 if(score){const v=broadcastScore(match);ctx.fillStyle='#141416';ctx.fillRect(32,28,638,105);ctx.fillStyle='#ad142e';ctx.fillRect(32,28,638,6);ctx.fillStyle='#ffcc26';ctx.fillRect(286,34,180,64);text(ctx,v.home,46,65,24,'#fff','left',230);text(ctx,v.score,376,65,29,'#181818','center',166);text(ctx,v.away,655,65,24,'#fff','right',180);text(ctx,v.time,351,114,21,'#fff','center',600)}
 if(showLogo){ctx.fillStyle='#171717';ctx.fillRect(1030,28,218,76);contain(ctx,logo,1040,36,58,58);text(ctx,'KAYALIOĞLU',1106,54,17,'#ffcd27','left',135);text(ctx,'SPOR TV',1106,80,19,'#fff','left',132)}
 if(showSponsor&&sponsorName){ctx.fillStyle='#fff';ctx.fillRect(926,592,322,90);contain(ctx,sponsor,936,602,156,68);text(ctx,sponsorName,sponsor?1100:1087,638,19,'#83132a',sponsor?'left':'center',sponsor?140:304)}
 if(test){ctx.fillStyle='#611022';ctx.fillRect(32,656,265,30);text(ctx,'DENEME • YAYIN YOK',45,671,19,'#fff')}
 ctx.restore();
}
export function broadcastStudioView({document:doc=globalThis.document,matches=[],getMatches=()=>matches,sponsors=[],media=navigator.mediaDevices,ImageClass=globalThis.Image,origin=location.origin}={}){
 const root=node(doc,'section','card broadcast-studio'),select=node(doc,'select',''),quality=node(doc,'select',''),sponsorSelect=node(doc,'select',''),scene=node(doc,'select','');
 const ordered=[...matches].sort((a,b)=>(a.status==='live'?-1:b.status==='live'?1:a.status==='scheduled'&&b.status!=='scheduled'?-1:b.status==='scheduled'&&a.status!=='scheduled'?1:String(a.date).localeCompare(String(b.date))));
 select.append(option(doc,'','Maç seç'));for(const m of ordered)select.append(option(doc,m.id,m.home+' – '+m.away+' · '+String(m.date||'').slice(0,10)));if(ordered.length)select.value=ordered[0].id;
 for(const [v,t] of [['720','720p / 30 FPS (önerilen)'],['1080','1080p / 30 FPS']])quality.append(option(doc,v,t));
 sponsorSelect.append(option(doc,'','Sponsor yok'));for(const s of sponsors)sponsorSelect.append(option(doc,s.id,s.name));
 for(const [v,t] of [['camera','Kamera'],['lineup','İlk 11'],['half','Devre arası'],['end','Maç sonu']])scene.append(option(doc,v,t));
 const checkbox=(title,on=true)=>{const e=node(doc,'input');e.type='checkbox';e.checked=on;return {e,l:label(doc,title,e)}};
 const score=checkbox('Skor tabelası'),logoToggle=checkbox('TV logosu'),sponsorToggle=checkbox('Sponsor logosu');const video=node(doc,'video','broadcast-source');video.muted=true;video.playsInline=true;video.setAttribute('playsinline','');video.setAttribute('aria-hidden','true');
 const canvas=node(doc,'canvas','broadcast-canvas');canvas.width=1280;canvas.height=720;canvas.setAttribute('aria-label','Canlı yayın prova görüntüsü');let stream=null,active=true,request=0,logo=null,sponsor=null,sponsorName='',animation=0,loaded=false;
 const msg=node(doc,'p','broadcast-status','DENEME MODU • YouTube’a görüntü gönderilmez.');msg.setAttribute('role','status');
 const start=button(doc,'Kamera ve mikrofonu aç',async()=>{if(!media?.getUserMedia){msg.textContent='Kamera erişimi bu tarayıcıda kullanılamıyor.';return}const token=++request;start.disabled=true;try{const incoming=await media.getUserMedia(localCameraConstraints(quality.value));if(!active||token!==request){stopMedia(incoming);return}stream=incoming;video.srcObject=stream;await video.play();if(!active||token!==request)return;const v=stream.getVideoTracks()[0]?.getSettings?.()||{};msg.textContent='Kamera açık · '+(v.width||'')+'×'+(v.height||'')+' · mikrofon '+(stream.getAudioTracks().length?'bağlı':'yok')+' · yalnızca bu cihazda.';stop.disabled=false;quality.disabled=true}catch(e){stopMedia(stream);stream=null;video.srcObject=null;msg.textContent='Kamera / mikrofon açılamadı. Telefon izinlerini ve tarayıcıyı kontrol edin.';start.disabled=false;stop.disabled=true}});
 const stop=button(doc,'Kamerayı kapat',()=>closeCamera());stop.disabled=true;
 function closeCamera(){++request;stopMedia(stream);stream=null;video.srcObject=null;quality.disabled=false;start.disabled=false;stop.disabled=true;msg.textContent='Deneme modu · kamera ve mikrofon kapalı.'}
 function cleanup(){if(!active)return;active=false;closeCamera();cancelAnimationFrame(animation);observer.disconnect();doc.removeEventListener('visibilitychange',visibility);globalThis.removeEventListener?.('pagehide',cleanup)}
 function visibility(){if(doc.hidden)closeCamera()}
 const observer=new MutationObserver(()=>{if(loaded&&!root.isConnected)cleanup()});observer.observe(doc.body,{childList:true,subtree:true});doc.addEventListener('visibilitychange',visibility);globalThis.addEventListener?.('pagehide',cleanup);
 async function setSponsor(){const s=sponsors.find(v=>v.id===sponsorSelect.value);sponsorName=s?.name||'';sponsor=null;if(s?.image){const id=s.id,im=await naturalImage(s.image,ImageClass,origin);if(id===sponsorSelect.value)sponsor=im}}
 sponsorSelect.addEventListener('change',setSponsor);naturalImage('/media/ks-tv-nav-logo.webp',ImageClass,origin).then(i=>{logo=i});
 function draw(){if(root.isConnected)loaded=true;if(!active)return;const m=getMatches().find(x=>x.id===select.value)||matches.find(x=>x.id===select.value);drawBroadcastFrame(canvas,{video,match:m,logo,sponsor,scene:scene.value,score:score.e.checked,showLogo:logoToggle.e.checked,showSponsor:sponsorToggle.e.checked,sponsorName});animation=requestAnimationFrame(draw)}
 root.append(node(doc,'h2','','Kayalıoğluspor TV • Yayın Stüdyosu'),node(doc,'p','broadcast-note','Bu ilk aşama interaktif prova ekranıdır. Gerçek yayın için iPhone yayın motorunun imzalı uygulaması gerekir; burada yayın anahtarı istenmez.'),canvas,video,msg,node(doc,'div','broadcast-grid'),node(doc,'div','broadcast-actions'));
 root.querySelector('.broadcast-grid').append(label(doc,'Karşılaşma',select),label(doc,'Kamera kalitesi',quality),label(doc,'Yayın sahnesi',scene),label(doc,'Sponsor',sponsorSelect),score.l,logoToggle.l,sponsorToggle.l);
 root.querySelector('.broadcast-actions').append(start,stop);
 root.append(node(doc,'p','meta','Skor mevcut kulüp maç kaydından alınır. Bu prova maç skorunu değiştirmez. Sponsorlar yalnızca mevcut kulüp kayıtlarından seçilir.'));requestAnimationFrame(draw);return root;
}
