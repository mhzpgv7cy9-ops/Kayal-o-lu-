// Kayalıoğluspor Academy is a football school and development page, not a league team.
// The content model stores only club-approved program-level announcements. No registration,
// player roster, individual child records, fixtures, standings, personal uploads or contact fields.
export const ACADEMY_LIMITS=Object.freeze({title:120,ageGroup:100,coach:120,schedule:180,venue:180,body:2000});
const ALLOWED_KEYS=Object.keys(ACADEMY_LIMITS);
const REQUIRED_KEYS=['title','body'];
const ID=/^[a-zA-Z0-9-]{1,80}$/;
const CONTACT=/(?:https?:\/\/|www\.|mailto:|(?:^|\s)@[\p{L}\p{N}_.-]{2,}|[\p{L}\p{N}_.%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|(?:^|[^\d])(?:\+?\d[\s().-]*){9,}(?!\d))/iu;
function contactText(value){
 // Preserve scheduled training date/time text. Strip common calendar/time formats only when
 // testing for a contact/identification number, not when storing or displaying the source.
 const withoutDates=value.replace(/\b\d{4}-\d{2}-\d{2}\b/g,' ').replace(/\b\d{1,2}[/.]\d{1,2}[/.]\d{4}\b/g,' ').replace(/\b\d{1,2}[:.]\d{2}\b/g,' ');
 return CONTACT.test(withoutDates);
}
function cleanField(v,key){
 if(v==null)v='';
 if(typeof v!=='string')throw Error('Akademi alanı geçersiz.');
 const value=v.trim();
 if(value.length>ACADEMY_LIMITS[key])throw Error('Akademi metni fazla uzun.');
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)||/<\/?[a-z!][^>]*>/i.test(value))throw Error('Akademide yalnızca düz metin kullanın.');
 if(contactText(value))throw Error('Akademi duyurusunda kişisel iletişim, kimlik numarası veya bağlantı paylaşmayın.');
 return value;
}
export function validateAcademyRecord(row){
 if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.id!=='string'||!ID.test(row.id))throw Error('Geçersiz akademi kaydı.');
 const normalized={id:row.id};
 for(const k of ALLOWED_KEYS)normalized[k]=cleanField(row[k],k);
 for(const k of REQUIRED_KEYS)if(!normalized[k])throw Error('Akademi program adı ve açıklaması gerekli.');
 return normalized;
}
export function academyRecords(records){
 if(!Array.isArray(records))return [];
 const result=[],seen=new Set();
 for(const row of records){
  try{const clean=validateAcademyRecord(row);if(!seen.has(clean.id)){seen.add(clean.id);result.push(clean)}}catch{/* Malformed or old data is not displayed. */}
  if(result.length===100)break;
 }
 return result;
}
const FOCUS=Object.freeze([
 ['01','Temel futbol becerileri','Top kontrolü, pas ve dengeli teknik gelişim için yaşa uygun yaklaşım.'],
 ['02','Takım kültürü','Fair play, saygı, iş birliği ve kulüp aidiyeti.'],
 ['03','Güvenli gelişim','Çocukların yaşına ve gelişim seviyesine uygun, sağlıklı spor ortamı hedefi.']
]);
function academyMeta(E,label,value){
 return value?E('div','academy-meta',E('span','academy-meta-label',label),E('span','academy-meta-value',value)):null;
}
function programCard(E,row){
 const meta=[
  academyMeta(E,'Yaş / gelişim grubu',row.ageGroup),
  academyMeta(E,'Antrenör / eğitmen',row.coach),
  academyMeta(E,'Antrenman zamanı',row.schedule),
  academyMeta(E,'Antrenman yeri',row.venue)
 ].filter(Boolean);
 return E('article','card academy-program',
  E('div','academy-kicker','KULÜP PROGRAMI'),
  E('h3','',row.title),
  meta.length?E('div','academy-program-meta',meta):null,
  E('p','academy-program-body',row.body)
 );
}
// Uses the application's E factory. Returns one element for page composition; text is never
// interpreted as HTML. A missing field is not filled with a made-up name/date/location.
export function academyView({E,records=[]}={}){
 if(typeof E!=='function')throw Error('Akademi görünümü için E gerekli.');
 const programs=academyRecords(records);
 return E('section','academy-page',
  E('div','academy-hero',
   E('div','academy-hero-top',E('span','academy-kicker','KAYALIOĞLUSPOR • FUTBOL OKULU'),E('span','academy-badge','EĞİTİM VE GELİŞİM')),
   E('h2','','Futbolu öğren, birlikte geliş.'),
   E('p','','Akademi yaklaşımı; futbol eğitimi, temel beceriler ve takım kültürüne odaklanır.'),
   E('p','academy-non-league','Futbol okulu lig müsabakalarına katılmaz. Bu bölüm resmî takım, lig fikstürü veya puan durumu içermez.')
  ),
  E('section','card academy-focus',
   E('h3','','Eğitim yaklaşımı'),
   E('p','academy-muted','Bunlar futbol okulunun genel gelişim hedefleridir; açıklanmış bir antrenman takvimi değildir.'),
   E('div','academy-focus-grid',FOCUS.map(([n,title,desc])=>E('div','academy-focus-item',E('span','academy-number',n),E('h4','',title),E('p','',desc))))
  ),
  E('section','academy-programs',
   E('div','academy-section-top',E('h3','','Duyurulan eğitim programları'),E('span','academy-muted',programs.length?programs.length+' program':'')),
   programs.length?E('div','academy-program-grid',programs.map(r=>programCard(E,r))):
     E('div','card academy-empty',E('span','academy-kicker','BİLGİLENDİRME'),E('h4','','Henüz program duyurulmadı.'),E('p','','Kulüp yönetiminin açıklayacağı eğitim programı, yaş grubu, sorumlu eğitmen ve antrenman bilgileri burada yer alacak.'))
  ),
  E('aside','card academy-privacy',E('h3','','Kayıt ve kişisel bilgiler'),E('p','','Bu sayfadan kayıt veya başvuru alınmaz. Çocukların adları, fotoğrafları, doğum tarihleri ve iletişim bilgileri toplanmaz veya paylaşılmaz. Eğitim ve katılım bilgileri kulüp tarafından ayrıca duyurulur.'))
 );
}
