const $=s=>document.querySelector(s);
const main=$('#main');
const empty=()=>({version:0,news:[],matches:[],standings:[],players:[],fans:[],sponsors:[],youtube:{channel:'',video:''}});
let data=empty(),configured=false,offline=false,loaded=false,page='home',admin=false,editGroup='news',editId=null,matchFilter='all',installPrompt=null;
const menu=[['home','⌂','Ana sayfa'],['matches','⚽','Maç merkezi'],['news','▤','Haberler'],['standings','▥','Puan durumu'],['players','♟','Oyuncular'],['tv','▶','Kayalıoğluspor TV'],['fans','⚑','Özmacırlar'],['sponsors','◇','Sponsorlar'],['install','↓','Uygulamayı yükle'],['admin','⚙','Yönetim']];
const titles={news:'Haberler',matches:'Maç merkezi',standings:'Puan durumu',players:'Takım kadrosu',fans:'Özmacırlar',sponsors:'Sponsorlar',youtube:'Kayalıoğluspor TV'};
const schemas={
 news:[['title','Başlık','text',1],['date','Tarih','date',1],['body','Haber metni','textarea',1],['image','Görsel HTTPS adresi','url']],
 matches:[['competition','Lig / organizasyon'],['date','Maç tarihi ve saati (Türkiye)','datetime-local',1],['venue','Stadyum'],['home','Ev sahibi', 'text',1],['away','Deplasman','text',1],['status','Durum',['scheduled','live','finished'],1],['homeScore','Ev sahibi skoru','number'],['awayScore','Deplasman skoru','number'],['minute','Dakika / durum bilgisi'],['lineup','İlk 11 (her oyuncu ayrı satır)','textarea'],['substitutes','Yedekler (her oyuncu ayrı satır)','textarea'],['events','Maç anlatımı / gol ve kartlar','textarea']],
 standings:[['team','Takım','text',1],['played','Oynanan','number',1],['won','Galibiyet','number',1],['drawn','Beraberlik','number',1],['lost','Mağlubiyet','number',1],['gf','Atılan gol','number',1],['ga','Yenilen gol','number',1],['points','Puan','number',1]],
 players:[['name','Ad soyad','text',1],['number','Forma numarası'],['position','Mevki','text',1],['bio','Oyuncu bilgileri','textarea'],['image','Fotoğraf HTTPS adresi','url']],
 fans:[['title','Başlık','text',1],['body','İçerik / marş','textarea',1],['image','Görsel HTTPS adresi','url']],
 sponsors:[['name','Sponsor adı','text',1],['description','Açıklama','textarea'],['image','Logo HTTPS adresi','url'],['website','Web sitesi HTTPS adresi','url']],
 youtube:[['channel','YouTube kanalının HTTPS adresi','url'],['video','Canlı yayın / video kimliği (11 karakter)']]
};
const statuses={scheduled:'Yaklaşan',live:'CANLI',finished:'Maç sonu'};
function E(tag,cls,...children){const el=document.createElement(tag);if(cls)el.className=cls;for(const c of children.flat()){if(c!==null&&c!==undefined)el.append(c instanceof Node?c:document.createTextNode(String(c)))}return el}
const el=(tag,cls,text)=>E(tag,cls,text);
function button(label,fn,cls=''){const b=E('button',cls,label);b.type='button';b.addEventListener('click',fn);return b}
function link(label,url){if(!validUrl(url))return null;const a=E('a','action-link',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function validUrl(s){try{return new URL(s).protocol==='https:'}catch{return false}}
function img(url,alt){if(!validUrl(url))return null;const i=document.createElement('img');i.src=url;i.alt=alt;i.loading='lazy';i.addEventListener('error',()=>i.remove());return i}
function toast(s){$('#toast').textContent=s;clearTimeout(toast.t);toast.t=setTimeout(()=>$('#toast').textContent='',4500)}
function heading(title,description,action){return E('div','heading',E('div','',E('h1','',title),description?E('p','muted',description):null),action)}
function missing(title='Henüz içerik yok',description='Kulüp yönetimi bilgileri eklediğinde burada yayınlanacak.'){return E('div','empty',E('strong','',title),description)}
function section(title,items,more){return E('section','section',E('div','section-top',E('h2','',title),more?button('Tümünü gör',()=>go(more),'text-btn'):null),items)}
const dateText=(s,time=false)=>{if(!s)return '';const d=new Date(s.length===10?s+'T12:00:00+03:00':s+'+03:00');return Number.isNaN(+d)?s:new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'long',...(time?{timeStyle:'short'}:{})}).format(d)};
const sortDate=arr=>[...arr].sort((a,b)=>b.date.localeCompare(a.date));
function nav(){for(const [selector,items] of [['#nav',menu],['#bottom',menu.filter(x=>['home','matches','tv','news'].includes(x[0]))]]){const n=$(selector);n.replaceChildren(...items.map(([k,i,t])=>{const b=button('',()=>go(k),page===k?'active':'');b.append(E('span','navicon',i),E('span','',t));if(page===k)b.setAttribute('aria-current','page');return b}))}}
function go(p){if(!menu.some(x=>x[0]===p))p='home';page=p;$('#sidebar').classList.remove('open');$('#menu').setAttribute('aria-expanded','false');if(location.hash!=='#'+p)history.pushState(null,'','#'+p);render();window.scrollTo(0,0)}
window.addEventListener('popstate',()=>{page=location.hash.slice(1)||'home';render()});
function matchCard(m){const status=E('span','pill '+m.status,statuses[m.status]||m.status);const score=m.status==='scheduled'?'–':(m.homeScore??'–')+' : '+(m.awayScore??'–');const detail=E('details','details',E('summary','','Kadro ve maç anlatımı'),E('h3','','İlk 11'),E('p','muted',m.lineup||'Henüz açıklanmadı.'),E('h3','','Yedekler'),E('p','muted',m.substitutes||'Henüz açıklanmadı.'),E('h3','','Maç olayları'),E('p','muted',m.events||'Henüz olay kaydı yok.'));
 return E('article','card match',E('div','match-top',E('span','meta',m.competition||'Maç'),status),E('div','scoreline',E('div','team',m.home),E('div','score',score),E('div','team',m.away)),E('div','meta',dateText(m.date,true),m.venue?' · '+m.venue:'',m.minute?' · '+m.minute:''),detail)}
function article(r){return E('article','card',img(r.image,r.title),r.date?E('div','meta',dateText(r.date)):null,E('h3','',r.title),E('p','',r.body))}
function grid(rows,renderRow,cls='grid'){return rows.length?E('div',cls,rows.map(renderRow)):missing()}
function home(){
 const live=data.matches.find(x=>x.status==='live');const upcoming=[...data.matches].filter(x=>x.status==='scheduled').sort((a,b)=>a.date.localeCompare(b.date))[0];const latest=sortDate(data.matches.filter(x=>x.status==='finished'))[0];const m=live||upcoming||latest;
 const hero=E('div','hero',E('div','hero-content',E('div','eyebrow','1956 · KAYALIOĞLUSPOR'),E('h1','','SARI KIRMIZI.',E('br'),'OMUZ OMUZA.'),E('p','','Kulübün, maçın, tribünün bir arada.'),button('Maç merkezine git',()=>go('matches'))));
 const quick=E('div','grid three',menu.filter(x=>['news','standings','players','tv','fans','sponsors'].includes(x[0])).map(([k,i,t])=>{const b=button('',()=>go(k),'quick');b.append(E('span','',i),t);return b}));
 return [hero,section(live?'Canlı maç':upcoming?'Sıradaki maç':latest?'Son maç':'Maç merkezi',m?matchCard(m):missing('Maç bilgisi bekleniyor','Fikstür eklendiğinde maç bilgileri burada görünecek.'),'matches'),section('Kulüp',quick),section('Son haberler',grid(sortDate(data.news).slice(0,2),article),'news')]
}
function matches(){const filtered=data.matches.filter(m=>matchFilter==='all'||m.status===matchFilter);return [heading('Maç merkezi','Fikstür, sonuçlar, canlı skor ve ilk 11.'),E('div','tabs',[['all','Tümü'],['live','Canlı'],['scheduled','Fikstür'],['finished','Sonuçlar']].map(([v,t])=>button(t,()=>{matchFilter=v;render()},matchFilter===v?'active':''))),grid(sortDate(filtered),matchCard)]}
function standings(){const rows=[...data.standings].sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf);return [heading('Puan durumu','Yönetim tarafından girilen lig tablosu.'),rows.length?E('div','table-wrap',E('table','',E('thead','',E('tr','',['#','Takım','O','G','B','M','A','Y','AV','P'].map(t=>E('th','',t)))),E('tbody','',rows.map((r,i)=>E('tr','',[i+1,r.team,r.played,r.won,r.drawn,r.lost,r.gf,r.ga,r.gf-r.ga,r.points].map(v=>E('td','',v))))))):missing('Puan tablosu bekleniyor'),E('p','meta','Sıralama: puan, averaj ve atılan gol. Lig özel averaj kuralları otomatik uygulanmaz.')]}
const initialSquad=[{"id":"squad-2026-1","name":"Mustafa Çakıcı","number":"","position":"Kaleci","bio":"Gol: 0","image":""},{"id":"squad-2026-2","name":"Ada Duran","number":"","position":"Kaleci","bio":"Gol: 0","image":""},{"id":"squad-2026-3","name":"Mehmet Pala","number":"31","position":"Kaleci","bio":"Gol: 0","image":""},{"id":"squad-2026-4","name":"Osman Çakır","number":"9","position":"Defans","bio":"Gol: 2","image":""},{"id":"squad-2026-5","name":"Emrecan Alkan","number":"16","position":"Defans","bio":"Gol: 2","image":""},{"id":"squad-2026-6","name":"Haktan Morgül","number":"22","position":"Defans","bio":"Gol: 1","image":""},{"id":"squad-2026-7","name":"Burak Küçükyaşar","number":"","position":"Defans","bio":"Gol: 0","image":""},{"id":"squad-2026-8","name":"Halil Akman","number":"","position":"Defans","bio":"Gol: 0","image":""},{"id":"squad-2026-9","name":"Süleyman Kazak","number":"4","position":"Defans","bio":"Gol: 0","image":""},{"id":"squad-2026-10","name":"Hamitcan Duman","number":"8","position":"Defans","bio":"Gol: 0","image":""},{"id":"squad-2026-11","name":"Yunus Emre Güngör","number":"5","position":"Defans","bio":"Gol: 0","image":""},{"id":"squad-2026-12","name":"Ege Naymancı","number":"","position":"Defans","bio":"Gol: 0","image":""},{"id":"squad-2026-13","name":"Emre Aydoğan","number":"","position":"Orta saha","bio":"Gol: 3","image":""},{"id":"squad-2026-14","name":"Furkan Okka","number":"6","position":"Orta saha","bio":"Gol: 2","image":""},{"id":"squad-2026-15","name":"Erol Bican","number":"20","position":"Orta saha","bio":"Gol: 1","image":""},{"id":"squad-2026-16","name":"Fırat Aydan","number":"25","position":"Forvet","bio":"Gol: 2","image":""},{"id":"squad-2026-17","name":"İsmail Çiftçi","number":"","position":"Forvet","bio":"Gol: 1","image":""},{"id":"squad-2026-18","name":"Atilla Yakıt","number":"17","position":"Forvet","bio":"Gol: 0","image":""},{"id":"squad-2026-19","name":"İsmet Ata Dalgıç","number":"10","position":"Forvet","bio":"Gol: 0","image":""},{"id":"squad-2026-20","name":"Mert Ayber","number":"2","position":"Forvet","bio":"Gol: 0","image":""},{"id":"squad-2026-21","name":"Kaan Berk Kanburoğlu","number":"7","position":"Forvet","bio":"Gol: 0","image":""},{"id":"squad-2026-coach","name":"Deniz Kerem Kaçar","number":"","position":"Teknik direktör","bio":"","image":""}];
function players(){const roster=data.players.length?data.players:initialSquad;return [heading('Takım kadrosu','Oyuncu profilleri ve mevkiler.'),grid(roster,r=>E('article','card',E('div','player',img(r.image,r.name)||E('div','player-placeholder',r.number||'KS'),E('div','',E('div','meta',r.number?'#'+r.number:'',r.position),E('h3','',r.name))),r.bio?E('p','',r.bio):null),'grid three')]}
const TV_CHANNEL='https://www.youtube.com/@kayalioglusportv';
const tvArchive=[
 {id:'fyFSvqkbQ6o',title:'Kayalıoğluspor- Gölmarmaraspor maç özeti',kind:'Maç özeti',duration:'2:54'},
 {id:'Ea1lCBg0kUE',title:'Turgutalp gençlik karşısında bulduğumuz gol',kind:'Gol',duration:'0:23'},
 {id:'lDqR5FCtG5Y',title:'Kayalıoğluspor-Gölmarmaraspor/ Manisa 1. Amatör 9. Hafta',kind:'Canlı yayın arşivi',duration:'2 sa 36 dk'}
];
function tvCard(v){
 const thumbnail=img('https://i.ytimg.com/vi/'+v.id+'/hqdefault.jpg','');
 const play=button('',()=>{
  const f=document.createElement('iframe');f.className='video';f.src='https://www.youtube-nocookie.com/embed/'+v.id+'?autoplay=1';f.title=v.title;f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';f.allowFullscreen=true;play.replaceWith(f);
 },'tv-play');
 play.setAttribute('aria-label',v.title+' oynat');
 play.append(thumbnail,E('span','tv-play-symbol','▶'),v.duration?E('span','tv-duration',v.duration):null);
 return E('article','card tv-card',play,E('div','meta',v.kind),E('h3','',v.title),link('YouTube’da izle','https://www.youtube.com/watch?v='+v.id));
}
function tv(){
 const {channel,video}=data.youtube;
 const featured=/^[\w-]{11}$/.test(video)&&!tvArchive.some(v=>v.id===video)?{id:video,title:'Kayalıoğluspor TV yayını',kind:'Öne çıkan yayın'}:null;
 return [heading('Kayalıoğluspor TV','Canlı karşılaşmalar ve maç özetleri.',link('YouTube kanalı',channel||TV_CHANNEL)),
 featured?section('Öne çıkan yayın',tvCard(featured)):null,
 section('Videolar',grid(tvArchive.filter(v=>v.kind!=='Canlı yayın arşivi'),tvCard)),
 section('Canlı yayın arşivi',grid(tvArchive.filter(v=>v.kind==='Canlı yayın arşivi'),tvCard)),
 E('div','card tv-links',link('Kanalın tüm videoları',TV_CHANNEL+'/videos'),link('Canlı yayınlar',TV_CHANNEL+'/streams'))]
}
function installation(){return [heading('Uygulamayı yükle','Kayalıoğluspor her zaman cebinde.'),E('div','card',E('h2','','Android / Chrome'),E('p','','Tarayıcı menüsünden Uygulamayı yükle veya Ana ekrana ekle seçeneğini kullan.'),installPrompt?button('Şimdi yükle',doInstall):null),section('iPhone / iPad',E('div','card',E('p','','Safari’de Paylaş düğmesine dokun. Ana Ekrana Ekle seçeneğini seç ve Ekle’ye bas.'))),section('Çevrimdışı kullanım',E('div','card',E('p','','İlk başarılı ziyaretten sonra uygulama ekranları ve son başarıyla alınan kulüp verileri internet olmadan da açılabilir. Canlı skor ve yönetim işlemleri internet gerektirir.')))]}
async function api(action,body){const r=await fetch('/api/club'+(action?'?action='+encodeURIComponent(action):''),{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:'same-origin',cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'İstek başarısız');return j}
async function refresh(){const beforeTV=JSON.stringify(data.youtube);try{const r=await api('');data=r.data;configured=r.configured;offline=false;loaded=true;try{localStorage.setItem('ks-public-v1',JSON.stringify(data))}catch{}}catch{offline=true;try{const saved=localStorage.getItem('ks-public-v1');if(saved)data=JSON.parse(saved)}catch{}}$('#connection').textContent=offline?' · Çevrimdışı / son kayıtlar':loaded&&!configured?' · Kurulum bekleniyor':'';if(page!=='admin'&&(page!=='tv'||beforeTV!==JSON.stringify(data.youtube)))render()}
function field(k,label,type='text',required=false,value=''){let input;if(Array.isArray(type)){input=E('select','',type.map(v=>{const o=E('option','',statuses[v]||v);o.value=v;return o}));input.value=value||type[0]}else if(type==='textarea'){input=E('textarea','');input.value=value??''}else{input=E('input','');input.type=type;input.value=value??'';if(type==='number'){input.min='0';input.max='9999';input.step='1'}}
 input.name=k;input.required=!!required;
 if(k==='image'){
  const file=E('input','');file.type='file';file.accept='image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';const status=E('span','meta','');const preview=img(value,'Görsel önizleme')||E('img','');preview.alt='Görsel önizleme';preview.hidden=!value;preview.width=120;
  file.addEventListener('change',async()=>{const selected=file.files[0];if(!selected)return;const submit=file.form?.querySelector('button[type=submit]');if(submit)submit.disabled=true;file.disabled=true;status.textContent='Yükleniyor…';try{
   if(selected.size>15000000)throw Error('En fazla 15 MB dosya seçin.');
   const bitmap=await createImageBitmap(selected);const canvas=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
   let encoded=canvas.toDataURL('image/webp',0.88);if(encoded.length>1300000)encoded=canvas.toDataURL('image/webp',0.65);if(encoded.length>1300000)throw Error('Görsel çok büyük; daha küçük bir dosya seçin.');
   const [header,base64]=encoded.split(',');const type=header.slice(5).split(';')[0];const result=await api('upload',{type,base64});input.value=location.origin+'/api/club?action=image&id='+result.id;preview.src=input.value;preview.hidden=false;status.textContent='Görsel yüklendi. Kaydet düğmesine basın.';
  }catch(e){status.textContent=e.message}finally{file.disabled=false;if(submit)submit.disabled=false;file.value=''}});
  return E('div','field',E('label','field',label,input),E('label','field','Telefondan görsel seç (JPG, PNG, WebP)',file),status,preview)
 }
 return E('label','field',label,input)}
function submitForm(fields,fn,label='Kaydet'){const f=E('form','form',fields);const b=E('button','',label);b.type='submit';f.append(b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{await fn(Object.fromEntries(new FormData(f)))}catch(err){toast(err.message)}finally{b.disabled=false}});return f}
async function saveContent(next){const r=await api('save',{data:next});data=r.data;try{localStorage.setItem('ks-public-v1',JSON.stringify(data))}catch{}toast('İçerik kaydedildi ve yayınlandı.');editId=null;render()}
function adminView(){
 if(!loaded||offline||!configured)return [heading('Yönetim paneli','Yetkili kulüp yöneticileri için.'),E('div','notice',offline?'Sunucuya bağlantı yok.':'Yönetim panelini etkinleştirmek için Vercel üzerinde veri tabanı ve yönetici parolası yapılandırılmalıdır.'),button('Bağlantıyı yeniden dene',async()=>{await refresh();render()},'outline')];
 if(!admin){const f=submitForm([field('password','Yönetici parolası','password',true)],async v=>{await api('login',v);admin=true;render();toast('Oturum açıldı.')},'Giriş yap');return [heading('Yönetim paneli','Yetkili kulüp yöneticileri için.'),E('div','card login-card',f)]}
 const tabs=E('div','tabs',Object.keys(schemas).map(k=>button(titles[k],()=>{editGroup=k;editId=null;render()},editGroup===k?'active':'')));
 const logout=button('Çıkış yap',async()=>{try{await api('logout',{});admin=false;render()}catch(e){toast(e.message)}},'outline');
 const current=editGroup==='youtube'?{...data.youtube,channel:data.youtube.channel||TV_CHANNEL}:data[editGroup].find(r=>r.id===editId)||{};
 const f=submitForm(schemas[editGroup].map(([k,l,t,r])=>field(k,l,t,r,current[k])),async values=>{
  const next=structuredClone(data);
  if(editGroup==='youtube')next.youtube=values;else{const id=editId||crypto.randomUUID();const row={id,...values};next[editGroup]=[...next[editGroup].filter(r=>r.id!==id),row]}
  await saveContent(next)
 },editGroup==='youtube'?'Yayın ayarlarını kaydet':editId?'Değişiklikleri yayınla':'Yeni kayıt yayınla');
 const bulk=editGroup==='players'?button('2026/27 kadrosunu toplu ekle',async()=>{if(!confirm('21 futbolcu ve teknik direktör eklensin mi? Mevcut kayıtlar korunur.'))return;try{const next=structuredClone(data);const rows=[["Mustafa Çakıcı","","Kaleci",0],["Ada Duran","","Kaleci",0],["Mehmet Pala","31","Kaleci",0],["Osman Çakır","9","Defans",2],["Emrecan Alkan","16","Defans",2],["Haktan Morgül","22","Defans",1],["Burak Küçükyaşar","","Defans",0],["Halil Akman","","Defans",0],["Süleyman Kazak","4","Defans",0],["Hamitcan Duman","8","Defans",0],["Yunus Emre Güngör","5","Defans",0],["Ege Naymancı","","Defans",0],["Emre Aydoğan","","Orta saha",3],["Furkan Okka","6","Orta saha",2],["Erol Bican","20","Orta saha",1],["Fırat Aydan","25","Forvet",2],["İsmail Çiftçi","","Forvet",1],["Atilla Yakıt","17","Forvet",0],["İsmet Ata Dalgıç","10","Forvet",0],["Mert Ayber","2","Forvet",0],["Kaan Berk Kanburoğlu","7","Forvet",0]];for(const [name,number,position,goals] of rows){if(!next.players.some(p=>p.name.trim().toLocaleLowerCase('tr')===name.toLocaleLowerCase('tr')))next.players.push({id:crypto.randomUUID(),name,number,position,bio:'Gol: '+goals,image:''})}if(!next.players.some(p=>p.name.trim().toLocaleLowerCase('tr')==='deniz kerem kaçar'))next.players.push({id:crypto.randomUUID(),name:'Deniz Kerem Kaçar',number:'',position:'Teknik direktör',bio:'UEFA C lisansı',image:''});await saveContent(next)}catch(e){toast(e.message)}},'outline'):null;
 const items=editGroup==='youtube'?[]:data[editGroup].map(r=>E('div','admin-row',E('strong','',r.title||r.name||r.team||r.home+' – '+r.away),E('div','form-actions',button('Düzenle',()=>{editId=r.id;render()},'secondary'),button('Sil',async()=>{if(!confirm('Bu kayıt kalıcı olarak silinsin mi?'))return;const next=structuredClone(data);next[editGroup]=next[editGroup].filter(x=>x.id!==r.id);try{await saveContent(next)}catch(e){toast(e.message)}},'danger'))));
 return [heading('Yönetim paneli','Değişiklikler bütün ziyaretçilere yayınlanır.',logout),tabs,E('div','card',E('div','section-top',E('h2','',titles[editGroup]),editId?button('İptal / yeni kayıt',()=>{editId=null;render()},'outline'):null),bulk,f),editGroup!=='youtube'?section('Mevcut kayıtlar',E('div','card',items.length?items:missing())):null]
}
function render(){nav();const components={home,matches,standings,players,tv,install:installation,admin:adminView,news:()=>[heading('Haberler','Kulüpten son gelişmeler.'),grid(sortDate(data.news),article)],fans:()=>[heading('Özmacırlar','Kayalıoğluspor taraftarının buluşma noktası.'),grid(data.fans,article)],sponsors:()=>[heading('Sponsorlarımız','Kulübe destek veren iş ortakları.'),grid(data.sponsors,r=>E('article','card',img(r.image,r.name),E('h3','',r.name),E('p','',r.description),link('Web sitesi',r.website)),'grid three')]};main.replaceChildren(...components[page]?.().filter(Boolean)||home())}
async function doInstall(){if(!installPrompt){go('install');return}try{await installPrompt.prompt();await installPrompt.userChoice}finally{installPrompt=null;$('#install').hidden=true;render()}}
$('#menu').addEventListener('click',()=>{$('#sidebar').classList.toggle('open');$('#menu').setAttribute('aria-expanded',String($('#sidebar').classList.contains('open')))});
$('.brand').addEventListener('click',()=>go('home'));$('#install').addEventListener('click',doInstall);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('#install').hidden=false;if(page==='install')render()});
window.addEventListener('appinstalled',()=>{installPrompt=null;$('#install').hidden=true;toast('Uygulama yüklendi.')});
window.addEventListener('online',refresh);window.addEventListener('offline',()=>{offline=true;$('#connection').textContent=' · Çevrimdışı';});
page=location.hash.slice(1)||'home';if(!menu.some(x=>x[0]===page))page='home';render();
(async()=>{await refresh();if(configured)try{admin=(await api('session')).authenticated}catch{}if(page==='admin')render()})();
setInterval(()=>{if(page!=='admin'&&navigator.onLine)refresh()},15000);
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
