// Optional away trip planning; no passenger booking, transport commitment or fare.
const ENDPOINT='/api/travel';
const marker='Bu yalnızca katılım niyeti bildirimidir; ulaşım, araç veya yer garantisi değildir.';
const teamKey=s=>String(s||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'').replace(/(?:genclikspor|genclik|gnc|sporkulubu|spor|sk)$/,'');
function matchTime(m){const v=m?.date;if(typeof v!=='string'||!/^202[67]-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))return null;const ms=Date.parse(v+'+03:00');return Number.isFinite(ms)&&new Date(ms+10800000).toISOString().slice(0,16)===v?ms:null}
const fmt=ms=>new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
export function awayTravelMatches(matches,now=Date.now()){
 const seen=new Set();return (Array.isArray(matches)?matches:[]).filter(m=>m?.status==='scheduled'&&matchTime(m)!==null&&matchTime(m)>now&&teamKey(m.away)==='kayalioglu'&&teamKey(m.home)!=='kayalioglu'&&typeof m.id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(m.id)&&!seen.has(m.id)&&seen.add(m.id)).sort((a,b)=>matchTime(a)-matchTime(b));
}
function selection(E,matches){
 const input=E('select','away-plan-select');
 input.setAttribute('aria-label','Deplasman maçı seç');
 for(const m of matches){const o=E('option','',m.home+' – '+m.away+' · '+fmt(matchTime(m)));o.value=m.id;input.append(o);}
 input.value=matches[0]?.id||'';return input;
}
async function request(fetcher,match,body,admin=false){
 const url=body?ENDPOINT:ENDPOINT+'?match='+encodeURIComponent(match)+(admin?'&view=admin':'');
 const r=await fetcher(url,body?{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{credentials:'same-origin',cache:'no-store'});
 let j;try{j=await r.json()}catch{throw Error('Deplasman bilgisi alınamadı.')}
 if(!r.ok||j?.error)throw Error(j?.error||'Deplasman bilgisi alınamadı.');return j;
}
function safeCount(v){return Number.isInteger(v)&&v>=0&&v<=500?v:0}
const textPlan=(E,data)=>E('div','away-plan-details',
 E('p','',E('strong','','Buluşma yeri: '),data.plan.meetingPoint),
 E('p','',E('strong','','Buluşma zamanı: '),matchTime({date:data.plan.meetingAt})!==null?fmt(matchTime({date:data.plan.meetingAt}))+' TSİ':data.plan.meetingAt),
 data.plan.transportNote?E('p','',E('strong','','Ulaşım plan notu: '),data.plan.transportNote):null,
 E('p','meta','Maç: '+data.match.home+' – '+data.match.away+' · '+fmt(matchTime(data.match))+' TSİ'+(data.match.venue?' · '+data.match.venue:'')),
 E('p','meta',marker));
function counters(E,data){
 return E('div','away-plan-counts',
  E('div','',E('strong','',String(safeCount(data.counts?.yes))),E('span','meta','Katılmayı düşünüyor')),
  E('div','',E('strong','',String(safeCount(data.counts?.no))),E('span','meta','Katılmayacağını belirtti')));
}
const note=(E,text)=>E('p','meta away-plan-note',text);
export function awayTravelView({E,button,link,matches=[],member,onMembership,fetcher=globalThis.fetch,now=Date.now}){
 const rows=awayTravelMatches(matches,now());
 const head=E('div','away-plan-head',E('span','away-plan-tag','ÖZMACIRLAR'),E('h2','','Deplasman organizasyonu'));
 if(!rows.length)return E('section','card away-plan',head,note(E,'Yaklaşan deplasman maçı henüz açıklanmadı.'));
 const select=selection(E,rows),content=E('div','away-plan-content'),status=E('p','meta','');
 status.setAttribute('role','status');let generation=0;
 const area=E('section','card away-plan',head,note(E,'Kulüp yönetiminin yayımladığı planlara katılım niyetinizi bildirebilirsiniz.'),select,content,status);
 const load=async()=>{
  const g=++generation,id=select.value;
  content.replaceChildren(note(E,'Plan bilgisi yükleniyor…'));status.textContent='';
  try{
   const data=await request(fetcher,id,null);
   if(g!==generation||!area.isConnected)return;
   if(!data.published||!data.plan){content.replaceChildren(note(E,'Bu deplasman için kulüp yönetimi henüz bir buluşma planı yayımlamadı. Katılım yanıtları açık değil.'));return}
   const own=data.myResponse==='yes'?'Katılmayı düşünüyorum':data.myResponse==='no'?'Katılmayacağım':'Henüz yanıt yok';
   const blocks=[textPlan(E,data),counters(E,data)];
   const meetingAt=matchTime({date:data.plan.meetingAt});
   const closed=meetingAt===null||meetingAt<=now();
   if(closed)blocks.push(note(E,'Buluşma saati geçti; katılım yanıtları kapandı.'));
   else if(!data.member){
    blocks.push(note(E,'Katılım yanıtı için taraftar hesabınızla giriş yapın.'),onMembership?button('Taraftar üyeliği',onMembership,'outline'):null);
   }else{
    const choices=E('div','away-plan-actions');let pending=false;
    const choose=async choice=>{
     if(pending)return;pending=true;for(const b of choices.children)b.disabled=true;
     status.textContent='Yanıt kaydediliyor…';
     try{await request(fetcher,id,{action:'rsvp',match:id,choice});if(g!==generation||!area.isConnected)return;await load();if(area.isConnected)status.textContent='Katılım niyetiniz kaydedildi.'}
     catch(e){if(g===generation&&area.isConnected){status.textContent=e.message;for(const b of choices.children)b.disabled=false}}
     finally{pending=false}
    };
    const yes=button('Katılmayı düşünüyorum',()=>choose('yes'),data.myResponse==='yes'?'away-choice-selected':'outline');
    const no=button('Katılmayacağım',()=>choose('no'),data.myResponse==='no'?'away-choice-selected':'outline');
    yes.setAttribute('aria-pressed',String(data.myResponse==='yes'));no.setAttribute('aria-pressed',String(data.myResponse==='no'));choices.append(yes,no);
    blocks.push(note(E,'Yanıtınız: '+own),choices,note(E,'Yanıtınızı buluşma saatine kadar değiştirebilirsiniz. Kimlik veya iletişim bilgisi gösterilmez.'));
   }
   content.replaceChildren(...blocks.filter(Boolean));
  }catch(e){if(g===generation&&area.isConnected){content.replaceChildren(note(E,e.message),button('Tekrar dene',load,'outline'))}}
 };
 select.addEventListener('change',load);queueMicrotask(load);return area;
}
function field(E,label,input){return E('label','away-admin-field',E('span','',label),input)}
function ask(message){return typeof globalThis.confirm==='function'?globalThis.confirm(message):false}
export function awayTravelAdmin({E,button,matches=[],toast=()=>{},fetcher=globalThis.fetch,now=Date.now,confirmAction=ask}){
 const rows=awayTravelMatches(matches,now()),head=E('h2','','Deplasman planı yönetimi');
 if(!rows.length)return E('section','card away-plan',head,note(E,'Planlanabilir kayıtlı deplasman maçı yok.'));
 const select=selection(E,rows),content=E('div','away-plan-content'),status=E('p','meta','');status.setAttribute('role','status');
 const area=E('section','card away-plan',head,note(E,'Yalnız herkese açık buluşma yerlerini belirtin. Kişisel bilgi, ücret veya kesin ulaşım duyurusu yazmayın.'),select,content,status);
 let generation=0;
 const load=async()=>{
  const id=select.value,g=++generation;status.textContent='';content.replaceChildren(note(E,'Plan bilgisi yükleniyor…'));
  try{
   const data=await request(fetcher,id,null,true);if(g!==generation||!area.isConnected)return;
   const meetingPoint=E('input','');meetingPoint.type='text';meetingPoint.maxLength=120;meetingPoint.required=true;meetingPoint.placeholder='Örn. halka açık meydan';meetingPoint.value=data.plan?.meetingPoint||'';
   const meetingAt=E('input','');meetingAt.type='datetime-local';meetingAt.required=true;meetingAt.max=data.match.date;meetingAt.value=data.plan?.meetingAt||'';
   const transportNote=E('textarea','');transportNote.rows=3;transportNote.maxLength=240;transportNote.placeholder='Örn. Toplu ulaşım seçenekleri değerlendiriliyor.';transportNote.value=data.plan?.transportNote||'';
   const actions=E('div','away-plan-actions');let pending=false;
   const perform=async action=>{
    if(pending)return;
    const body={action,match:id};
    if(action==='publish'){
     if(!meetingPoint.value.trim()||!meetingAt.value){status.textContent='Buluşma yeri ve tarih/saat gerekli.';return}
     Object.assign(body,{meetingPoint:meetingPoint.value,meetingAt:meetingAt.value,transportNote:transportNote.value});
     if(data.published&&(body.meetingPoint.trim()!==data.plan.meetingPoint||body.meetingAt!==data.plan.meetingAt||body.transportNote.trim()!==data.plan.transportNote)&&!confirmAction('Plan değişirse önceki katılım yanıtları sıfırlanır. Güncel planı yayımlamak istiyor musunuz?'))return;
     if(!data.published&&!confirmAction('Bu plan taraftarlara görünür olacak. Buluşma ve ulaşım notunu kontrol ettiniz mi?'))return;
    }else if(!confirmAction('Planı yayından kaldırmak ve katılım yanıtlarını silmek istiyor musunuz?'))return;
    pending=true;for(const b of actions.children)b.disabled=true;status.textContent='Kaydediliyor…';
    try{await request(fetcher,id,body);if(g!==generation||!area.isConnected)return;await load();if(area.isConnected){const done=action==='publish'?'Deplasman planı yayımlandı.':'Deplasman planı yayından kaldırıldı.';status.textContent=done;toast(done)}}
    catch(e){if(g===generation&&area.isConnected){status.textContent=e.message;for(const b of actions.children)b.disabled=false}}
    finally{pending=false}
   };
   actions.append(button(data.published?'Planı güncelle ve yayımla':'Planı yayımla',()=>perform('publish')));
   if(data.published)actions.append(button('Yayından kaldır',()=>perform('unpublish'),'outline'));
   content.replaceChildren(note(E,data.published?'Plan yayımlanmış durumda.':'Plan yayımlanmadı.'),...(data.published?[counters(E,data)]:[]),
    E('div','away-admin-fields',field(E,'Halka açık buluşma yeri',meetingPoint),field(E,'Buluşma tarih/saat (Türkiye saati)',meetingAt),field(E,'Ulaşım plan notu (isteğe bağlı)',transportNote)),
    note(E,'Buluşma, maç başlangıcından önceki 24 saat içinde planlanmalıdır. '+marker),actions);
  }catch(e){if(g===generation&&area.isConnected)content.replaceChildren(note(E,e.message),button('Tekrar dene',load,'outline'))}
 };
 select.addEventListener('change',load);queueMicrotask(load);return area;
}
