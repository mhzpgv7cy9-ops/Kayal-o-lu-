import {CAST_LEAGUE_SNAPSHOT} from './cast-league-snapshot.js?v=212';
export const CAST_MAGAZINE_INTERVAL=10000;
export const defaultMagazineData=CAST_LEAGUE_SNAPSHOT;
export const scoreSize=v=>Math.min(140,Math.max(65,Number(v)||100));
export const scoreOpacity=v=>Math.min(90,Math.max(45,Number(v)||70));
export function presentationMode({running,phase,scene,magazine=true,score=true}){
 const playing=running===true,chosen=['ready','half','end'].includes(scene)?scene:phase,waiting=['ready','half','end'].includes(chosen),panel=magazine&&!playing&&waiting&&scene!=='lineup';
 return {panel,score:score&&playing&&!panel,phase:waiting?chosen:'ready'};
}
const title=g=>(g.league===5?'SÜPER AMATÖR':'1. AMATÖR')+' · '+g.name.toLocaleUpperCase('tr-TR');
export function magazinePages(data=defaultMagazineData){
 const pages=[];
 for(const g of data?.groups||[]){
  const league=title(g);
  for(let i=0;i<g.standings.length;i+=9)pages.push({league,kind:'PUAN DURUMU',rows:g.standings.slice(i,i+9).map(r=>[r.rank+'  '+r.team,String(r.played),String(r.gd),String(r.points)]),date:g.standingsAt});
  const results=[g.previous,g.fixture].filter(Boolean).flatMap(f=>f.matches.filter(m=>m.status==='Oynandı').map(m=>({...m,week:f.week})));
  const fixtures=[g.fixture,g.next].filter(Boolean).flatMap(f=>f.matches.filter(m=>m.status!=='Oynandı').map(m=>({...m,week:f.week})));
  for(const [kind,matches] of [['MAÇ SONUÇLARI',results],['HAFTALIK FİKSTÜR',fixtures]]){
   if(!matches.length){pages.push({league,kind,rows:[],date:g.fixture.fixtureAt});continue}
   for(let i=0;i<matches.length;i+=4)pages.push({league,kind,rows:matches.slice(i,i+4).map(m=>[m.home,m.away,kind==='MAÇ SONUÇLARI'?m.score:(m.date.slice(8,10)+'.'+m.date.slice(5,7)+' '+m.time),m.week+'. hafta'+(kind==='HAFTALIK FİKSTÜR'?' · '+m.status:'')]),date:g.fixture.fixtureAt});
  }
 }
 return pages;
}
export function magazinePage(pages,startedAt,now=Date.now()){return pages.length?pages[Math.floor(Math.max(0,now-startedAt)/CAST_MAGAZINE_INTERVAL)%pages.length]:null}
const istanbul=new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const turkeyClock=now=>istanbul.format(new Date(now));
function label(ctx,str,x,y,size,color='#fff',align='left',w=1000){ctx.font='800 '+size+'px system-ui,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(str??''),x,y,w)}
function box(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
export function contained(ctx,img,x,y,w,h){const iw=img?.naturalWidth||img?.videoWidth||img?.width,ih=img?.naturalHeight||img?.videoHeight||img?.height;if(!iw||!ih)return;const f=Math.min(w/iw,h/ih);ctx.drawImage(img,x+(w-iw*f)/2,y+(h-ih*f)/2,iw*f,ih*f)}
export function drawMagazineClock(ctx,now=Date.now()){box(ctx,1090,672,190,48,'#141820');label(ctx,turkeyClock(now),1167,696,28,'#fff','center',100);label(ctx,'TSİ',1250,696,16,'#ffce27','right',42)}
export const sponsorPanelColor=name=>String(name||'').normalize('NFC').toLocaleLowerCase('tr-TR').replace(/[^a-z0-9]/g,'').includes('turbonet')?'#390761':'#f7f5ef';
// Two data cards change every six seconds with a short motion reveal.  The
// figures are sourced from the same official league snapshot as the sidebar.
const STATS_INTERVAL=6000,statsCache=new WeakMap();
export function magazineStats(pages){
 if(!Array.isArray(pages)||!pages.length)return [];
 if(statsCache.has(pages))return statsCache.get(pages);
 const cards=[],seen=new Set();
 for(const p of pages){
  for(const r of p.rows||[]){
   let card;
   const date=p.date?.slice(0,10)||'';
   if(p.kind==='PUAN DURUMU')card={league:p.league,tag:'PUAN',name:r[0],metric:r[3]+' P',detail:r[1]+' O  /  '+(Number(r[2])>0?'+':'')+r[2]+' AV',tone:Number(r[2])>0?'#76e5ac':Number(r[2])<0?'#ff8e9b':'#fff',date};
   else if(p.kind==='MAÇ SONUÇLARI')card={league:p.league,tag:'SONUÇ',name:r[0]+' – '+r[1],metric:r[2],detail:r[3],tone:'#ffce28',date};
   else if(p.kind==='HAFTALIK FİKSTÜR')card={league:p.league,tag:'FİKSTÜR',name:r[0]+' – '+r[1],metric:r[2],detail:r[3],tone:'#ffce28',date};
   if(card){const key=[card.league,card.tag,card.name,card.metric,card.detail].join('|');if(!seen.has(key)){seen.add(key);cards.push(card)}}
  }
 }
 statsCache.set(pages,cards);return cards;
}
const fallbackStats=magazinePages();
export function drawMagazineStats(ctx,pages,startedAt,now=Date.now()){
 const cards=magazineStats(pages?.length?pages:fallbackStats),elapsed=Math.max(0,now-startedAt),slot=Math.floor(elapsed/STATS_INTERVAL),fade=Math.min(1,(elapsed%STATS_INTERVAL)/350);
 box(ctx,0,615,1280,57,'#101722');box(ctx,0,615,190,57,'#7e142c');box(ctx,0,615,5,57,'#ffce28');
 label(ctx,'SPOR VERİLERİ',15,634,20,'#ffda66','left',166);label(ctx,'MANİSA ASKF',15,654,13,'#fff','left',166);
 if(!cards.length){label(ctx,'Doğrulanmış veri bekleniyor',210,643,19);return}
 for(let i=0;i<2;i++){
  const c=cards[(2*slot+i)%cards.length],x=190+i*545;
  box(ctx,x+2,617,541,53,i%2?'#1a2533':'#18212f');box(ctx,x+2,617,3,53,c.tone);
  // Reveal only the text, leaving the band and the encoder canvas stable.
  ctx.save();ctx.globalAlpha=.65+.35*fade;
  label(ctx,c.tag+' · '+c.league+(c.date?' · '+c.date.slice(8,10)+'.'+c.date.slice(5,7):''),x+13,629,13,'#d4deec','left',363);
  label(ctx,c.name,x+13,651,18,'#fff','left',350);
  label(ctx,c.metric,x+528,633,21,c.tone,'right',155);
  label(ctx,c.detail,x+528,655,13,'#e0e7ef','right',155);ctx.restore();
 }
}
export function drawMagazine(ctx,{video,logo,sponsor,sponsorName='',showcase=null,bulletin=null,match,phase,page,now=Date.now(),startedAt=now,caption='',title='',showLogo=true,test=false,news=false,overlay=false,tvStats=false,pages=[]}={}){
 const left=900,right=380;
 // Programme transitions are not camera failures. Keep the league cards and
 // crawl alive, and use the transparent TV mark rather than a camera warning.
 const programmeTransition=tvStats&&!bulletin?.media&&!(video?.readyState>=2)&&!overlay;
 if(!overlay){box(ctx,0,0,1280,720,'#151820');box(ctx,0,30,left,585,'#101216');if(!bulletin?.media){if(video?.readyState>=2)contained(ctx,video,0,30,left,585);else if(programmeTransition){if(showLogo&&!showcase?.media&&!sponsor){ctx.save();ctx.globalAlpha=.72;contained(ctx,logo,310,172,280,280);ctx.restore()}}else label(ctx,'KAMERA BEKLENİYOR',450,295,28,'#d7dae2','center')}}box(ctx,0,0,left,30,'#171f2b');box(ctx,0,0,left,4,'#ffce28');
 // Reference layout: sponsor occupies the large left picture area. Keep a
 // visible border of live camera around the acknowledgement, and never crop.
 if(bulletin?.media){
  // Full-width TV plate, with a compact title/logo strip above the video.
  // Preserve the complete original frame (including source/licence captions).
  // Never draw a second decoded video behind the programme, or stretch/crop it.
  box(ctx,0,30,left,585,'#101216');
  box(ctx,0,4,left,66,'#171f2b');box(ctx,0,67,left,3,'#a71935');
  if(showLogo)contained(ctx,logo,11,7,80,58);
  const programme=String(bulletin.name||'Haber bülteni').replace(/^KAYALIOĞLUSPOR TV\s*[·|–-]\s*/i,'');
  label(ctx,programme,showLogo?101:16,37,20,'#fff','left',showLogo?783:870);
  contained(ctx,bulletin.media,0,70,left,545);
 }
 else if(showcase?.media){box(ctx,26,108,848,465,'rgba(16,18,25,.82)');const color=showcase.kind==='video'?'#171821':sponsorPanelColor(showcase.name);box(ctx,32,114,836,453,color);const caption=showcase.rehearsal?'REKLAM PROVASI · YAYIN YOK':showcase.kind==='video'?'KULÜP TANITIMI':'YAYIN SPONSORUMUZ';label(ctx,caption,450,142,18,color==='#f7f5ef'?'#7c152c':'#fff','center',800);contained(ctx,showcase.media,56,162,788,388);}
 else if(sponsor){box(ctx,26,108,848,465,'rgba(16,18,25,.82)');const color=sponsorPanelColor(sponsorName);box(ctx,32,114,836,453,color);label(ctx,'YAYIN SPONSORUMUZ',450,142,18,color==='#390761'?'#fff':'#7c152c','center',800);contained(ctx,sponsor,56,162,788,388);}
 if(showLogo&&!bulletin?.media&&(!programmeTransition||showcase?.media||sponsor))contained(ctx,logo,14,38,89,80);
 if(test)label(ctx,'DENEME · YAYIN YOK',880,15,15,'#ffda66','right',260);
 box(ctx,left,0,right,615,'#77132a');box(ctx,left,0,right,8,'#ffcf28');
 box(ctx,left+9,15,right-18,58,'#a31a35');label(ctx,page?.league||'MANİSA AMATÖR',left+20,43,22,'#ffdc55','left',right-40);
 box(ctx,left+9,78,right-18,40,'#221a24');label(ctx,page?.kind||'LİG BİLGİLERİ',left+20,98,20,'#fff','left',right-40);
 const elapsed=Math.max(0,now-startedAt)%CAST_MAGAZINE_INTERVAL;
 ctx.save();ctx.globalAlpha=Math.min(1,.25+elapsed/400);
 if(page?.kind==='PUAN DURUMU'){label(ctx,'TAKIM',left+20,135,15,'#ffda55','left',211);for(const [i,h] of ['O','AV','P'].entries())label(ctx,h,left+252+i*43,135,15,'#ffda55','center',37);
  (page.rows||[]).forEach((r,i)=>{const y=150+i*38;box(ctx,left+9,y,right-18,36,i%2?'#491829':'#5a1c32');label(ctx,r[0],left+18,y+18,18,'#fff','left',224);for(let j=1;j<4;j++)label(ctx,r[j],left+252+(j-1)*43,y+18,18,j===3?'#ffdc55':'#fff','center',37)});
 }else if(page?.rows?.length){page.rows.forEach((r,i)=>{const y=127+i*94;box(ctx,left+9,y,right-18,90,i%2?'#491829':'#5a1c32');label(ctx,r[0],left+18,y+20,18,'#fff','left',230);label(ctx,r[1],left+18,y+47,18,'#fff','left',230);label(ctx,r[2],left+right-19,y+34,19,'#ffdc55','right',111);label(ctx,r[3],left+18,y+70,14,'#e7d6da','left',320)})}
 else label(ctx,'Yayımlanmış kayıt yok',left+190,235,18,'#fff','center',340);
 ctx.restore();
 const dt=page?.date?.slice(0,10)||'';
 box(ctx,left+9,514,right-18,91,'#251b26');label(ctx,'2026–2027 SEZONU',left+20,536,18,'#fff','left',right-40);
 label(ctx,'KAYNAK: MANİSA ASKF'+(dt?' · '+dt.split('-').reverse().join('.'):'') ,left+20,569,14,'#ffdf8a','left',right-40);label(ctx,'10 SANİYEDE BİR YENİ EKRAN',left+20,591,12,'#e7d6da','left',right-40);
 if(tvStats||bulletin?.media)drawMagazineStats(ctx,pages,startedAt,now);else{
 box(ctx,0,615,255,57,'#ffcc28');box(ctx,255,615,1025,57,'#25252d');
 const phaseCaption=phase==='half'?'DEVRE ARASI':phase==='end'?'MAÇ SONU':caption||'BİRAZDAN';
 label(ctx,phaseCaption,127,643,29,'#471225','center',245);
 const score=phase==='ready'?' – ':('  '+(match?.homeScore??'–')+' : '+(match?.awayScore??'–')+'  ');
 label(ctx,title?(phase==='ready'?title:title+score):(match?.home||'Ev sahibi')+score+(match?.away||'Deplasman'),275,643,30,'#fff','left',985);}
 box(ctx,0,672,1090,48,'#ffcc28');if(!news){contained(ctx,logo,12,677,90,38);label(ctx,'MANİSA AMATÖR FUTBOLU',122,696,20,'#4b1725','left',940)}
 drawMagazineClock(ctx,now);
}
