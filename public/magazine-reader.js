import {loadPhotoSource,editPhoto,encodeEditedPhoto} from './photo-editor.js';
// A published magazine contains metadata and an ordered list of page-image URLs.
// The reader fetches only the page being viewed; uploads reuse the existing admin API.
export const MAX_MAGAZINE_PAGES=32;
const MAX_URL_LENGTH=500;
const MAX_PAGE_FILE=15_000_000;
const MAX_UPLOAD_DATA=1_300_000;

export function magazineUrl(value){
 if(typeof value!=='string')return '';
 const s=value.trim();if(!s||s.length>MAX_URL_LENGTH||/[\s\u0000-\u001f\u007f]/.test(s))return '';
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname?s:''}catch{return ''}
}
export function sanitizeMagazineUrl(value){
 if(typeof value!=='string')throw Error('Geçersiz dergi bağlantısı');
 if(!value.trim())return '';
 const url=magazineUrl(value);
 if(!url)throw Error('Dergi bağlantısı geçerli bir HTTPS adresi olmalı (en fazla 500 karakter).');
 return url;
}
function pageLines(value){return value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean)}
export function sanitizeMagazinePages(value){
 if(typeof value!=='string'||value.length>MAX_MAGAZINE_PAGES*(MAX_URL_LENGTH+2))throw Error('Geçersiz dergi sayfası listesi.');
 const lines=pageLines(value);
 if(lines.length>MAX_MAGAZINE_PAGES)throw Error('Bir dergide en fazla 32 sayfa olabilir.');
 // Identical page art may intentionally appear twice; keep order and duplicates.
 return lines.map(sanitizeMagazineUrl).join('\n');
}
export function magazinePages(row){
 try{return pageLines(sanitizeMagazinePages(row?.pageImages??''))}catch{return []}
}
export function pageNumber(index,total){
 if(!Number.isInteger(total)||total<1)return 0;
 return Math.max(0,Math.min(total-1,Number.isFinite(index)?Math.trunc(index):0));
}
export function reorderMagazinePages(value,index,direction){
 const rows=pageLines(value),to=index+direction;
 if(Number.isInteger(index)&&[-1,1].includes(direction)&&index>=0&&index<rows.length&&to>=0&&to<rows.length)
  [rows[index],rows[to]]=[rows[to],rows[index]];
 return rows.join('\n');
}
export function orderPageFiles(files){
 return Array.from(files).map((file,index)=>({file,index})).sort((a,b)=>String(a.file.name).localeCompare(String(b.file.name),'tr',{numeric:true,sensitivity:'base'})||a.index-b.index).map(x=>x.file);
}
function node(doc,tag,cls,text){
 const e=doc.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e;
}
function btn(doc,label,onClick,cls='outline'){
 const b=node(doc,'button',cls,label);b.type='button';b.addEventListener('click',onClick);return b;
}
function pdfLink(doc,url){
 const safe=magazineUrl(url);if(!safe)return null;
 const a=node(doc,'a','action-link magazine-pdf','PDF dosyasını aç / indir');a.href=safe;a.target='_blank';a.rel='noopener noreferrer';return a;
}

export function createMagazineReader(row,{document:doc=globalThis.document,startAt=0}={}){
 const pages=magazinePages(row);
 if(!pages.length)throw Error('Henüz okunabilir dergi sayfası yok.');
 const dialog=node(doc,'dialog','magazine-reader');
 dialog.setAttribute('aria-label',String(row.title||'Dergi okuyucu'));
 const title=node(doc,'h2','magazine-reader-title',row.title||'Dergi okuyucu');
 const close=btn(doc,'Kapat',()=>{if(typeof dialog.close==='function')dialog.close();else dialog.remove()});
 const header=node(doc,'div','magazine-reader-header');header.append(title,close);
 const toolbar=node(doc,'div','magazine-toolbar');
 const counter=node(doc,'span','magazine-counter');counter.setAttribute('aria-live','polite');
 let current=pageNumber(startAt,pages.length),zoom=1,touchStart=null,imageToken=0;
 const prev=btn(doc,'← Önceki',()=>setPage(current-1));
 const next=btn(doc,'Sonraki →',()=>setPage(current+1));
 const select=node(doc,'select','magazine-page-select');select.setAttribute('aria-label','Sayfaya git');
 for(let n=1;n<=pages.length;n++){const o=node(doc,'option','',String(n));o.value=String(n-1);select.append(o)}
 select.addEventListener('change',()=>setPage(Number(select.value)));
 toolbar.append(prev,counter,select,next);
 const zoomBar=node(doc,'div','magazine-zoom');
 const zoomOut=btn(doc,'−',()=>setZoom(zoom-0.5)),zoomIn=btn(doc,'+',()=>setZoom(zoom+0.5)),zoomLabel=node(doc,'span','meta');
 zoomOut.setAttribute('aria-label','Sayfayı küçült');zoomIn.setAttribute('aria-label','Sayfayı büyüt');
 const pdf=pdfLink(doc,row.pdf);
 zoomBar.append(zoomOut,zoomLabel,zoomIn);if(pdf)zoomBar.append(pdf);
 const viewport=node(doc,'div','magazine-viewport');viewport.setAttribute('aria-label','Dergi sayfası; ileri veya geri kaydırabilirsiniz');
 const error=node(doc,'div','empty magazine-load-error');error.hidden=true;
 const errorText=node(doc,'p','','Sayfa yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.');
 error.append(errorText,btn(doc,'Tekrar dene',()=>setPage(current,true)));
 const stage=node(doc,'div','magazine-stage');viewport.append(stage,error);
 dialog.append(header,toolbar,zoomBar,viewport);
 dialog.addEventListener('close',()=>dialog.remove());
 dialog.addEventListener('keydown',e=>{
  if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='ArrowRight'){e.preventDefault();setPage(current+1)}
  else if(e.key==='ArrowLeft'){e.preventDefault();setPage(current-1)}
  else if(e.key==='Home'){e.preventDefault();setPage(0)}
  else if(e.key==='End'){e.preventDefault();setPage(pages.length-1)}
 });
 viewport.addEventListener('touchstart',e=>{
  if(zoom!==1||e.touches.length!==1){touchStart=null;return}
  const t=e.touches[0];touchStart={x:t.clientX,y:t.clientY}
 },{passive:true});
 viewport.addEventListener('touchcancel',()=>{touchStart=null},{passive:true});
 viewport.addEventListener('touchend',e=>{
  if(!touchStart||zoom!==1||!e.changedTouches.length){touchStart=null;return}
  const t=e.changedTouches[0],dx=t.clientX-touchStart.x,dy=t.clientY-touchStart.y;touchStart=null;
  if(Math.abs(dx)>=50&&Math.abs(dx)>Math.abs(dy)*1.4)setPage(current+(dx<0?1:-1));
 },{passive:true});
 function setZoom(value){
  zoom=Math.max(1,Math.min(2,Math.round(value*2)/2));
  stage.className='magazine-stage magazine-zoom-'+String(zoom*100);
  viewport.className='magazine-viewport'+(zoom===1?'':' is-zoomed');
  zoomLabel.textContent='%'+String(zoom*100);zoomOut.disabled=zoom===1;zoomIn.disabled=zoom===2;
  if(zoom===1)viewport.scrollTo?.({top:0,left:0});
 }
 function setPage(index,retry=false){
  const i=pageNumber(index,pages.length);
  if(i===current&&!retry&&stage.firstChild)return;
  current=i;const token=++imageToken;
  const image=node(doc,'img','magazine-page');image.alt=(row.title||'Dergi')+' – sayfa '+(i+1);
  image.decoding='async';image.draggable=false;
  image.referrerPolicy='no-referrer';
  image.addEventListener('load',()=>{if(token===imageToken)error.hidden=true});
  image.addEventListener('error',()=>{if(token===imageToken){error.hidden=false;stage.replaceChildren()}});
  error.hidden=true;
  stage.replaceChildren(image);image.src=pages[i];
  counter.textContent=(i+1)+' / '+pages.length;select.value=String(i);prev.disabled=i===0;next.disabled=i===pages.length-1;
  setZoom(1);viewport.scrollTo?.({top:0,left:0});
 }
 setPage(current,true);
 return {dialog,setPage,setZoom,getPage:()=>current};
}
export function openMagazineReader(row,{document:doc=globalThis.document}={}){
 const reader=createMagazineReader(row,{document:doc});
 doc.body.append(reader.dialog);
 if(typeof reader.dialog.showModal==='function')reader.dialog.showModal();else reader.dialog.setAttribute('open','');
 return reader;
}
export function magazineCard(row,{document:doc=globalThis.document,dateText=v=>v}={}){
 const card=node(doc,'article','card magazine-card'),pages=magazinePages(row);
 const cover=magazineUrl(row.image)||pages[0];
 if(cover){
  const im=node(doc,'img','magazine-cover');im.alt=(row.title||'Dergi')+' kapağı';im.loading='lazy';im.decoding='async';im.referrerPolicy='no-referrer';
  im.addEventListener('error',()=>im.remove());im.src=cover;card.append(im);
 }
 card.append(node(doc,'h3','',row.title||'Dergi'));
 const details=[row.date&&dateText(row.date),pages.length&&pages.length+' sayfa'].filter(Boolean).join(' • ');
 if(details)card.append(node(doc,'div','meta',details));
 if(row.body)card.append(node(doc,'p','',row.body));
 const actions=node(doc,'div','form-actions magazine-card-actions');
 if(pages.length)actions.append(btn(doc,'Dergiyi oku',()=>openMagazineReader(row,{document:doc}),''));else if(!magazineUrl(row.pdf))card.append(node(doc,'p','meta','Sayfalar henüz eklenmedi.'));
 const pdf=pdfLink(doc,row.pdf);if(pdf)actions.append(pdf);
 if(actions.childNodes.length)card.append(actions);
 return card;
}

async function pageFilePayload(file,{document:doc=globalThis.document}={}){
 if(!file||file.size>MAX_PAGE_FILE)throw Error('Her sayfa görseli en fazla 15 MB olabilir.');
 if(file.type&&!/^image\/(jpeg|png|webp)$/i.test(file.type))throw Error('Sayfa için JPG, PNG veya WebP seçin.');
 const objectUrl=URL.createObjectURL(file);const bitmap=new Image();
 try{
  await new Promise((resolve,reject)=>{bitmap.onload=resolve;bitmap.onerror=()=>reject(Error('Sayfa görseli açılamadı.'));bitmap.src=objectUrl});
  const canvas=doc.createElement('canvas');
  if(!bitmap.naturalWidth||!bitmap.naturalHeight)throw Error('Sayfa görselinin boyutu geçersiz.');
  const scale=Math.min(1,2000/Math.max(bitmap.naturalWidth,bitmap.naturalHeight));
  canvas.width=Math.max(1,Math.round(bitmap.naturalWidth*scale));canvas.height=Math.max(1,Math.round(bitmap.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Sayfa işlenemedi.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  // Prefer WebP; Safari's older implementations may silently return PNG.
  for(const [type,quality] of [['image/webp',.88],['image/jpeg',.84],['image/webp',.7],['image/jpeg',.65],['image/jpeg',.48]]){
   const encoded=canvas.toDataURL(type,quality);
   if(encoded.length>MAX_UPLOAD_DATA||!encoded.startsWith('data:'+type+';base64,'))continue;
   return {type,base64:encoded.split(',')[1]}
  }
  throw Error('Sayfa dosyası çok büyük. Daha küçük bir görsel seçin.');
 }finally{URL.revokeObjectURL(objectUrl)}
}

export function magazinePagesField(label,value,{api,document:doc=globalThis.document,origin=globalThis.location?.origin,confirmUpload=text=>globalThis.confirm(text),encodeFile=pageFilePayload}={}){
 const root=node(doc,'div','field magazine-admin-field');
 const input=node(doc,'textarea','magazine-page-links');input.name='pageImages';input.maxLength=MAX_MAGAZINE_PAGES*(MAX_URL_LENGTH+2);input.value=String(value||'');input.setAttribute('aria-label',label||'Dergi sayfaları');
 const inputLabel=node(doc,'label','field',label||'Sayfa görselleri');inputLabel.append(input);
 const info=node(doc,'p','meta','Her satıra bir HTTPS görsel adresi yazın veya dosya seçin. Bir sayfa = bir görsel. Dosyalar ada göre sayısal sıralanır. Sırayı aşağıdaki düğmelerle düzeltin.');
 const list=node(doc,'div','magazine-page-order');
 const file=node(doc,'input','');file.type='file';file.multiple=true;file.accept='image/jpeg,image/png,image/webp';
 const fileLabel=node(doc,'label','field','Onaylı JPG/PNG/WebP sayfaları seç (en fazla 32 sayfa)');fileLabel.append(file);
 const adjust=node(doc,'input','');adjust.type='checkbox';const adjustLabel=node(doc,'label','photo-editor-checkbox');adjustLabel.append(adjust,node(doc,'span','','Sayfaları yüklemeden önce kırp / sığdır (isteğe bağlı)'));
 const status=node(doc,'p','meta');status.setAttribute('role','status');
 function refreshRows(){
  const rows=pageLines(input.value);list.replaceChildren();
  if(rows.length>MAX_MAGAZINE_PAGES)status.textContent='En fazla 32 sayfa ekleyin.';
  rows.slice(0,MAX_MAGAZINE_PAGES).forEach((url,i)=>{
   const r=node(doc,'div','admin-row magazine-admin-row');
   let title='Sayfa '+(i+1)+' • '+(magazineUrl(url)?(()=>{const u=new URL(url);return u.pathname==='/api/club'&&u.searchParams.get('action')==='image'?'Yüklenen görsel':u.hostname+u.pathname.split('/').slice(-1).join(' / ')})():'Geçersiz adres');
   if(title.length>90)title=title.slice(0,87)+'…';
   const text=node(doc,'span','',title);text.title=url;
   const buttons=node(doc,'div','form-actions');
   const up=btn(doc,'↑',()=>{input.value=reorderMagazinePages(input.value,i,-1);refreshRows()}),down=btn(doc,'↓',()=>{input.value=reorderMagazinePages(input.value,i,1);refreshRows()});
   up.disabled=i===0;down.disabled=i===rows.length-1;up.setAttribute('aria-label','Sayfa '+(i+1)+' yukarı');down.setAttribute('aria-label','Sayfa '+(i+1)+' aşağı');
   const remove=btn(doc,'Kaldır',()=>{input.value=pageLines(input.value).filter((_,j)=>j!==i).join('\n');refreshRows()},'danger');
   buttons.append(up,down,remove);r.append(text,buttons);list.append(r);
  });
 }
 input.addEventListener('input',refreshRows);
 file.addEventListener('change',async()=>{
  const files=orderPageFiles(file.files||[]);if(!files.length)return;
  let existing;
  try{existing=pageLines(sanitizeMagazinePages(input.value))}catch(e){status.textContent=e.message;file.value='';return}
  if(existing.length+files.length>MAX_MAGAZINE_PAGES){status.textContent='Bir dergide en fazla 32 sayfa olabilir.';file.value='';return}
  if(!confirmUpload?.('Yalnızca yayımlanması onaylanmış ve paylaşım hakkınız olan sayfaları yükleyin. Seçilen '+files.length+' sayfa görseli sunucuya yüklenecek. Devam edilsin mi?')){file.value='';return}
  const submit=file.form?.querySelector('button[type=submit]');
  root.setAttribute('aria-busy','true');file.disabled=adjust.disabled=true;input.readOnly=true;if(submit)submit.disabled=true;
  // Disable editing while uploading (readOnly keeps named field in FormData).
  list.replaceChildren();let completed=0;
  try{
   for(const selected of files){
    status.textContent='Sayfa yükleniyor: '+(completed+1)+' / '+files.length;
    let payload;if(adjust.checked){const image=await loadPhotoSource(selected);const edited=await editPhoto(image,{document:doc,max:2000,title:'Dergi sayfası '+(completed+1)+' / '+files.length});if(!edited){status.textContent=completed+' sayfa hazır. Kalan sayfalar iptal edildi.';return}payload=encodeEditedPhoto(edited,{document:doc})}else payload=await encodeFile(selected,{document:doc});
    const result=await api('upload',payload);
    if(!/^[a-f0-9]{64}$/.test(result?.id||''))throw Error('Yükleme yanıtı doğrulanamadı.');
    const url=sanitizeMagazineUrl(origin+'/api/club?action=image&id='+result.id);
    existing.push(url);input.value=existing.join('\n');completed++;
   }
   status.textContent=completed+' sayfa hazır. Sırayı kontrol edin; yayınla düğmesi dergiyi ziyaretçilere açar.';
  }catch(e){status.textContent=completed+' sayfa hazır. '+(e.message||'Yükleme başarısız.')+' Kalan dosyaları tekrar seçebilirsiniz.'}
  finally{input.readOnly=false;file.disabled=adjust.disabled=false;file.value='';root.removeAttribute('aria-busy');if(submit)submit.disabled=false;refreshRows()}
 });
 root.append(info,inputLabel,fileLabel,adjustLabel,status,list);refreshRows();return root;
}
