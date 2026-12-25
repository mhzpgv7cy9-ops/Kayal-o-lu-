// Club archive. Dates are taken from the club crest, published records or explicit archive entries.
// A supporter submission is not historical evidence: it is displayed in a separate moderated collection.
const MAX_STORIES=50,MAX_TIMELINE=150;
const BEIN_SOURCE='https://beinsports.com.tr/haber/bein-squad-projesiyle-amatorlukten-profesyonellige-gectik';
export const MEMORY_FOUNDING=Object.freeze({
 id:'club-founding-1956',date:'1956',title:'Armadaki tarih: 1956',
 body:'Kayalıoğluspor arması 1956 yılını ve sarı-kırmızı kulüp kimliğini taşır. 14 Kasım 2025 tarihli beIN SPORTS haberi de 1956’yı kulübün kuruluş yılı olarak belirtir.',
 kind:'identity',source:BEIN_SOURCE,sourceLabel:'Kaynak: Kulüp arması • beIN SPORTS',image:'/club-logo.png',imageCaption:'Kayalıoğluspor arması • 1956'
});
// Source-linked archival publication records; dates refer to the publications, not invented event dates.
export const MEMORY_HISTORICAL_RECORDS=Object.freeze([
 Object.freeze({id:'memory-2018-kongre',date:'2018-07-09',title:'2018 genel kurulundan bir arşiv kaydı',body:'30 Haziran 2018’deki genel kurulda Aydın Yılmaz’ın kulüp başkanlığına seçildiği, 9 Temmuz tarihli yerel gazete haberine yansıdı. Haberde yeni sezonda Süper Amatör Lig hazırlıklarından da söz ediliyor.',kind:'archive',source:'https://www.manisa.bel.tr/upload/icerik/dosya/94c06d3c37e446479559ba7b714f99d6.pdf#page=11',sourceLabel:'Kaynak: Manisa Güne Bakış, 9 Temmuz 2018, s. 11 (Manisa Büyükşehir Belediyesi yayın arşivi)',image:'',imageCaption:''}),
 Object.freeze({id:'memory-2018-transfer',date:'2018-08-04',title:'Süper Amatör öncesinde kadro çalışmaları',body:'4 Ağustos 2018 tarihli yerel spor haberi, kulübün yeni sezon transferlerini ve kaleci Tugay Dereboylu ile savunma oyuncusu Yavuz Özer’in kadroya katılışını aktarıyor.',kind:'archive',source:'https://www.manisa.bel.tr/upload/icerik/dosya/c9d1578e6a634ac7a7fe3f0ac90ec682.pdf#page=11',sourceLabel:'Kaynak: Manisa Güne Bakış, 4 Ağustos 2018, s. 11 (Manisa Büyükşehir Belediyesi yayın arşivi)',image:'',imageCaption:''}),
 Object.freeze({id:'memory-2025-bein',date:'2025-11-14',title:'beIN SQUAD, Kayalıoğluspor’a konuk oldu',body:'beIN SPORTS’un 14 Kasım 2025 tarihli haberinde ekibin Kayalıoğlu’na gelişi, kulüp tarihi ve amatör futbolun yereldeki hikâyesi anlatıldı. Kulüp görevlileri, teknik ekip ve futbolcular projeye ilişkin değerlendirmelerini paylaştı.',kind:'news',source:BEIN_SOURCE,sourceLabel:'Kaynak: beIN SPORTS, 14 Kasım 2025',image:'',imageCaption:''})
]);
function str(value,max=2000){return typeof value==='string'?value.trim().slice(0,max):''}
function plainRecord(value){return value&&typeof value==='object'&&!Array.isArray(value)}
export function safeMemoryLink(value,{image=false}={}){
 if(typeof value!=='string'||value.length>1000||/[\s\u0000-\u001f\u007f]/.test(value))return '';
 if(image&&(/^\/media\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:png|jpe?g|webp)$/i.test(value)||value==='/club-logo.png'))return value;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname?value:''}catch{return ''}
}
export function memoryDate(date){
 if(typeof date!=='string')return '';
 if(/^\d{4}$/.test(date))return date;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';
 const d=new Date(date+'T00:00:00Z');
 if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==date)return '';
 return date;
}
function dateLabel(value){
 const d=memoryDate(value);if(!d)return 'Tarihi belirtilmemiş';
 if(d.length===4)return d;
 return new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
}
function fold(value){return String(value||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').trim()}
function sourceLabel(row,kind){
 const source=safeMemoryLink(row.source||row.sourceUrl);
 if(source){const host=new URL(source).hostname.replace(/^www\./,'');return row.sourceLabel?str(row.sourceLabel,100):'Kaynak: '+host}
 return kind==='archive'?'Kaynak: Kulüp arşivi':'Kaynak: Kulüp haber yayını';
}
function timelineRow(row,kind){
 if(!plainRecord(row))return null;
 const title=str(row.title,180),body=str(row.body,10000);
 if(!title||!body)return null;
 return {
  id:str(row.id,80),date:memoryDate(row.date),title,body,kind,
  source:safeMemoryLink(row.source||row.sourceUrl),
  sourceLabel:sourceLabel(row,kind),image:safeMemoryLink(row.image,{image:true}),imageCaption:str(row.imageCaption,250)
 };
}
export function buildMemoryTimeline({archive=[],news=[]}={}){
 const rows=[{...MEMORY_FOUNDING},...MEMORY_HISTORICAL_RECORDS.map(r=>({...r}))],seen=new Set(rows.map(r=>r.id)),byTitle=new Set(rows.map(r=>fold(r.title)+'|'+r.date));
 for(const [items,kind] of [[archive,'archive'],[news,'news']]){
  if(!Array.isArray(items))continue;
  for(const raw of items){
   const row=timelineRow(raw,kind);if(!row)continue;
   const key=fold(row.title)+'|'+row.date;
   if((row.id&&seen.has(row.id))||byTitle.has(key))continue;
   if(row.id)seen.add(row.id);byTitle.add(key);rows.push(row);
  }
 }
 rows.sort((a,b)=>a.date&&b.date?a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'tr'):a.date?-1:b.date?1:0);
 return rows.slice(0,MAX_TIMELINE);
}
export function filterMemoryTimeline(rows,{year='',query='',kind=''}={}){
 const q=fold(query);
 return rows.filter(r=>(!year||(year==='unknown'?!r.date:r.date.slice(0,4)===year))&&(!kind||r.kind===kind)&&(!q||fold(r.title+' '+r.body+' '+r.sourceLabel).includes(q)));
}
export function memoryGallery(photos=[]){
 if(!Array.isArray(photos))return [];
 const unique=new Set();return photos.flatMap(row=>{
  if(!plainRecord(row))return [];
  const src=safeMemoryLink(row.src||row.image,{image:true}),caption=str(row.caption||row.imageCaption,250);
  if(!src||!caption||unique.has(src))return [];
  unique.add(src);return [{src,caption,source:safeMemoryLink(row.source||row.sourceUrl)}]
 }).slice(0,40);
}
// No contact info is requested. Reject obvious contact identifiers as an additional guard;
// moderation is required because free text can still contain identifying information.
function hasContact(value){return /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(value)||/(?:\+?\d[ .()-]*){10,}/.test(value)}
export function validateMemoryStory(value){
 if(!plainRecord(value))throw Error('Anı bilgileri eksik.');
 const title=str(value.title),text=str(value.text,5000);
 if(title.length<3||title.length>100)throw Error('Başlık 3–100 karakter olmalı.');
 if(text.length<10||text.length>1500)throw Error('Anı metni 10–1500 karakter olmalı.');
 if(value.consent!==true)throw Error('Yayımlama onayını işaretleyin.');
 const combined=title+' '+text;
 if(hasContact(combined))throw Error('Telefon, e-posta veya benzeri kişisel iletişim bilgileri yazmayın.');
 if(/[<>]|(?:https?:\/\/|www\.)/i.test(combined))throw Error('HTML ve bağlantı eklemeyin; anınızı düz metin olarak yazın.');
 return {title,text,consent:true};
}
function normalizeStory(value,{publicOnly=true}={}){
 if(!plainRecord(value))return null;
 // Community endpoint projects approved items only; older clients receive no status field.
 // An explicit non-approved status is never rendered. Moderation queue is strictly story-kind.
 if(publicOnly&&value.status!==undefined&&value.status!=='approved')return null;
 if(!publicOnly&&(!['story','memory'].includes(value.kind)||!['pending','approved'].includes(value.status)||value.consent===false))return null;
 const title=str(value.title,100),text=str(value.text,1500),id=str(value.id,100);
 if(!id||!title||!text||(publicOnly&&hasContact(title+' '+text)))return null;
 const alias=/^Özmacır-[a-f0-9]{8}$/i.test(value.alias||'')?value.alias:'';
 return {id,title,text,status:publicOnly?'approved':value.status,createdAt:str(value.createdAt||value.created,40),...(alias?{alias}:{})};
}
export function approvedMemoryStories(rows){
 if(!Array.isArray(rows))return [];
 return rows.map(r=>normalizeStory(r)).filter(Boolean).slice(0,MAX_STORIES);
}
export function moderationMemoryStories(rows){
 if(!Array.isArray(rows))return [];
 return rows.map(r=>normalizeStory(r,{publicOnly:false})).filter(Boolean).sort((a,b)=>Number(a.status==='approved')-Number(b.status==='approved')).slice(0,MAX_STORIES);
}
export function pendingMemoryStories(rows){return moderationMemoryStories(rows).filter(r=>r.status==='pending');}
function n(doc,tag,cls,text){const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=String(text);return e}
function b(doc,label,fn,cls='outline'){const e=n(doc,'button',cls,label);e.type='button';e.addEventListener('click',fn);return e}
function a(doc,label,href){const url=safeMemoryLink(href);if(!url)return null;const e=n(doc,'a','memory-source-link',label);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e}
function image(doc,src,caption){const url=safeMemoryLink(src,{image:true});if(!url)return null;const img=n(doc,'img','');img.src=url;img.alt=caption||'Kulüp arşivi görseli';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove());return img}
function section(doc,title,desc){const s=n(doc,'section','memory-section');s.append(n(doc,'h2','',title));if(desc)s.append(n(doc,'p','muted',desc));return s}
function recordCard(doc,row){
 const c=n(doc,'article','card memory-record memory-'+row.kind);
 const tag=n(doc,'div','memory-record-date',dateLabel(row.date));c.append(tag);
 c.append(n(doc,'h3','',row.title));
 if(row.image){
  const fig=n(doc,'figure','memory-record-figure'),img=image(doc,row.image,row.imageCaption||row.title);
  if(img){fig.append(img);if(row.imageCaption)fig.append(n(doc,'figcaption','meta',row.imageCaption));c.append(fig)}
 }
 const body=n(doc,'p','memory-record-body',row.body);c.append(body);
 const line=n(doc,'div','memory-attribution');line.append(n(doc,'span','meta',row.sourceLabel));
 const source=a(doc,'Kaynağı aç',row.source);if(source)line.append(source);
 c.append(line);return c;
}
function selectOption(doc,value,label){const o=n(doc,'option','',label);o.value=value;return o}
function timelineView(doc,rows){
 const s=section(doc,'Zaman çizelgesi','Kulüp kimliği, arşiv kayıtları ve yayımlanmış haberler. Haberlerde gösterilen tarih, yayının kendi tarihidir.');
 const controls=n(doc,'div','memory-filter'),q=n(doc,'input','');q.type='search';q.placeholder='Başlık veya metin ara';q.setAttribute('aria-label','Kulüp hafızasında ara');q.maxLength=100;
 const years=n(doc,'select','');years.setAttribute('aria-label','Yıla göre filtrele');
 years.append(selectOption(doc,'','Tüm yıllar'));
 const distinct=[...new Set(rows.map(r=>r.date?r.date.slice(0,4):'unknown'))].sort((x,y)=>x==='unknown'?1:y==='unknown'?-1:y.localeCompare(x));
 for(const y of distinct)years.append(selectOption(doc,y,y==='unknown'?'Tarihi belirtilmemiş':y));
 const kind=n(doc,'select','');kind.setAttribute('aria-label','Kayıt türü');
 for(const [v,t] of [['','Tüm kayıtlar'],['identity','Kulüp kimliği'],['archive','Kulüp arşivi'],['news','Haber arşivi']])kind.append(selectOption(doc,v,t));
 controls.append(q,years,kind);s.append(controls);
 const count=n(doc,'p','meta');count.setAttribute('role','status');
 const out=n(doc,'div','memory-timeline');s.append(count,out);
 function render(){const found=filterMemoryTimeline(rows,{query:q.value,year:years.value,kind:kind.value});count.textContent=found.length+' kayıt';out.replaceChildren(...found.map(r=>recordCard(doc,r)));if(!found.length)out.append(n(doc,'p','empty','Bu filtreye uyan arşiv kaydı bulunamadı.'))}
 q.addEventListener('input',render);years.addEventListener('change',render);kind.addEventListener('change',render);render();return s;
}
function galleryView(doc,photos){
 const s=section(doc,'Kulüp fotoğraf albümü','Görseller kendi arşiv açıklamalarıyla sunulur; tarihi bilinmeyen karelere tarih eklenmez.');
 const rows=memoryGallery(photos);
 if(!rows.length){s.append(n(doc,'p','empty','Henüz albüm görseli eklenmedi.'));return s}
 const grid=n(doc,'div','memory-gallery');
 for(const row of rows){const fig=n(doc,'figure','card');const img=image(doc,row.src,row.caption);if(img)fig.append(img);fig.append(n(doc,'figcaption','meta',row.caption));const source=a(doc,'Kaynağı aç',row.source);if(source)fig.append(source);grid.append(fig)}
 s.append(grid);return s;
}
function storyCard(doc,story){
 const c=n(doc,'article','card memory-story-card');
 c.append(n(doc,'h3','',story.title),n(doc,'p','memory-story-text',story.text),n(doc,'p','meta',(story.alias?story.alias+' • ':'')+'Taraftar anlatısı • Yönetimce yayımlanması onaylanmış; bağımsız tarih doğrulaması değildir.'));
 return c;
}
function listFrom(result){return Array.isArray(result)?result:Array.isArray(result?.stories)?result.stories:Array.isArray(result?.items)?result.items:[]}
function storyForm(doc,{submitStory,onMembership,member,memberLoaded=true}){
 const box=n(doc,'div','card memory-story-form-box');
 box.append(n(doc,'h3','','Anını paylaş'));
 if(!memberLoaded){box.append(n(doc,'p','muted','Taraftar üyeliği kontrol ediliyor…'));return box}
 if(!member){
  box.append(n(doc,'p','muted','Taraftar üyeliğinle giriş yaparak kulüp hafızasına bir anı bırakabilirsin.'));
  if(onMembership)box.append(b(doc,'Taraftar üyeliğine git',onMembership));return box;
 }
 if(!submitStory){box.append(n(doc,'p','muted','Anı gönderme şu anda kullanılamıyor.'));return box}
 box.append(n(doc,'p','meta','Kişisel iletişim bilgileri, özel hayat bilgileri ve başkalarının izinsiz kişisel bilgilerini paylaşma. Gönderiler önce kulüp yönetiminin onayına gider.'));
 const form=n(doc,'form','memory-story-form'),title=n(doc,'input',''),body=n(doc,'textarea',''),consent=n(doc,'input','');
 title.name='title';title.required=true;title.minLength=3;title.maxLength=100;title.placeholder='Örneğin: Unutamadığım maç';
 body.name='text';body.required=true;body.minLength=10;body.maxLength=1500;body.rows=6;body.placeholder='Hatırladığın anıyı kendi kelimelerinle yaz. Yılını biliyorsan burada belirtebilirsin…';
 consent.name='consent';consent.type='checkbox';consent.required=true;
 for(const [label,el] of [['Başlık',title],['Anın',body]]){const l=n(doc,'label','field',label);l.append(el);form.append(l)}
 const l=n(doc,'label','memory-consent');l.append(consent,n(doc,'span','','Metnimin kulüp yönetimi onayı sonrasında uygulamada yayımlanmasına izin veriyorum. Bu metni paylaşma hakkım var.'));form.append(l);
 const status=n(doc,'p','meta');status.setAttribute('role','status');
 const submit=n(doc,'button','', 'İncelemeye gönder');submit.type='submit';
 form.append(submit,status);let busy=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  let payload;try{payload=validateMemoryStory({title:title.value,text:body.value,consent:consent.checked})}catch(err){status.textContent=err.message;return}
  busy=true;submit.disabled=true;status.textContent='Anın gönderiliyor…';
  try{
   const reply=await submitStory(payload);if(reply?.ok!==true)throw Error(reply?.error||'Anı gönderilemedi.');
   status.textContent='Anın alındı. Kulüp yönetiminin onayından önce ziyaretçilere gösterilmez.';
   title.value='';body.value='';consent.checked=false;
  }catch(error){status.textContent=error?.message||'Anı gönderilemedi. Tekrar dene.'}
  finally{busy=false;submit.disabled=false}
 });
 box.append(form);return box;
}

export function clubMemoryView({document:doc=globalThis.document,archive=[],news=[],roster=[],rosterSource='',photos=[],member=null,memberLoaded=true,onMembership,onRoster,loadStories,submitStory}={}){
 const root=n(doc,'div','club-memory');
 const intro=n(doc,'section','card memory-hero');
 const crest=image(doc,MEMORY_FOUNDING.image,MEMORY_FOUNDING.imageCaption);if(crest)intro.append(crest);
 const words=n(doc,'div','memory-hero-words');words.append(n(doc,'p','eyebrow','KULÜP HAFIZASI'),n(doc,'h2','','1956’dan bugüne'),n(doc,'p','','Sarı kırmızı hatıralar • Bizim mahalle, bizim takım'),n(doc,'p','meta','Kulübün arşivinden, sahadan ve taraftarların kendi anlatılarından.'));intro.append(words);root.append(intro);
 root.append(timelineView(doc,buildMemoryTimeline({archive,news})),galleryView(doc,photos));
 if(Array.isArray(roster)&&roster.length){
  const s=section(doc,'Bugünkü kulüp','Güncel takım kadrosu; tarihî kadroların yerine kullanılmaz.');
  const c=n(doc,'div','card memory-current-roster'),count=roster.filter(r=>!r?.coach&&r?.name).length;c.append(n(doc,'strong','',count+' futbolcu'));
  const source=str(rosterSource,300);if(source)c.append(n(doc,'p','meta',source));if(onRoster)c.append(b(doc,'Takım kadrosunu gör',onRoster));s.append(c);root.append(s);
 }
 const stories=section(doc,'Taraftarların anıları','Buradaki metinler taraftarların kişisel anlatılarıdır; yalnızca yönetim onayından sonra yayımlanır.');
 const out=n(doc,'div','memory-story-list'),loading=n(doc,'p','meta','');
 loading.setAttribute('role','status');stories.append(loading,out);
 let fetching=false;
 const refresh=b(doc,'Anıları yenile',async()=>readStories());
 async function readStories(){
  if(fetching)return;fetching=true;refresh.disabled=true;loading.textContent='Anılar yükleniyor…';
  try{
   const records=loadStories?approvedMemoryStories(listFrom(await loadStories())):[];
   out.replaceChildren(...records.map(r=>storyCard(doc,r)));loading.textContent=records.length?records.length+' yayımlanmış anı':'Henüz yayımlanmış taraftar anısı yok.';
  }catch{out.replaceChildren();loading.textContent='Anılar şu anda yüklenemedi. Tekrar deneyin.'}
  finally{fetching=false;refresh.disabled=false}
 }
 stories.append(refresh,storyForm(doc,{submitStory,onMembership,member,memberLoaded}));root.append(stories);void readStories();return root;
}

export function memoryModerationView({document:doc=globalThis.document,loadPending,reviewStory,notify=()=>{},confirmReview=(message)=>globalThis.confirm(message)}={}){
 const root=n(doc,'div','memory-moderation');
 root.append(n(doc,'h3','','Taraftar anıları denetimi'),n(doc,'p','muted','Yayımlamadan önce metni okuyun; özel/kişisel bilgi, paylaşım hakkı, uygunsuz içerik ve rıza durumunu değerlendirin. Yayımlama kararı metni tüm ziyaretçilere açar.'));
 const status=n(doc,'p','meta');status.setAttribute('role','status');
 const out=n(doc,'div','memory-pending-list');let loading=false;
 const refresh=b(doc,'Anı listesini yenile',async()=>reload());root.append(refresh,status,out);
 async function reload(){
  if(loading)return;loading=true;refresh.disabled=true;status.textContent='Anılar yükleniyor…';
  try{
   const rows=loadPending?moderationMemoryStories(listFrom(await loadPending())):[];
   out.replaceChildren();const waiting=rows.filter(r=>r.status==='pending').length;status.textContent=rows.length?waiting+' onay bekliyor • '+(rows.length-waiting)+' yayımlanmış':'İncelenecek veya yayımlanmış anı yok.';
   for(const row of rows){
    const c=n(doc,'article','card memory-pending-card');
    c.append(n(doc,'p','meta',row.status==='approved'?'Yayımlanmış taraftar anısı':'Onay bekleyen gönderi • Gönderim rızası mevcut'),n(doc,'h3','',row.title),n(doc,'p','memory-story-text',row.text));
    const actions=n(doc,'div','form-actions');let deciding=false;
    const approve=row.status==='pending'?b(doc,'Yayımla',()=>decision('approve'),''):null,reject=b(doc,row.status==='approved'?'Yayından kaldır':'Reddet',()=>decision('remove'),'danger');
    async function decision(state){
     if(deciding||!reviewStory)return;
     const msg=state==='approve'?'Bu anı için yayımlama onayı verilsin mi? Metin herkese açık olacaktır.':row.status==='approved'?'Bu anı yayından kaldırılsın mı?':'Bu anı yayımlanmasın mı?';
     if(!confirmReview(msg))return;
     deciding=true;if(approve)approve.disabled=true;reject.disabled=true;
     try{
      const reply=await reviewStory(row.id,state);if(reply?.ok!==true)throw Error(reply?.error||'İşlem başarısız.');
      notify(state==='approve'?'Anı yayımlandı.':row.status==='approved'?'Anı yayından kaldırıldı.':'Anı reddedildi.');c.remove();await reload();
     }catch(error){status.textContent=error?.message||'Karar kaydedilemedi.';deciding=false;if(approve)approve.disabled=false;reject.disabled=false}
    }
    if(approve)actions.append(approve);actions.append(reject);c.append(actions);out.append(c);
   }
  }catch(error){status.textContent=error?.message||'Bekleyen anılar yüklenemedi.';out.replaceChildren()}
  finally{loading=false;refresh.disabled=false}
 }
 void reload();return root;
}
