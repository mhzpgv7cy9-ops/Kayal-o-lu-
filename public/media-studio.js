import {editPhoto} from './photo-editor.js';
// Admin-only, local graphics export. No server calls, uploads, match changes or social posting.
export const STUDIO_FORMATS=Object.freeze({'4:5':[1080,1350],'16:9':[1920,1080],'9:16':[1080,1920]});
export const STUDIO_TYPES=Object.freeze({prematch:'MAÇA DOĞRU',matchday:'MAÇ GÜNÜ',lineup:'İLK 11',half:'İLK YARI SONU',final:'MAÇ SONU',goal:'GOL!'});
const CRESTS=new Set(['/club-logo.png','/crests/akhisar1922.png','/crests/golmarmara.png','/crests/karabulut.png','/crests/karakurt.png','/crests/kirkagac-altay.png','/crests/turgutalp.png']);
const MAX_IMAGE_BYTES=15_000_000;
const text=(v,max=300)=>typeof v==='string'?v.trim().slice(0,max):'';
const compact=s=>text(s,200).replace(/\s+/g,' ');
const clubKey=s=>String(s??'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'').replace(/(?:spor)?(?:kulubu)?$/,'');
export function studioCrestPath(path){return typeof path==='string'&&CRESTS.has(path)?path:''}
export function studioMinute(value){
 const s=String(value??'').trim().replace(/[′']/g,'');if(!/^\d{1,3}(?:\+\d{1,2})?$/.test(s))return '';
 const [n,extra]=s.split('+').map(Number);
 if(n>150||extra>30||(extra!==undefined&&![45,90,105,120].includes(n)))return '';
 return extra===undefined?String(n):n+'+'+extra;
}
export function studioScore(value){
 if(typeof value==='number')return Number.isInteger(value)&&value>=0&&value<=99?value:null;
 if(typeof value==='string'&&/^\d{1,2}$/.test(value.trim()))return Number(value.trim());
 return null;
}
function scorePair(home,away){const h=studioScore(home),a=studioScore(away);return h===null||a===null?null:[h,a]}
function sameScore(a,b){return Boolean(a&&b&&a[0]===b[0]&&a[1]===b[1])}
function preciseLineup(value,{exact=11,max=11}={}){
 const all=text(value,4000).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const seenNames=new Set(),numbers=new Set();let complete=(exact===null?all.length>=1&&all.length<=max:all.length===exact);
 for(const row of all){
  const m=/^(?:(\d{1,2})[ .)–-]+)?([\p{L}][\p{L} .’'\-]+)$/u.exec(row);
  if(!m||m[2].trim().split(/\s+/).length<2||row.length>76){complete=false;continue}
  const name=clubKey(m[2]);if(seenNames.has(name)||(m[1]&&numbers.has(Number(m[1]))))complete=false;
  seenNames.add(name);if(m[1])numbers.add(Number(m[1]));
 }
 return {rows:all.slice(0,max),complete,count:all.length,names:seenNames,numbers};
}
export function studioGoal(match){
 // Only explicit stored goal events. The final score or current clock never identifies a scorer.
 const goals=[];
 for(const line of String(match?.events||'').split('\n')){
  const parts=line.split(' • ').map(s=>s.trim());
  const ix=parts.findIndex(s=>s==='Gol'||s==='Gol iptal edildi');
  if(ix<0||!parts[ix+1])continue;
  const side=['home','away'].find(k=>clubKey(match[k])===clubKey(parts[ix+1]));if(!side)continue;
  if(parts[ix]==='Gol iptal edildi'){for(let j=goals.length-1;j>=0;j--)if(goals[j].side===side){goals.splice(j,1);break}continue}
  const minute=ix>0?studioMinute(parts[ix-1]):'';
  goals.push({side,team:match[side],player:compact(parts[ix+2]),minute});
 }
 return goals.at(-1)||null;
}
function matchDate(value){
 const raw=text(value,40);if(!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?$/.test(raw))return '';
 const [day,time]=raw.split('T');const date=new Date(day+'T12:00:00Z');
 if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==day)return '';
 const result=new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric',weekday:'long',timeZone:'UTC'}).format(date);
 if(!time||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return time?'':result;
 return result+' · '+time;
}
function venueLabel(v){const s=compact(v);return /^(Kayalıoğlu|Kayalioglu) Sahası$/i.test(s)?'Kayalıoğlu Stadı':s}
export function studioDefaultFields(match,kind){
 const half=match?.status==='live'&&/^(İY|IY|HT|DEVRE ARASI)$/i.test(String(match.minute||'').trim());
 const goal=studioGoal(match);
 const lastEvent=String(match?.events||'').split('\n').filter(Boolean).at(-1)||'',lastWasGoal=lastEvent.split(' • ').some(x=>x.trim()==='Gol');
 const scores=(kind==='half'&&half)||(kind==='final'&&match?.status==='finished')||(kind==='goal'&&match?.status==='live'&&goal&&lastWasGoal)?scorePair(match?.homeScore,match?.awayScore):null;
 return {homeScore:scores?String(scores[0]):'',awayScore:scores?String(scores[1]):'',lineup:kind==='lineup'?text(match?.lineup,4000):'',substitutes:kind==='lineup'?text(match?.substitutes,4000):'',lineupScope:'first',goalPlayer:kind==='goal'?(goal?.player||''):'',goalMinute:kind==='goal'?(goal?.minute||''):'',goalSide:kind==='goal'?(goal?.side||''):''};
}
export function buildStudioSpec(match,kind,format,fields={}){
 if(!match||!compact(match.home)||!compact(match.away)||!Object.hasOwn(STUDIO_TYPES,kind)||!Object.hasOwn(STUDIO_FORMATS,format))throw Error('Geçerli maç, tasarım ve oran seçin.');
 const defaults=studioDefaultFields(match,kind),value={...defaults,...fields},reasons=[];
 const date=matchDate(match.date),venue=venueLabel(match.venue),competition=compact(match.competition);
 const planned=Boolean(match.officialPlanned||/planlanan|teyit/i.test(String(match.minute||'')));
 const recorded=scorePair(defaults.homeScore,defaults.awayScore);
 const score=scorePair(value.homeScore,value.awayScore);
 const lineupScope=['first','full','bench'].includes(value.lineupScope)?value.lineupScope:'first';
 const lineup=preciseLineup(value.lineup),baseLineup=preciseLineup(defaults.lineup),bench=preciseLineup(value.substitutes,{exact:null,max:16}),baseBench=preciseLineup(defaults.substitutes,{exact:null,max:16});
 if(kind==='lineup'&&lineupScope==='full'&&bench.count>12)throw Error('12’den fazla yedek var. Yedekler için ayrı görsel seçerek isimlerin kesilmesini önleyin.');
 if(kind==='lineup'&&lineupScope==='bench'&&bench.count>16)throw Error('16’dan fazla yedek tek görsele sığmaz; kayıt listesini kontrol edin.');
 const goal=studioGoal(match),goalSide=['home','away'].includes(value.goalSide)?value.goalSide:'',goalMinute=studioMinute(value.goalMinute),goalPlayer=compact(value.goalPlayer);
 if(kind==='matchday'||kind==='prematch'){
  if(!date)reasons.push('Maç tarihi bulunmuyor.');
  if(date&&!/T\d{2}:\d{2}$/.test(String(match.date||'')))reasons.push('Maç saati bulunmuyor.');
  if(!venue)reasons.push('Stadyum bilgisi bulunmuyor.');
  if(planned)reasons.push('Maç programı planlanan bilgi; resmî teyit bekleniyor.');
 }
 if(kind==='lineup'){
  if(lineupScope!=='bench'){
   if(!lineup.complete)reasons.push('İlk 11, 11 ayrı geçerli isim içermeli.');
   else if(!baseLineup.complete||lineup.rows.join('\n')!==baseLineup.rows.join('\n'))reasons.push('Elle girilen kadro uygulamadaki kayıtla aynı değil.');
  }
  if(lineupScope!=='first'){
   if(!bench.complete)reasons.push('Yedek kadro bilgisi eksik veya geçersiz.');
   else if(!baseBench.complete||bench.rows.join('\n')!==baseBench.rows.join('\n'))reasons.push('Elle girilen yedek kadro uygulamadaki kayıtla aynı değil.');
  }
  if(lineupScope==='full'&&([...lineup.names].some(name=>bench.names.has(name))||[...lineup.numbers].some(number=>bench.numbers.has(number))))reasons.push('İlk 11 ile yedek listesinde tekrarlanan isim veya numara var.');
 }
 if(kind==='half'||kind==='final'){
  if(!score)reasons.push('Skor bilgisi eksik.');
  else if(!sameScore(recorded,score))reasons.push(kind==='half'?'Devre arası skoru kayıtlarda bu şekilde doğrulanmamış.':'Maç sonu skoru kayıtlarda bu şekilde doğrulanmamış.');
 }
 if(kind==='goal'){
  if(!goalSide||!goalMinute||!goalPlayer)reasons.push('Gol takımı, dakikası veya futbolcu adı eksik.');
  if(!goal||goal.side!==goalSide||goal.minute!==goalMinute||goal.player!==goalPlayer)reasons.push('Gol bilgileri kayıtla eşleşmiyor.');
  if((String(value.homeScore??'').trim()||String(value.awayScore??'').trim())&&!score)reasons.push('Girilen skorun iki tarafı da tamamlanmalı.');
  if(score&&!sameScore(recorded,score))reasons.push('Gol anına ait skor doğrulanmamış.');
 }
 const dimensions=STUDIO_FORMATS[format];
 return {kind,format,width:dimensions[0],height:dimensions[1],title:kind==='lineup'&&lineupScope==='bench'?'YEDEKLER':kind==='lineup'&&lineupScope==='full'?'MAÇ KADROSU':STUDIO_TYPES[kind],home:compact(match.home),away:compact(match.away),date,venue,competition,planned,score:kind==='matchday'||kind==='prematch'||kind==='lineup'?null:score,lineup:kind==='lineup'&&lineupScope!=='bench'?lineup.rows:[],substitutes:kind==='lineup'&&lineupScope!=='first'?bench.rows:[],lineupScope,goalSide,goalMinute,goalPlayer,draft:reasons.length>0,reasons};
}
export function containBox(iw,ih,x,y,w,h){if(!(iw>0&&ih>0&&w>0&&h>0))return null;const f=Math.min(w/iw,h/ih);return {x:x+(w-iw*f)/2,y:y+(h-ih*f)/2,w:iw*f,h:ih*f}}

function box(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
function rule(ctx,x,y,w,color='#ffcd27'){box(ctx,x,y,w,Math.max(2,w*.003),color)}
function write(ctx,value,x,y,opts={}){
 let {size=44,weight=800,italic=false,color='#fff',align='left',maxWidth=Infinity,min=15}=opts;
 const s=String(value??'');ctx.textAlign=align;ctx.textBaseline='middle';
 let font=size;
 const apply=()=>{ctx.font=(italic?'italic ':'')+weight+' '+font+'px Arial, Helvetica, sans-serif'};
 apply();while(font>min&&ctx.measureText(s).width>maxWidth){font-=1;apply()}
 ctx.fillStyle=color;if(Number.isFinite(maxWidth))ctx.fillText(s,x,y,maxWidth);else ctx.fillText(s,x,y);return font;
}
function splitName(ctx,s,maxWidth,size){
 ctx.font='800 '+size+'px Arial, Helvetica, sans-serif';
 const words=String(s).split(/\s+/);if(words.length<=1||ctx.measureText(s).width<=maxWidth)return [s];
 let best=[s],m=Infinity;
 for(let i=1;i<words.length;i++){const l=words.slice(0,i).join(' '),r=words.slice(i).join(' '),w=Math.max(ctx.measureText(l).width,ctx.measureText(r).width);if(w<m){m=w;best=[l,r]}}
 return best;
}
function teamText(ctx,s,x,y,maxWidth,size,color='#fff'){
 const lines=splitName(ctx,s,maxWidth,size);const gap=size*1.06;
 lines.forEach((v,i)=>write(ctx,v,x,y+(i-(lines.length-1)/2)*gap,{size,weight:900,align:'center',color,maxWidth,min:18}));
}
function imageContain(ctx,image,x,y,w,h){if(!image)return false;const r=containBox(image.naturalWidth||image.width,image.naturalHeight||image.height,x,y,w,h);if(!r)return false;ctx.drawImage(image,r.x,r.y,r.w,r.h);return true}
function shape(ctx,points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}
function crest(ctx,img,cx,cy,s){
 // A shared, equal-size canvas box preserves each crest's aspect ratio and does not redraw it.
 box(ctx,cx-s/2,cy-s/2,s,s,'#F7F5F0');
 if(!imageContain(ctx,img,cx-s*.44,cy-s*.44,s*.88,s*.88))write(ctx,'—',cx,cy,{align:'center',size:s*.43,color:'#9e9b9b'});
}
function photoPanel(ctx,image,x,y,w,h){
 if(!image)return;box(ctx,x,y,w,h,'#17171c');
 // Contain, rather than crop: original people and faces stay visible, and the photo is never retouched.
 imageContain(ctx,image,x+6,y+6,w-12,h-12);
 box(ctx,x,y,w,5,'#ffcd27');
}
function scoreBoard(ctx,spec,homeImage,awayImage,{x,y,w,h,scale,labels=true}){
 box(ctx,x,y,w,h,'#141418');
 const slot=w*.28,center=x+w/2;
 const crestSize=Math.min(slot*.82,h*.42,300*scale);
 const cy=y+h*.37;
 crest(ctx,homeImage,x+w*.20,cy,crestSize);crest(ctx,awayImage,x+w*.80,cy,crestSize);
 const font=Math.min(w*.046,46*scale,h*.145),nameY=Math.min(y+h*.75,cy+crestSize/2+font*1.10);
 if(labels){teamText(ctx,spec.home,x+w*.20,nameY,w*.37,font);teamText(ctx,spec.away,x+w*.80,nameY,w*.37,font)}
 const marker=spec.score?String(spec.score[0])+' – '+String(spec.score[1]):(spec.kind==='matchday'||spec.kind==='prematch'||spec.kind==='lineup'||spec.kind==='goal'?'VS':'— : —');
 write(ctx,marker,center,cy,{size:Math.min(w*.15,140*scale,h*.46),weight:900,align:'center',color:'#ffcd27',maxWidth:w*.40,min:28});
}
function rosterBoard(ctx,spec,{x,y,w,h,scale}){
 box(ctx,x,y,w,h,'#141418');
 rule(ctx,x+18*scale,y+14*scale,w-36*scale);
 const pad=18*scale,cols=2,colWidth=(w-pad*3)/2;
 const full=spec.lineupScope==='full',benchOnly=spec.lineupScope==='bench';
 const selected=benchOnly?spec.substitutes:spec.lineup;
 if(!full&&!selected.length){
  write(ctx,benchOnly?'YEDEK KADRO BEKLENİYOR':'KADRO BİLGİSİ BEKLENİYOR',x+w/2,y+h/2,{size:37*scale,weight:800,align:'center',color:'#ffcd27',maxWidth:w*.90,min:20});return;
 }
 const first=Math.ceil(selected.length/2),lists=full?[spec.lineup,spec.substitutes]:[selected.slice(0,first),selected.slice(first)];
 const headerH=full?37*scale:0,rows=Math.max(1,...lists.map(l=>l.length)),space=(h-pad*2-headerH)/rows;
 for(let c=0;c<2;c++){
  const tx=x+pad+c*(colWidth+pad);
  if(full)write(ctx,c===0?'İLK 11':'YEDEKLER',tx+9*scale,y+pad+headerH*.45,{size:25*scale,weight:900,color:'#ffcd27',maxWidth:colWidth-18*scale,min:17});
  if(!lists[c].length&&full){write(ctx,'Bilgi bekleniyor',tx+9*scale,y+pad+headerH+space*.40,{size:22*scale,color:'#d3d3d6',maxWidth:colWidth-18*scale});continue}
  for(const [r,v] of lists[c].entries()){
   const ty=y+pad+headerH+r*space;
   if(r%2===0)box(ctx,tx,ty,colWidth,space*.93,'#25252b');
   const m=/^(\d{1,2})[ .)–-]+(.*)$/.exec(v),num=m?.[1],name=m?.[2]||v;
   const size=Math.min(space*.50,40*scale);
   write(ctx,num||'•',tx+30*scale,ty+space*.46,{size:Math.min(size,30*scale),weight:900,color:'#ffcd27',align:'center',maxWidth:48*scale,min:14});
   write(ctx,name,tx+65*scale,ty+space*.46,{size,weight:700,maxWidth:colWidth-77*scale,min:14});
  }
 }
}
export function drawStudioGraphic(canvas,spec,{homeCrest=null,awayCrest=null,photo=null}={}){
 const {width:W,height:H}=spec;canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Grafik oluşturucu kullanılamıyor.');
 const landscape=W>H,scale=Math.min(W/1080,H/1080),pad=48*scale,content=W-2*pad;
 const gradient=ctx.createLinearGradient(0,0,W,H);gradient.addColorStop(0,'#29060e');gradient.addColorStop(.52,'#a30f2b');gradient.addColorStop(1,'#3c070f');
 box(ctx,0,0,W,H,gradient);
 shape(ctx,[[W*.83,0],[W,0],[W,H*.25],[W*.91,H*.25]],'#f3bd1b');
 shape(ctx,[[0,H*.88],[W*.22,H*.80],[W*.30,H],[0,H]],'#7e0b20');
 box(ctx,pad,38*scale,content,5*scale,'#ffcd27');
 write(ctx,'KAYALIOĞLUSPOR  /  1956',pad,77*scale,{size:30*scale,color:'#ffda53',weight:900,maxWidth:content*.65});
 const visibleDraft=spec.draft||!homeCrest||!awayCrest;
 if(visibleDraft){const draftW=Math.min(250*scale,content*.28);box(ctx,W-pad-draftW,51*scale,draftW,55*scale,'#141418');write(ctx,'TASLAK',W-pad-draftW/2,78*scale,{size:29*scale,color:'#ffcd27',weight:900,align:'center',maxWidth:draftW*.85});}
 const headerBottom=H*(landscape?.23:.19);
 write(ctx,spec.title,pad,headerBottom*.60,{size:Math.min(118*scale,headerBottom*.52),italic:true,weight:900,color:'#fff',maxWidth:content*.80,min:40});
 if(spec.kind==='lineup')write(ctx,spec.lineupScope==='full'?'İLK 11 VE YEDEKLER':spec.lineupScope==='bench'?'YEDEK KADROMUZ':'KADROMUZ',pad,headerBottom*.91,{size:27*scale,color:'#ffcd27',maxWidth:content*.75});
 else if(spec.kind==='goal'){
  const team=spec.goalSide==='home'?spec.home:spec.goalSide==='away'?spec.away:'Takım bilgisi bekleniyor';
  write(ctx,team,pad,headerBottom*.93,{size:28*scale,color:'#ffcd27',maxWidth:content*.72});
 }else if((spec.kind==='matchday'||spec.kind==='prematch')&&spec.planned)write(ctx,'PLANLANAN MAÇ',pad,headerBottom*.91,{size:27*scale,color:'#ffcd27',maxWidth:content*.75});
 const footerStart=H-165*scale;
 const contentTop=headerBottom+15*scale,available=footerStart-contentTop-18*scale;
 if(spec.kind==='lineup'){
  if(spec.lineupScope==='full')photo=null;
  if(landscape&&photo){
   const boardW=content*.66;
   scoreBoard(ctx,spec,homeCrest,awayCrest,{x:pad,y:contentTop,w:boardW,h:available*.29,scale});
   rosterBoard(ctx,spec,{x:pad,y:contentTop+available*.31,w:boardW,h:available*.69,scale});
   photoPanel(ctx,photo,pad+boardW+14*scale,contentTop,content-boardW-14*scale,available);
  }else{
   const scoreH=Math.min(available*(spec.lineupScope==='full'?.19:.24),(spec.lineupScope==='full'?200:230)*scale),photoH=photo?Math.min(available*.24,280*scale):0;
   scoreBoard(ctx,spec,homeCrest,awayCrest,{x:pad,y:contentTop,w:content,h:scoreH,scale});
   const rosterY=contentTop+scoreH+13*scale,rosterH=available-scoreH-photoH-(photo?25:13)*scale;
   rosterBoard(ctx,spec,{x:pad,y:rosterY,w:content,h:rosterH,scale});
   if(photo)photoPanel(ctx,photo,pad,rosterY+rosterH+12*scale,content,photoH);
  }
 }else{
  const goalH=spec.kind==='goal'?Math.min(available*.18,145*scale):0;
  if(goalH){
   const scorer=spec.goalPlayer||'FUTBOLCU BİLGİSİ BEKLENİYOR';
   write(ctx,scorer,pad,contentTop+goalH*.39,{size:Math.min(76*scale,goalH*.55),weight:900,color:'#fff',maxWidth:content*.72,min:28});
   const minuteW=Math.min(content*.25,285*scale),minuteH=Math.min(goalH*.58,75*scale),minuteY=contentTop+goalH*.39-minuteH/2;
   box(ctx,pad+content-minuteW,minuteY,minuteW,minuteH,'#141418');
   write(ctx,spec.goalMinute?spec.goalMinute+'′':'Dakika bekleniyor',pad+content-minuteW/2,minuteY+minuteH/2,{size:Math.min(47*scale,minuteH*.62),color:'#ffcd27',align:'center',maxWidth:minuteW*.88,min:17});
  }
  const boardY=contentTop+goalH,remaining=available-goalH;
  if(landscape&&photo){
   const boardW=content*.62;
   scoreBoard(ctx,spec,homeCrest,awayCrest,{x:pad,y:boardY,w:boardW,h:remaining,scale});
   photoPanel(ctx,photo,pad+boardW+16*scale,boardY,content-boardW-16*scale,remaining);
  }else{
   const photoH=photo?Math.min(remaining*.56,780*scale):0;
   const boardH=remaining-photoH-(photo?16*scale:0);
   scoreBoard(ctx,spec,homeCrest,awayCrest,{x:pad,y:boardY,w:content,h:boardH,scale});
   if(photo)photoPanel(ctx,photo,pad,boardY+boardH+16*scale,content,photoH);
  }
 }
 box(ctx,0,footerStart,W,H-footerStart,'#141418');box(ctx,pad,footerStart+10*scale,content,4*scale,'#ffcd27');
 const first=spec.competition||'Kayalıoğluspor';
 const detail=[spec.date||'Tarih bekleniyor',spec.venue||'Stadyum bilgisi bekleniyor'].filter(Boolean).join('  •  ');
 write(ctx,first,pad,footerStart+39*scale,{size:27*scale,weight:800,color:'#ffcd27',maxWidth:content,min:16});
 write(ctx,detail,pad,footerStart+77*scale,{size:29*scale,weight:700,color:'#fff',maxWidth:content,min:17});
 write(ctx,'#sadecekayalıoğluspor',pad,footerStart+115*scale,{size:22*scale,weight:700,color:'#d3d3d6',maxWidth:content*.75,min:14});
 if(visibleDraft){
  const label='TASLAK • BİLGİLERİ / ARMALARI KONTROL EDİN';
  box(ctx,0,H-29*scale,W,29*scale,'#ffcd27');
  write(ctx,label,W/2,H-14.5*scale,{size:17*scale,weight:900,color:'#151515',align:'center',maxWidth:W-pad});
 }
 return canvas;
}

function n(doc,tag,cls,txt){const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined&&txt!==null)e.textContent=String(txt);return e}
function btn(doc,label,fn,cls='outline'){const e=n(doc,'button',cls,label);e.type='button';e.addEventListener('click',fn);return e}
function option(doc,v,t){const e=n(doc,'option','',t);e.value=v;return e}
function field(doc,label,input){const l=n(doc,'label','field',label);l.append(input);return l}
function blobFromCanvas(canvas){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG dosyası oluşturulamadı.')),'image/png'))}
function loadLocalImage(src,{ImageClass=globalThis.Image}={}){
 return new Promise((resolve,reject)=>{const i=new ImageClass();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Görsel okunamadı.'));i.src=src});
}
async function loadPhotoFile(file,{urlApi=globalThis.URL,ImageClass=globalThis.Image}={}){
 if(!file||!file.size||file.size>MAX_IMAGE_BYTES)throw Error('Fotoğraf en fazla 15 MB olabilir.');
 if(file.type&&!/^image\/(?:jpe?g|png|webp|avif|hei[cf])$/i.test(file.type))throw Error('JPG, PNG, WebP, AVIF veya destekleniyorsa HEIC fotoğraf seçin.');
 if(!file.type&&!/\.(?:jpe?g|png|webp|avif|hei[cf])$/i.test(file.name||''))throw Error('Desteklenen fotoğraf dosyası seçin.');
 const objectUrl=urlApi.createObjectURL(file);
 try{return await loadLocalImage(objectUrl,{ImageClass})}finally{urlApi.revokeObjectURL(objectUrl)}
}
function exportName(spec){return 'kayaliogluspor-'+spec.kind+(spec.kind==='lineup'&&spec.lineupScope!=='first'?'-'+spec.lineupScope:'')+'-'+spec.format.replace(':','x')+'.png'}
function downloadBlob(doc,blob,name,urlApi=globalThis.URL){
 const href=urlApi.createObjectURL(blob),a=n(doc,'a','');a.href=href;a.download=name;doc.body.append(a);a.click();a.remove();setTimeout(()=>urlApi.revokeObjectURL(href),30000);
}

export function mediaStudioView({document:doc=globalThis.document,matches=[],crestFor=()=>null,toast=()=>{},navigator:nav=globalThis.navigator,urlApi=globalThis.URL,ImageClass=globalThis.Image}={}){
 const root=n(doc,'div','media-studio');root.append(n(doc,'h2','','Medya stüdyosu'),n(doc,'p','muted','Maç merkezindeki gerçek kayıtlarla yayın görseli oluştur. Fotoğraf yalnızca bu cihazda kalır. Buradan paylaşım otomatik gönderilmez; uygulamadaki maç verisi değişmez.'));
 const rows=Array.isArray(matches)?matches.filter(m=>m&&text(m.id,80)&&compact(m.home)&&compact(m.away)).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))):[];
 if(!rows.length){root.append(n(doc,'p','empty','Maç merkezine önce bir maç kaydı ekleyin.'));return root}
 const controls=n(doc,'section','card media-studio-controls'),match=n(doc,'select',''),kind=n(doc,'select',''),format=n(doc,'select','');match.name='studioMatch';kind.name='studioKind';format.name='studioRatio';
 for(const m of rows)match.append(option(doc,m.id,[matchDate(m.date),m.home+' – '+m.away].filter(Boolean).join(' · ')));
 for(const [v,t] of Object.entries(STUDIO_TYPES))kind.append(option(doc,v,t));
 for(const [v,[w,h]] of Object.entries(STUDIO_FORMATS))format.append(option(doc,v,v+' • '+w+' × '+h+' px'));
 const initial=rows.find(m=>m.status==='live')||rows.filter(m=>m.status==='scheduled').sort((a,b)=>String(a.date).localeCompare(String(b.date)))[0]||rows[0];
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 match.value=initial.id;kind.value=initial.status==='scheduled'&&String(initial.date||'').slice(0,10)>today?'prematch':'matchday';format.value='4:5';
 controls.append(field(doc,'Maç seçimi',match),field(doc,'Tasarım şablonu',kind),field(doc,'Görsel oranı',format));
 const scoreFields=n(doc,'div','media-scores'),hs=n(doc,'input',''),as=n(doc,'input','');hs.name='homeScore';as.name='awayScore';for(const e of [hs,as]){e.type='text';e.inputMode='numeric';e.maxLength=2;e.placeholder='—'}
 const homeLabel=field(doc,'Ev sahibi skoru',hs),awayLabel=field(doc,'Deplasman skoru',as);scoreFields.append(homeLabel,awayLabel);
 const scope=n(doc,'select','');scope.name='lineupScope';for(const [v,label] of [['first','Sadece İlk 11'],['full','İlk 11 + yedekler (fotoğrafsız)'],['bench','Yedekler için ayrı görsel']])scope.append(option(doc,v,label));scope.value='first';const scopeField=field(doc,'Kadro kapsamı',scope);
 const lineup=n(doc,'textarea','');lineup.name='lineup';lineup.rows=11;lineup.maxLength=4000;lineup.placeholder='Her satırda bir oyuncu: forma numarası, ad soyad';const lineupField=field(doc,'İlk 11 (kulüp kadrosu, her satırda bir isim)',lineup);
 const substitutes=n(doc,'textarea','');substitutes.name='substitutes';substitutes.rows=9;substitutes.maxLength=4000;substitutes.placeholder='Her satırda bir yedek futbolcu';const benchField=field(doc,'Yedek oyuncular (her satırda bir isim)',substitutes);
 const goalFields=n(doc,'div','media-goal-fields'),side=n(doc,'select',''),player=n(doc,'input',''),minute=n(doc,'input','');side.name='goalSide';player.name='goalPlayer';minute.name='goalMinute';player.maxLength=100;minute.maxLength=8;minute.placeholder='Örn. 45+2';goalFields.append(field(doc,'Golü atan takım',side),field(doc,'Golü atan oyuncu',player),field(doc,'Gol dakikası',minute));
 const file=n(doc,'input','');file.type='file';file.accept='image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif';const fileStatus=n(doc,'p','meta','Fotoğraf isteğe bağlıdır; dosya sunucuya gitmez. Fotoğrafı isteğe bağlı kırpabilir veya çerçeveye sığdırabilirsin; yüzler değiştirilmez.');const fileField=field(doc,'Kendi fotoğrafını seç (isteğe bağlı)',file);
 const removePhoto=btn(doc,'Fotoğrafı kaldır',()=>{++fileToken;photo=originalPhoto=null;edit.disabled=true;file.value='';fileStatus.textContent='Fotoğraf kaldırıldı.';void update()});const actions=n(doc,'div','form-actions media-studio-actions');let currentBlob=null,currentSpec=null,photo=null,originalPhoto=null,fileToken=0,generation=0;
 const edit=btn(doc,'Fotoğrafı kırp / sığdır',async()=>{if(!originalPhoto)return;try{const selected=await editPhoto(originalPhoto,{document:doc,max:1600});if(selected){photo=selected;fileStatus.textContent='Fotoğraf düzenlendi; cihazda kalır.';void update()}}catch(e){fileStatus.textContent=e.message||'Fotoğraf düzenlenemedi.'}});edit.disabled=true;
 const preview=btn(doc,'Önizlemeyi yenile',()=>update()),download=btn(doc,'PNG indir',()=>{if(!currentBlob||!currentSpec)return;downloadBlob(doc,currentBlob,exportName(currentSpec),urlApi)},''),share=btn(doc,'Paylaş / Fotoğraflara kaydet',async()=>{
  if(!currentBlob||!currentSpec)return;
  try{
   const f=new File([currentBlob],exportName(currentSpec),{type:'image/png'});
   if(!nav?.share||typeof nav.canShare!=='function'||!nav.canShare({files:[f]})){toast('Bu cihazda dosya paylaşım menüsü yok; PNG indir düğmesini kullanın.');return}
   await nav.share({files:[f]});
  }catch(e){if(e?.name!=='AbortError')toast('Paylaşım açılamadı; PNG indir düğmesini kullanın.')}
 },'outline');
 actions.append(preview,download,share);download.disabled=share.disabled=true;
 controls.append(scoreFields,scopeField,lineupField,benchField,goalFields,fileField,fileStatus,edit,removePhoto,actions);
 const notice=n(doc,'div','media-studio-status');notice.setAttribute('role','status');
 const canvas=n(doc,'canvas','media-studio-canvas');canvas.setAttribute('aria-label','PNG önizlemesi');const previewBox=n(doc,'section','card media-studio-preview');previewBox.append(notice,canvas);root.append(controls,previewBox);
 const cache=new Map();
 function chosen(){return rows.find(m=>m.id===match.value)||rows[0]}
 async function crestImage(name){
  const src=studioCrestPath(crestFor(name));if(!src)return null;
  if(!cache.has(src))cache.set(src,loadLocalImage(src,{ImageClass}).catch(()=>null));return cache.get(src);
 }
 function syncFields(){
  const m=chosen(),k=kind.value,d=studioDefaultFields(m,k);
  scoreFields.hidden=!['half','final','goal'].includes(k);scopeField.hidden=k!=='lineup';lineupField.hidden=k!=='lineup'||scope.value==='bench';benchField.hidden=k!=='lineup'||scope.value==='first';goalFields.hidden=k!=='goal';
  homeLabel.firstChild.textContent=m.home+' skoru';awayLabel.firstChild.textContent=m.away+' skoru';
  hs.value=d.homeScore;as.value=d.awayScore;lineup.value=d.lineup;substitutes.value=d.substitutes;player.value=d.goalPlayer;minute.value=d.goalMinute;
  side.replaceChildren(option(doc,'','Takım seç'),option(doc,'home',m.home),option(doc,'away',m.away));side.value=d.goalSide;
 }
 async function update(){
  const g=++generation,m=chosen();
  currentBlob=currentSpec=null;download.disabled=share.disabled=true;notice.textContent='Görsel hazırlanıyor…';notice.className='media-studio-status';
  try{
   const spec=buildStudioSpec(m,kind.value,format.value,{homeScore:hs.value,awayScore:as.value,lineup:lineup.value,substitutes:substitutes.value,lineupScope:scope.value,goalPlayer:player.value,goalMinute:minute.value,goalSide:side.value});
   const [homeCrest,awayCrest]=await Promise.all([crestImage(m.home),crestImage(m.away)]);if(g!==generation)return;
   drawStudioGraphic(canvas,spec,{homeCrest,awayCrest,photo});
   const blob=await blobFromCanvas(canvas);if(g!==generation)return;
   currentBlob=blob;currentSpec=spec;download.disabled=share.disabled=false;
   const reasons=[...spec.reasons,...(!homeCrest||!awayCrest?['Armalardan en az biri bulunamadı; eksik logo uydurulmadı.']:[])];
   notice.className='media-studio-status '+(reasons.length?'media-draft':'media-ready');
   notice.textContent=reasons.length?'TASLAK • '+reasons.join(' ')+' PNG üzerinde taslak etiketi bulunur.':'Hazır • '+spec.width+' × '+spec.height+' px. PNG’yi indir veya paylaşım menüsünü aç.';
   if(spec.kind==='lineup'&&spec.lineupScope==='full'&&photo)notice.textContent+=' Tam kadroda tüm isimlerin okunması için fotoğraf kullanılmadı. Fotoğraflı ayrı İlk 11 veya Yedekler görseli seçebilirsin.';
  }catch(e){if(g===generation){notice.textContent=e?.message||'Önizleme oluşturulamadı.';notice.className='media-studio-status media-draft'}}
 }
 file.addEventListener('change',async()=>{const f=file.files?.[0];if(!f)return;const token=++fileToken;++generation;currentBlob=currentSpec=null;download.disabled=share.disabled=true;fileStatus.textContent='Fotoğraf açılıyor…';try{const i=await loadPhotoFile(f,{urlApi,ImageClass});if(token!==fileToken)return;photo=originalPhoto=i;edit.disabled=false;fileStatus.textContent='Fotoğraf hazır; yalnızca yerel önizlemede kullanılıyor.';void update()}catch(e){if(token===fileToken){photo=originalPhoto=null;edit.disabled=true;fileStatus.textContent=e?.message||'Fotoğraf okunamadı.';void update()}}});
 for(const e of [match,kind])e.addEventListener('change',()=>{syncFields();void update()});
 format.addEventListener('change',()=>{void update()});
 scope.addEventListener('change',()=>{lineupField.hidden=scope.value==='bench';benchField.hidden=scope.value==='first';void update()});
 // Edits invalidate the old export immediately; an explicit refresh prevents rendering on every keystroke.
 for(const e of [hs,as,lineup,substitutes,player,minute,side])e.addEventListener(e===side?'change':'input',()=>{++generation;currentBlob=currentSpec=null;download.disabled=share.disabled=true;notice.textContent='Bilgiler değişti; önizlemeyi yenileyin.';notice.className='media-studio-status'});
 syncFields();void update();return root;
}
