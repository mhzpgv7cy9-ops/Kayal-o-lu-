const officialStandings='https://manisaaskf.com.tr/puan-durumlari?group=28&league=4&season=1';
const officialFixtures='https://manisaaskf.com.tr/fikstur?group=28&league=4&season=1';
const clubSource='https://beinsports.com.tr/haber/bein-squad-projesiyle-amatorlukten-profesyonellige-gectik';
const normalize=v=>String(v||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
const club=v=>normalize(v).includes('kayalioglu');
const formatDate=v=>{const s=String(v||'');const m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);return m?m[3]+'.'+m[2]+'.'+m[1]+(m[4]?' · '+m[4]+'.'+m[5]+' TSİ':''):'Tarih açıklanmadı'};
const source=(title,url)=>({title,url});
const local=(answer,sources)=>({mode:'club',answer,sources});
export function localAnswer(question,{matches=[],standings=[],official,news=[],now=Date.now()}={}){
 const q=normalize(question);
 if(/(kurulus|kuruldu|kos? kac yil|tarihce|renkleri|arma)/.test(q)&&/(kayalioglu|kulup|takim)/.test(q))return local('Kayalıoğluspor 1956 yılında kuruldu. Kulübümüzün renkleri sarı ve kırmızıdır.',[source('beIN SPORTS · kulüp tarihi',clubSource)]);
 if(/(puan|siralama|kacinci|lider)/.test(q)&&!/(gecmis|202[0-5]|hafta\s*\d)/.test(q)){
  const rows=standings.filter(r=>r.team),i=rows.findIndex(r=>club(r.team));if(i<0)return null;
  const r=rows[i],federation=official?.standings||[],officialIdx=federation.findIndex(r=>club(r.team)),fresh=official?.standingsAvailable&&official.standingsUpdatedAt&&officialIdx===i&&federation[officialIdx]?.points===r.points;
  return local((fresh?'Manisa ASKF tablosuna göre ':'Uygulamadaki son kayıtlı tabloda ')+'Kayalıoğluspor '+r.points+' puanla '+(i+1)+'. sırada. '+(fresh?'Tablonun güncelleme bilgisi: '+String(official.standingsUpdatedAt).replace('T',' ').slice(0,16)+'.':'Bu kayıt canlı olarak doğrulanmış değildir.'),[source('Manisa ASKF · Puan durumu',officialStandings)]);
 }
 const rows=matches.filter(m=>club(m.home)||club(m.away));
 if(/(siradaki|sonraki|gelecek|mac ne zaman|rakip kim|kiminle)/.test(q)){
  const m=rows.filter(m=>m.status==='scheduled'&&Date.parse(m.date+(m.date?.endsWith('Z')||/[+-]\d\d:\d\d$/.test(m.date)?'':'+03:00'))>=now-3*3600000).sort((a,b)=>a.date.localeCompare(b.date))[0];if(!m)return null;
  return local('Uygulamaya kayıtlı sıradaki maç: '+m.home+' – '+m.away+'\n'+formatDate(m.date)+(m.venue?' · '+m.venue:'')+'.\nKesin maç programı için Manisa ASKF duyurusunu kontrol edin.',[source('Manisa ASKF · Fikstür',officialFixtures)]);
 }
 if(/(son mac|en son mac|son sonuc|son galibiyet)/.test(q)){
  const m=rows.filter(m=>m.status==='finished'&&m.homeScore!=null&&m.awayScore!=null).sort((a,b)=>b.date.localeCompare(a.date))[0];if(!m)return null;
  return local('Uygulamaya kayıtlı son sonuç: '+m.home+' '+m.homeScore+' – '+m.awayScore+' '+m.away+'\n'+formatDate(m.date)+'.',[source('Manisa ASKF · Fikstür ve maç sonuçları',officialFixtures)]);
 }
 if(/(son haber|kulup haber)/.test(q)){
  const rows=news.filter(n=>n.title&&n.date).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);if(!rows.length)return null;
  return local('Uygulamadaki son haber başlıkları:\n'+rows.map(r=>formatDate(r.date)+' · '+r.title).join('\n'),[]);
 }
 return null;
}
export function kayaiView({E,button,link,go,getPublicData,fetcher=fetch}){
 const status=E('p','kayai-status','Web araştırması durumu kontrol ediliyor…');status.setAttribute('role','status');
 const output=E('div','kayai-output');output.setAttribute('aria-live','polite');
 const input=E('textarea','kayai-question');input.placeholder='Kayalıoğluspor hakkında ne merak ediyorsun?';input.maxLength=300;input.rows=3;input.required=true;input.setAttribute('aria-label','Sorunuz');
 const submit=E('button','kayai-submit','Sor');submit.type='submit';
 const form=E('form','kayai-form',input,submit);
 const examples=E('div','kayai-examples',...['Sıradaki maç ne zaman?','Kayalıoğluspor kaç puanda?','Son maç sonucu nedir?','Ofsayt kuralı nedir?'].map(q=>button(q,()=>{input.value=q;input.focus()},'outline')));
 const box=E('section','card kayai-card',E('div','kayai-banner',E('span','kayai-symbol','✦'),E('div','',E('h2','','kayAI'),E('p','','Sarı-kırmızının bilgi asistanı'))),status,E('p','meta','Kulüp kayıtları ve kaynak bağlantılarıyla yanıt. Yapay zekâ yanılabilir; kişisel bilgi paylaşmayın. Web modunda sorunuz Tavily aramasına; soru ve kamuya açık kaynak alıntıları Groq yapay zekâsına gönderilir. Taraftar hesabı bilgileriniz paylaşılmaz.'),examples,form,output);
 let available=false;
 fetcher('/api/kayai',{cache:'no-store',signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).then(j=>{available=j?.webAvailable===true;status.textContent=available?'Web araştırması açık · Taraftar hesabı ile, günlük sınırlı':'Kulüp bilgi modu · Web yapay zekâsı henüz etkin değil'}).catch(()=>{status.textContent='Kulüp bilgi modu · Bağlantı olmadığı için web araştırması kapalı'});
 function renderAnswer(result){
  const label=result.mode==='web'?'WEB ARAŞTIRMASI · TAVILY + GROQ':'KULÜP KAYITLARI · WEB ARAMASI DEĞİL';
  const refs=(Array.isArray(result.sources)?result.sources:[]).slice(0,4).map(s=>{try{const u=new URL(s.url);if(u.protocol!=='https:'||u.username||u.password)return null;return link(s.title||u.hostname,u.href)}catch{return null}}).filter(Boolean);
  const card=E('article','kayai-answer',E('span','meta kayai-mode',label),E('p','kayai-text',result.answer),result.checkedAt?E('p','meta','Kontrol: '+new Date(result.checkedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})):null,refs.length?E('div','kayai-sources',E('h3','','Kaynaklar'),...refs):null);
  output.replaceChildren(card);
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(submit.disabled)return;const q=input.value.trim();if(q.length<3){output.textContent='Lütfen bir soru yazın.';return}
  if(/[<>]|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ .()-]*){10,}/i.test(q)){output.textContent='Bağlantı veya kişisel bilgi paylaşmayın.';return}
  const result=localAnswer(q,getPublicData());if(result){renderAnswer(result);return}
  if(!available){output.replaceChildren(E('p','kayai-text','Bu soruya kulüp kayıtlarından doğrulanmış yanıt bulamadım. Web yapay zekâsı henüz etkin değil.'),link('Manisa ASKF',officialFixtures),link('TFF', 'https://www.tff.org/'),link('IFAB · Futbol oyun kuralları','https://www.theifab.com/laws/latest/'));return}
  submit.disabled=true;output.textContent='Kaynaklar araştırılıyor…';
  try{const r=await fetcher('/api/kayai',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q}),cache:'no-store',signal:AbortSignal.timeout(26000)});const j=await r.json();if(!r.ok){output.replaceChildren(E('p','',j.error||'Araştırma yapılamadı.'),r.status===401?button('Taraftar hesabına giriş',()=>go('membership'),'outline'):null);return}renderAnswer(j)}catch{output.textContent='Araştırma yapılamadı. Daha sonra yeniden deneyin.'}finally{submit.disabled=false}
 });
 return box;
}
