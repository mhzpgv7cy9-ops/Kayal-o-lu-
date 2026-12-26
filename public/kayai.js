import {fixtureIntent} from './kayai-fixtures.js?v=125';
import {ruleAnswer} from './kayai-rules.js';
import {leagueIntent,externalLeagueContext} from './kayai-league.js';
const officialStandings='https://manisaaskf.com.tr/puan-durumlari?group=28&league=4&season=1';
const officialFixtures='https://manisaaskf.com.tr/fikstur?group=28&league=4&season=1';
const clubSource='https://beinsports.com.tr/haber/bein-squad-projesiyle-amatorlukten-profesyonellige-gectik';
const normalize=v=>String(v||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
const club=v=>normalize(v).includes('kayalioglu');
const formatDate=v=>{const s=String(v||'');const m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);return m?m[3]+'.'+m[2]+'.'+m[1]+(m[4]?' · '+m[4]+'.'+m[5]+' TSİ':''):'Tarih açıklanmadı'};
const source=(title,url)=>({title,url});
const local=(answer,sources)=>({mode:'club',answer,sources});
const appSource=(title,page)=>source(title,'https://kayaliogluspor.vercel.app/#'+page);
export function localAnswer(question,{matches=[],standings=[],official,news=[],roster=[],sponsors=[],academy=[],store=[],youtube={},now=Date.now()}={}){
 if(fixtureIntent(question))return null;
 const raw=normalize(question).trim().replace(/[?!.]+$/,'').trim();
 const rules=ruleAnswer(question);if(rules)return rules;
 if(externalLeagueContext(raw))return null;
 const aliases=[
  [/^(?:tek|tekni|teknik|teknik dir(?:ekt(?:o(?:r)?)?)?|antr(?:en(?:o(?:r)?)?)?)$/,'teknik direktor kim'],
  [/^(?:sir|sira|siradaki|sonraki|gelecek|mac|maci|fikstur|fikst|ne zaman)$/,'siradaki mac ne zaman'],
  [/^(?:son|sonu|sonuc|skor|son mac|mac sonucu)$/,'son mac sonucu'],
  [/^(?:pu|pua|puan|puan d|puan du|siralama|kacinci)$/,'puan durumu'],
  [/^(?:kad|kadr|kadro|futbolcu|oyuncu|oyuncular|futbolcular)$/,'kadro kimler'],
  [/^(?:spon|spons|sponso|sponsor|sponsorlar)$/,'sponsorlar kim'],
  [/^(?:aka|akad|akade|akadem|akademi)$/,'akademi'],
  [/^(?:tv|yout|youtu|youtube|yayin)$/,'youtube'],
  [/^(?:haber|haberler|son haberler)$/,'son haber'],
  [/^(?:kurulus|tarihce|renk|renkler|arma)$/,'kayalioglu '+raw]
 ];
 const q=aliases.find(([pattern])=>pattern.test(raw))?.[1]||raw;
 if(/(teknik direktor|antrenor|hoca|teknik ekip)/.test(q)&&!/(rakib|rakip|karabulut|golmarmara|akhisar 1922|karakurt|kirka[gğ]ac|turgutalp)/.test(q)){
  const coaches=roster.filter(r=>r.coach);if(coaches.length)return local(''+coaches.map(r=>r.name+' — '+r.position).join('; ')+'.',[appSource('Takım kadrosu · Teknik ekip','players')]);
 }
 const players=roster.filter(r=>!r.coach);
 const exact=players.find(r=>normalize(r.name).length>=5&&q.includes(normalize(r.name)));
 const candidates=!exact&&raw.length>=3&&raw.split(/\s+/).length<=3?players.filter(r=>{const n=normalize(r.name);return n.startsWith(raw)||n.split(/\s+/).some(word=>word===raw)}):[];
 if(candidates.length>1)return local('Bu isimle birden fazla futbolcu kayıtlı. Hangisini kastediyorsun?\n'+candidates.map(r=>r.name).join('\n'),[appSource('Oyuncu profilleri','players')]);
 const player=exact||(candidates.length===1?candidates[0]:null);
 if(player){const stats=player.confirmedStats||{},parts=[player.name+' — '+(player.position||'Mevki teyit bekliyor')+'.'];if(player.number)parts.push('Kayıtlı forma numarası: '+player.number+'.');if(player.bio)parts.push(player.bio);if(/gol/.test(q))parts.push('Teyitli gol kaydı: '+(stats.goals==null?'Henüz doğrulanmadı':'en az '+stats.goals)+'.');return local(parts.join('\n'),[appSource('Oyuncu profilleri','players')])}
 if(/(kadro|futbolcu|oyuncu|kaleci)/.test(q)&&!/(rakip|karabulut|golmarmara|akhisar 1922|karakurt|kirka[gğ]ac|turgutalp|ilk 11|ilk on bir|mac kadrosu)/.test(q)&&players.length){
  const filtered=/kaleci/.test(q)?players.filter(r=>/kaleci/i.test(r.position)):players;
  if(filtered.length){const all=/isim|kimler|liste|kadro|kaleci/.test(q);return local('Kulüp uygulamasında '+filtered.length+' '+(/kaleci/.test(q)?'kaleci':'A takım futbolcusu')+' kayıtlı.'+(all?'\n'+filtered.map(r=>r.name+(r.position?' · '+r.position:'')).join('\n'):'')+'\nBu liste maç günü kadrosu değildir.',[appSource('Oyuncular','players')])}
 }
 if(/sponsor/.test(q)&&sponsors.length)return local('Kulüp uygulamasında kayıtlı sponsorlar:\n'+sponsors.map(r=>r.name).filter(Boolean).join('\n'),[appSource('Sponsorlar','sponsors')]);
 if(/(akademi|futbol okulu)/.test(q)&&academy.length)return local('Kayıtlı futbol akademisi programları:\n'+academy.map(r=>[r.title,r.schedule,r.venue].filter(Boolean).join(' · ')).join('\n'),[appSource('Futbol akademisi','academy')]);
 if(/(forma|store|magaza|urun)/.test(q)&&!/(forma no|forma numara|giy|giydi|giye|forma ile|formayla|formasi ile|formayla|mac|karsilas)/.test(q)&&(/^(forma|formalar)$/.test(q)||/(store|magaza|urun|fiyat|satin|stok|beden|siparis)/.test(q))&&store.length)return local('Kulüp mağazasındaki ürünler:\n'+store.map(r=>[r.title,r.price].filter(Boolean).join(' · ')).join('\n'),[appSource('Store','store')]);
 if(/(youtube|kayaliogluspor tv|canli yayin)/.test(q)&&youtube.channel)return local('Kayalıoğluspor TV yayınlarına kulüp uygulamasının TV bölümünden ulaşabilirsin.',[appSource('Kayalıoğluspor TV','tv'),source('YouTube kanalı',youtube.channel)]);

 if(/(kurulus|kuruldu|kos? kac yil|tarihce|renkleri|arma)/.test(q)&&/(kayalioglu|kulup|takim)/.test(q))return local('Kayalıoğluspor 1956 yılında kuruldu. Kulübümüzün renkleri sarı ve kırmızıdır.',[source('beIN SPORTS · kulüp tarihi',clubSource)]);
 if(/(rakip|diger takim|gruptaki|akhisar grubu|grubun)/.test(q)&&/(puan|siralama|lider|kacinci|kimler|rakiplerimiz kim)/.test(q)&&standings.length){
  const rows=standings.filter(r=>r.team&&(!/rakip|diger takim/.test(q)||!club(r.team)));
  return local('Manisa 1. Amatör Lig · Akhisar grubu:\n'+rows.map(r=>r.team+(Number.isFinite(r.points)?' · '+r.points+' puan':'')).join('\n'),[source('Manisa ASKF · Puan durumu',officialStandings)]);
 }
 if(/(puan|siralama|kacinci|lider)/.test(q)&&!/(gecmis|202[0-5]|hafta\s*\d)/.test(q)){
  const rows=standings.filter(r=>r.team),i=rows.findIndex(r=>club(r.team));if(i<0)return null;
  const r=rows[i],federation=official?.standings||[],officialIdx=federation.findIndex(r=>club(r.team)),fresh=official?.standingsAvailable&&official.standingsUpdatedAt&&officialIdx===i&&federation[officialIdx]?.points===r.points;
  return local((fresh?'Manisa ASKF tablosuna göre ':'Uygulamadaki son kayıtlı tabloda ')+'Kayalıoğluspor '+r.points+' puanla '+(i+1)+'. sırada. '+(fresh?'Tablonun güncelleme bilgisi: '+String(official.standingsUpdatedAt).replace('T',' ').slice(0,16)+'.':'Bu kayıt canlı olarak doğrulanmış değildir.'),[source('Manisa ASKF · Puan durumu',officialStandings)]);
 }
 const rows=matches.filter(m=>club(m.home)||club(m.away));
 const opponents=rows.map(m=>club(m.home)?m.away:m.home).filter(Boolean);
 const namedOpponent=opponents.find(n=>normalize(n).length>4&&q.includes(normalize(n)));
 if(namedOpponent&&/(mac|karsilas|fikstur|sonuc|skor)/.test(q)){
  const relevant=rows.filter(m=>normalize(club(m.home)?m.away:m.home)===normalize(namedOpponent));
  const selected=/(sonuc|skor|bitti|biten|kacti)/.test(q)?relevant.filter(m=>m.status==='finished'&&m.homeScore!=null&&m.awayScore!=null).sort((a,b)=>b.date.localeCompare(a.date))[0]:relevant.filter(m=>m.status==='scheduled'&&Date.parse(m.date+(m.date?.endsWith('Z')||/[+-]\d\d:\d\d$/.test(m.date)?'':'+03:00'))>=now-3*3600000).sort((a,b)=>a.date.localeCompare(b.date))[0];
  if(selected)return local(''+selected.home+(selected.status==='finished'?' '+selected.homeScore+' – '+selected.awayScore+' ':' – ')+selected.away+'\n'+formatDate(selected.date)+(selected.venue?' · '+selected.venue:'')+'.',[appSource('Maç merkezi','matches')]);
 }

 if(/(siradaki|sonraki|gelecek|maci? ne zaman|rakip kim|kiminle)/.test(q)){
  const m=rows.filter(m=>m.status==='scheduled'&&Date.parse(m.date+(m.date?.endsWith('Z')||/[+-]\d\d:\d\d$/.test(m.date)?'':'+03:00'))>=now-3*3600000).sort((a,b)=>a.date.localeCompare(b.date))[0];if(!m)return null;
  return local('Sıradaki maç: '+m.home+' – '+m.away+'\n'+formatDate(m.date)+(m.venue?' · '+m.venue:'')+'.\nKesin maç programı için Manisa ASKF duyurusunu kontrol edin.',[source('Manisa ASKF · Fikstür',officialFixtures)]);
 }
 if(/(son mac|en son mac|son sonuc|son galibiyet)/.test(q)){
  const m=rows.filter(m=>m.status==='finished'&&m.homeScore!=null&&m.awayScore!=null).sort((a,b)=>b.date.localeCompare(a.date))[0];if(!m)return null;
  return local('Son maç: '+m.home+' '+m.homeScore+' – '+m.awayScore+' '+m.away+'\n'+formatDate(m.date)+'.',[source('Manisa ASKF · Fikstür ve maç sonuçları',officialFixtures)]);
 }
 if(/(son haber|kulup haber)/.test(q)){
  const rows=news.filter(n=>n.title&&n.date).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);if(!rows.length)return null;
  return local('Uygulamadaki son haber başlıkları:\n'+rows.map(r=>formatDate(r.date)+' · '+r.title).join('\n'),[]);
 }
 return null;
}
// Exact text first, then narrowly equivalent phrasing. Do not use arbitrary fuzzy
// matching: a question about a rival, a future fixture or a different fact must not
// inherit a correction for another question.
const memoryText=q=>normalize(q).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\benson\b/g,'en son').trim().replace(/\s+/g,' ');
export function memoryIntent(question){
 let q=memoryText(question).replace(/^(kayaliogluspor|kayalioglu spor|takimimiz)\s+/,'').trim();
 // Explicit or implied most recent match shirt; only match bounded variants.
 if(/^(?:(?:en )?son (?:mac(?:ta|imizda)? )?forma(?:miz|yi|si)?|son giyilen forma)$/.test(q))return 'last-worn-kit';
 if(/^(?:(?:en )?son(?: mac(?:ta|imizda)?| karsilasmada)? )?(?:hangi (?:forma(?:yi|yla| ile|si|sini)?|renk(?:te)? forma(?:yi|yla| ile)?)) (?:giydik|giydi|giyildi|oynadik|oynadi|sahaya ciktik|sahaya cikti)(?: acaba)?$/.test(q)||
    /^(?:en )?son (?:giydigimiz|giydigi) forma (?:hangisi|ne|neydi|hangisiydi)$/.test(q)||
    /^(?:en )?son (?:macta|macimizda) (?:hangi forma|forma rengi) (?:neydi|hangisiydi)$/.test(q))return 'last-worn-kit';
 return null;
}
export function recalledAnswer(question,knowledge=[]){
 const sought=memoryText(question);if(!sought)return null;
 const approved=Array.isArray(knowledge)?knowledge.filter(k=>typeof k.question==='string'&&typeof k.answer==='string'&&k.approvedAt):[];
 const direct=approved.filter(k=>memoryText(k.question)===sought);
 const intent=memoryIntent(question);
 const equivalent=intent?approved.filter(k=>memoryIntent(k.question)===intent):[];
 const found=(intent?[...direct,...equivalent]:direct).sort((a,b)=>String(b.approvedAt).localeCompare(String(a.approvedAt)))[0];
 if(!found)return null;
 return {mode:'memory',answer:found.answer,checkedAt:found.approvedAt,sources:found.source?[source('Onaylanan bilgi · kaynak',found.source)]:[]};
}
export function kayaiView({E,button,link,go,getPublicData,fetcher=fetch}){
 const status=E('p','kayai-status','Web araştırması durumu kontrol ediliyor…');status.setAttribute('role','status');
 const output=E('div','kayai-output');output.setAttribute('role','log');output.setAttribute('aria-label','kayAI sohbet geçmişi');output.setAttribute('aria-live','polite');
 const input=E('textarea','kayai-question');input.placeholder='Kayalıoğluspor hakkında ne merak ediyorsun?';input.maxLength=300;input.rows=1;input.required=true;input.setAttribute('aria-label','Sorunuz');
 const submit=E('button','kayai-submit','Sor');submit.type='button';
 const form=E('form','kayai-form',input,submit);
 const feedback=E('p','kayai-feedback');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const learning=E('div','kayai-learning');
 const mascot=E('img','kayai-mascot-image');mascot.src='/media/kayai-mascot.svg';mascot.alt='kayAI maskotu';mascot.decoding='async';
 const fullMascot=E('img','kayai-full-mascot');fullMascot.src=mascot.src;fullMascot.alt='Kayalıoğluspor armalı kayAI maskotu';fullMascot.loading='lazy';
 const preview=E('details','kayai-mascot-preview',E('summary','','Maskotu gör'),fullMascot);
 const intro=E('div','kayai-intro',E('div','kayai-banner',E('span','kayai-mascot',mascot),E('div','',E('h2','','kayAI'),E('p','','Sarı-kırmızının bilgi asistanı'))),preview,E('p','kayai-learning-notice','kayAI geliştirme ve öğrenme aşamasındadır. Her sorunuza doğru cevap vermeyebilir.'),status,E('p','meta','Kişisel bilgi paylaşmayın. Web araştırmasında sorunuz Tavily ve Groq hizmetlerine iletilebilir.'));
 const thread=E('div','kayai-thread',intro,output,learning);
 const box=E('section','card kayai-card kayai-chat',thread,E('div','kayai-composer',feedback,form));
 const turns=[];let lastQuestion='';
 let available=false,knowledge=[],requestSequence=0;
 async function refreshKnowledge(){
  const sequence=++requestSequence;
  try{
   const r=await fetcher('/api/kayai?memory=1',{cache:'no-store',signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error('memory unavailable');
   const j=await r.json();if(sequence!==requestSequence)return false;
   available=j?.webAvailable===true;
   if(!Array.isArray(j?.knowledge)||j.memoryAvailable===false)throw Error('memory unavailable');
   knowledge=j.knowledge;status.textContent=available?'Sorunu yazabilirsin.':'Kulüp bilgileri hazır; web araştırması henüz etkin değil';return true;
  }catch{if(sequence===requestSequence){status.textContent='Kulüp hafızası şu anda yenilenemiyor.';available=false}return false}
 }
 void refreshKnowledge();
 function renderAnswer(reply,result,notice='',login=false){
  const label=result.mode==='web'?'WEB ARAŞTIRMASI · TAVILY + GROQ':result.mode==='tavily'?'WEB ARAŞTIRMASI · TAVILY YAPAY ZEKÂ ÖZETİ':result.mode==='web-results'?'WEB ARAMASI · KAYNAK ALINTILARI':result.mode==='official-rule'?'IFAB · FUTBOL OYUN KURALLARI':result.mode==='official'?'RESMÎ FUTBOL KAYITLARI':result.mode==='memory'?'KAYAI HAFIZASI · KULÜP ONAYLI BİLGİ':'KULÜP KAYITLARI · WEB ARAMASI DEĞİL';
  const refs=(Array.isArray(result.sources)?result.sources:[]).slice(0,4).map(s=>{try{const u=new URL(s.url);if(u.protocol!=='https:'||u.username||u.password)return null;return link(s.title||u.hostname,u.href)}catch{return null}}).filter(Boolean);
  const details=E('details','kayai-answer-details',E('summary','','Kaynak ve ayrıntılar'),E('span','meta kayai-mode',label),result.mode==='tavily'?E('p','meta','Tavily’nin otomatik özeti. Kaynakları ayrıca kontrol edin.'):null,result.checkedAt?E('p','meta','Kontrol: '+new Date(result.checkedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})):null,refs.length?E('div','kayai-sources',...refs):null);
  const card=E('article','kayai-answer',E('p','kayai-text',result.answer),details);
  reply.replaceChildren(...[notice?E('p','kayai-status',notice):null,card,login?button('Taraftar hesabına giriş',()=>go('membership'),'outline'):null].filter(Boolean));
 }
 const ask=async e=>{
  e?.preventDefault?.();if(submit.disabled)return;const q=input.value.trim();if(q.length<2){feedback.textContent='Lütfen bir kelime veya soru yazın.';input.focus();return}
  if(/[<>]|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ .()-]*){10,}/i.test(q)){feedback.textContent='Bağlantı veya kişisel bilgi paylaşmayın.';return}
  // Move the submitted question into the transcript immediately. The draft
  // field is independent, and can be used while this response is pending.
  lastQuestion=q;input.value='';input.blur?.();feedback.textContent='Soru alındı…';
  const reply=E('div','kayai-reply',E('p','kayai-thinking','kayAI yanıt hazırlıyor…'));
  const turn=E('div','kayai-turn',E('p','kayai-user-message',q),reply);
  turns.push(turn);output.replaceChildren(...turns);
  const scrollLatest=()=>{if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{thread.scrollTop=thread.scrollHeight})};
  scrollLatest();
  let localResult=null;try{localResult=localAnswer(q,getPublicData())}catch{feedback.textContent='Kulüp kayıtları okunamadı; web erişimi kontrol ediliyor.'}
  const bringAnswer=()=>{if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{reply.scrollIntoView?.({block:'nearest',behavior:'auto'})})};
  submit.disabled=true;submit.textContent='…';
  const fallback=(notice,login=false)=>{
   if(localResult){renderAnswer(reply,localResult,notice,login);return}
   reply.replaceChildren(...[E('p','kayai-text',notice),login?button('Taraftar hesabına giriş',()=>go('membership'),'outline'):null,link('Manisa ASKF',officialFixtures),link('Manisa’dan','https://manisadan.com/')].filter(Boolean));
  };
  try{
   // Every question refreshes the approved database, even if a club answer already exists.
   // A moderator's correction has priority and does not consume web search credits.
   const fresh=await refreshKnowledge();
   const recalled=fixtureIntent(q)?null:recalledAnswer(q,knowledge);if(recalled){renderAnswer(reply,recalled,fresh?'':'Kulüp hafızasının son kayıtlı yanıtı.');feedback.textContent='Yanıt hazır ✓';return}
   if(localResult){renderAnswer(reply,localResult,fresh?'':'Kulüp hafızası şu anda yenilenemedi.');feedback.textContent='Yanıt hazır ✓';return}
   if(q.length<3){feedback.textContent='Bir iki harf daha yazarsan yardımcı olabilirim.';reply.replaceChildren(E('p','kayai-text','Bir iki harf daha yazarsan yardımcı olabilirim.'));return}
   if(!available&&!leagueIntent(q)&&!fixtureIntent(q)){fallback('Bu soruyu yanıtlamak için internet araştırması gerekiyor. Kulüp bilgileri ve ilgili resmî kaynaklara buradan ulaşabilirsin.');return}
   submit.textContent='…';
   const r=await fetcher('/api/kayai',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q}),cache:'no-store',signal:AbortSignal.timeout(26000)});const j=await r.json();
   if(!r.ok){
    if(j.code==='MONTHLY_QUOTA'){const alert=E('p','kayai-quota-alert','Aylık ücretsiz kotanızı doldurdunuz.');alert.setAttribute('role','alert');reply.replaceChildren(alert);if(localResult)renderAnswer(reply,localResult,'Aylık ücretsiz kotanızı doldurdunuz.');return}
    fallback(j.error||'Web araştırması yapılamadı.',r.status===401);return
   }
   renderAnswer(reply,j);
  }catch{fallback('Web araştırması yapılamadı. Daha sonra yeniden deneyin.')}finally{submit.disabled=false;submit.textContent='Sor';if(feedback.textContent==='Soru alındı…')feedback.textContent='Yanıt hazır ✓';bringAnswer()}
 };
 // Real click works for keyboard and mouse; touchend handles iPhone taps directly.
 // A gesture that moves or lasts too long is not a tap. Suppress the synthesized click.
 let touch=null,lastTouch=0;
 submit.addEventListener('touchstart',e=>{const t=e.touches?.[0];touch=e.touches?.length===1&&t?{x:t.clientX,y:t.clientY,at:Date.now()}:null},{passive:true});
 submit.addEventListener('touchmove',e=>{const t=e.touches?.[0];if(touch&&(!t||Math.abs(t.clientX-touch.x)>10||Math.abs(t.clientY-touch.y)>10))touch=null},{passive:true});
 submit.addEventListener('touchcancel',()=>{touch=null},{passive:true});
 submit.addEventListener('touchend',e=>{const t=e.changedTouches?.[0],start=touch;touch=null;if(!start||!t||Math.abs(t.clientX-start.x)>10||Math.abs(t.clientY-start.y)>10||Date.now()-start.at>650)return;e.preventDefault();lastTouch=Date.now();void ask(e)},{passive:false});
 submit.addEventListener('click',e=>{if(Date.now()-lastTouch<700&&e.detail!==0){e.preventDefault();return}return ask(e)});
 form.addEventListener('submit',e=>{e.preventDefault();return ask(e)});
 input.addEventListener('input',()=>{if(!submit.disabled){feedback.textContent=''}});
 const openLearning=button('kayAI’ye doğru bilgi öner / yanıtı düzelt',()=>{
  const question=E('textarea','kayai-learning-input');question.value=lastQuestion||input.value.trim();question.maxLength=300;question.rows=2;question.placeholder='Kamuya açık soru';question.setAttribute('aria-label','Önerilen sorunuz');
  const answer=E('textarea','kayai-learning-input');answer.rows=3;answer.maxLength=1000;answer.placeholder='Bildiğiniz doğru Türkçe yanıt';answer.setAttribute('aria-label','Önerilen doğru yanıt');
  const src=E('input','kayai-learning-input');src.type='url';src.placeholder='Resmî kaynak bağlantısı (isteğe bağlı)';src.setAttribute('aria-label','Kaynak bağlantısı');
  const result=E('p','kayai-feedback');result.setAttribute('role','status');
  const send=button('Bilgiyi incelemeye gönder',async()=>{if(send.disabled)return;send.disabled=true;result.textContent='Öneri gönderiliyor…';try{const r=await fetcher('/api/kayai',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'suggest',question:question.value.trim(),answer:answer.value.trim(),source:src.value.trim()}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok){result.textContent=j.error||'Öneri gönderilemedi.';if(r.status===401)learning.append(button('Taraftar hesabına giriş',()=>go('membership'),'outline'));return}result.textContent='Teşekkürler! Önerin kulüp onayına gönderildi. Onaylanırsa kayAI hafızasına eklenecek.';answer.value='';question.value='';src.value=''}catch{result.textContent='Öneri gönderilemedi. Daha sonra tekrar deneyin.'}finally{send.disabled=false}});
  learning.replaceChildren(E('h3','','kayAI’yi geliştirmeye yardım et'),E('p','meta','Yalnızca kamuya açık futbol ve kulüp bilgisi gönder. Önerin yetkili yönetici tarafından görülür, onaylanırsa herkese açık kayAI hafızasında kullanılabilir. Normal sorular otomatik kaydedilmez.'),question,answer,src,send,result,button('Vazgeç',()=>learning.replaceChildren(openLearning),'outline'));if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>learning.scrollIntoView({block:'nearest'}));
 },'outline');
 learning.replaceChildren(openLearning);
 return box;
}
export function kayaiMemoryAdmin({E,button,toast,fetcher=fetch}){
 const box=E('section','card kayai-card',E('h2','','kayAI öğrenme ve hafıza'),E('p','meta','Yalnızca kamuya açık ve doğrulanmış bilgiler yayımlayın. Onaylanan yanıt aynı soruda uygulama ve web sonuçlarından önce gösterilir. Güncel maç ve kadro verilerini ilgili yönetim bölümünden de düzeltin. Bekleyen öneriler 30 gün sonra inceleme listesinden çıkar.'));
 const notice=E('p','kayai-feedback');notice.setAttribute('role','status');const pendingBox=E('div',''),publishedBox=E('div','');
 const diagnostic=E('p','kayai-feedback');diagnostic.setAttribute('role','status');
 const testConnection=button('Yapay zekâ bağlantısını kontrol et',async()=>{if(testConnection.disabled)return;testConnection.disabled=true;diagnostic.textContent='Bağlantı kontrol ediliyor…';try{const r=await fetcher('/api/kayai?memory=diagnostics',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000)}),j=await r.json();if(!r.ok)throw Error(j.error||'Kontrol gerçekleştirilemedi.');const g=j.groq||{};diagnostic.textContent=!g.configured?'Groq bağlantısı henüz yapılandırılmamış.':g.http===401||g.http===403?'Groq API anahtarı kabul edilmedi (HTTP '+g.http+').':g.http===200&&g.modelAvailable?'Groq bağlantısı ve model erişimi doğrulandı.':g.http===200?'Groq bağlantısı açık; seçili model erişilebilir değil.':'Groq bağlantısı şu anda doğrulanamadı (HTTP '+(g.http||'bağlantı')+').';if(!j.freeVerified)diagnostic.textContent+=' Ücretsiz kullanım onayı da kontrol edilmeli.'}catch(e){diagnostic.textContent=e.message}finally{testConnection.disabled=false}},'outline');box.append(testConnection,diagnostic);

 const request=async(action,fields={})=>{const r=await fetcher('/api/kayai'+(action?'':'?memory=admin'),{method:action?'POST':'GET',credentials:'same-origin',cache:'no-store',...(action?{headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})}:{}),signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok)throw Error(j.error||'Hafıza işlemi başarısız.');return j};
 const act=async(action,fields)=>{try{await request(action,fields);toast('kayAI hafızası güncellendi.');await load()}catch(e){notice.textContent=e.message}};
 function editor(row={},pending=false){const question=E('textarea','kayai-learning-input'),answer=E('textarea','kayai-learning-input'),src=E('input','kayai-learning-input');question.value=row.question||'';answer.value=row.answer||'';src.value=row.source||'';question.placeholder='Onaylanacak soru';question.maxLength=300;question.rows=2;answer.placeholder='Doğrulanmış Türkçe yanıt';answer.maxLength=1000;answer.rows=4;src.type='url';src.placeholder='Resmî kaynak HTTPS bağlantısı (isteğe bağlı)';
 const save=button(pending?'Onayla ve hafızaya ekle':'Bilgiyi onayla ve yayımla',async()=>{if(save.disabled)return;save.disabled=true;try{await act('approve',{id:pending?row.id:'',question:question.value.trim(),answer:answer.value.trim(),source:src.value.trim()});if(!pending&&!row.id){question.value='';answer.value='';src.value=''}}finally{save.disabled=false}});
 return E('div','card kayai-memory-card',question,answer,src,save,pending?button('Reddet',()=>act('reject',{id:row.id}),'outline'):row.id?button('Hafızadan kaldır',()=>act('delete',{id:row.id}),'outline'):null)
 }
 async function load(){notice.textContent='Bilgiler yükleniyor…';try{const j=await request();pendingBox.replaceChildren(E('h3','','Onay bekleyen öneriler · '+j.pending.length),...j.pending.map(r=>editor(r,true)),...(!j.pending.length?[E('p','meta','Henüz öneri yok.')]:[]));publishedBox.replaceChildren(E('h3','','Öğrenilen bilgiler · '+j.knowledge.length),...j.knowledge.map(r=>editor(r,false)),...(!j.knowledge.length?[E('p','meta','Henüz kayıt yok. Yeni bilgi ekleyebilirsin.')]:[]));notice.textContent=''}catch(e){notice.textContent=e.message}}
 box.append(E('h3','','Elle yeni bilgi ekle'),editor(),notice,pendingBox,publishedBox);void load();return box;
}
