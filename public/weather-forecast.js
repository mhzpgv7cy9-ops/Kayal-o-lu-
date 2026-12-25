import {localMatchTime,matchdayVenue,matchdayWeather} from './smart-matchday.js?v=96';
const districts=['Akhisar','Soma','Gördes','Kırkağaç','Gölmarmara'];
export function safeWeatherForecast(value){
 if(value==null||value==='')return '';
 let v;try{v=typeof value==='string'?JSON.parse(value):value}catch{throw Error('Hava tahmini geçersiz.')}
 if(!v||typeof v!=='object'||!districts.includes(v.district))throw Error('Hava tahmini ilçesi geçersiz.');
 const start=localMatchTime(v.start),end=localMatchTime(v.end);
 if(start===null||end===null||end<=start||end-start>3*3600000)throw Error('Tahmin en fazla üç saatlik bir aralık olmalı.');
 const checked=Date.parse(v.checkedAt);if(typeof v.checkedAt!=='string'||!Number.isFinite(checked)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(v.checkedAt))throw Error('Kaynak kontrol zamanı hatalı.');
 const temperatureC=v.temperatureC;if(typeof temperatureC!=='number'||!Number.isFinite(temperatureC)||temperatureC < -60||temperatureC>60)throw Error('Sıcaklık geçersiz.');
 const condition=typeof v.condition==='string'?v.condition.trim():'';
 if(condition.length>100)throw Error('Hava durumu açıklaması çok uzun.');
 const windKmh=v.windKmh;if(windKmh!=null&&(typeof windKmh!=='number'||!Number.isFinite(windKmh)||windKmh<0||windKmh>250))throw Error('Rüzgâr değeri geçersiz.');
 const sourceUrl='https://www.mgm.gov.tr/tahmin/il-ve-ilceler.aspx?il=Manisa&ilce='+encodeURIComponent(v.district);
 if(v.sourceUrl!==sourceUrl)throw Error('Kaynak MGM ilçe tahmini olmalı.');
 return JSON.stringify({district:v.district,start:v.start,end:v.end,checkedAt:new Date(checked).toISOString(),temperatureC,condition,...windKmh!=null?{windKmh}:{},sourceUrl})
}
export function readWeatherForecast(v){try{const s=safeWeatherForecast(v);return s?JSON.parse(s):null}catch{return null}}
export function weatherForecastField({E,button,link,value}){
 const saved=readWeatherForecast(value),hidden=E('input','');hidden.type='hidden';hidden.name='weatherForecast';hidden.value=saved?JSON.stringify(saved):'';
 const district=E('select','');for(const d of districts){const o=E('option','',d);o.value=d;district.append(o)}district.value=saved?.district||'Akhisar';
 const input=(type,v)=>{const x=E('input','');x.type=type;x.value=v??'';return x};
 const start=input('datetime-local',saved?.start),end=input('datetime-local',saved?.end),temp=input('number',saved?.temperatureC),condition=input('text',saved?.condition),wind=input('number',saved?.windKmh);temp.min='-60';temp.max='60';temp.step='.1';condition.maxLength=100;wind.min='0';wind.max='250';wind.step='.1';
 const status=E('p','meta',saved?'Kayıtlı MGM tahmini: '+new Date(saved.checkedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'Henüz doğrulanmış tahmin yok.');
 const src=E('div','');
 const url=()=> 'https://www.mgm.gov.tr/tahmin/il-ve-ilceler.aspx?il=Manisa&ilce='+encodeURIComponent(district.value);
 const updateSource=()=>src.replaceChildren(link('MGM ilçe tahminini aç',url()));
 updateSource();
 const label=(title,el)=>E('label','field',title,el);
 const panel=E('details','weather-admin-field',E('summary','','MGM hava tahmini (isteğe bağlı)'),E('p','meta','Maçın ilçe sayfasındaki saat aralığını ve değerleri kontrol edin. Maçtan en fazla dört gün önce geçerli tahmin girilebilir. Gerçek tahmin yoksa boş bırakın.'),hidden,label('İlçe',district),src,label('Tahmin başlangıcı (TSİ)',start),label('Tahmin bitişi (TSİ)',end),label('Bitiş saati sıcaklığı (°C)',temp),label('Koşul (isteğe bağlı)',condition),label('Rüzgâr km/sa (isteğe bağlı)',wind),status);
 for(const x of [district,start,end,temp,condition,wind])x.addEventListener('input',()=>{panel.dataset.pending='true';status.textContent='Değerler değişti. MGM kaynağını kontrol edip tahmini hazırlayın.';if(x===district)updateSource()});
 panel.append(button('MGM’den kontrol ettim / tahmini hazırla',()=>{
  try{if(!start.value||!end.value||temp.value==='')throw Error('Saat aralığı ve sıcaklık gerekli.');
   const f=readWeatherForecast(safeWeatherForecast({district:district.value,start:start.value,end:end.value,checkedAt:new Date().toISOString(),temperatureC:Number(temp.value),condition:condition.value,...wind.value!==''?{windKmh:Number(wind.value)}:{},sourceUrl:url()}));
   if(!f)throw Error('Tahmin geçersiz.');
   const form=panel.closest('form'),date=form?.querySelector('[name=date]')?.value,venue=form?.querySelector('[name=venue]')?.value;
   if(matchdayWeather({date,weatherForecast:f},matchdayVenue(venue)).state!=='verified')throw Error('Tahmin maç saatini kapsamıyor, ilçe uyuşmuyor veya geçerli tahmin aralığının dışında.');
   hidden.value=JSON.stringify(f);panel.dataset.pending='false';status.textContent='Hazır. Maç kaydını yayınladığınızda tahmin görünür.'
  }catch(e){status.textContent=e.message}
 },'outline'),button('Hava tahminini kaldır',()=>{hidden.value='';panel.dataset.pending='false';for(const x of [start,end,temp,condition,wind])x.value='';status.textContent='Tahmin, maçı kaydettiğinizde kaldırılacak.'},'outline'));
 return panel
}
