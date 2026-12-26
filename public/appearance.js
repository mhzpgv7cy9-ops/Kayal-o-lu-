import {canonicalTeamKey} from './team-crests.js';
export const MENU_IDS=Object.freeze(['home','kayai','matches','news','standings','players','tv','fans','sponsors','membership','messages','polls','magazine','store','notifications','instagram','archive','travel','academy','install','admin']);
export const BANNER_TARGETS=Object.freeze(MENU_IDS.filter(id=>id!=='admin'));
export const DEFAULT_BANNERS=Object.freeze([
 Object.freeze({title:'MAÇ',subtitle:'MERKEZİ.',description:'Fikstür, canlı skor ve maç sonuçları.',button:'Maç merkezine git',target:'matches',image:''}),
 Object.freeze({title:'Mağaza1956',subtitle:'',description:'Sarı kırmızıyı üzerinde taşı.',button:'Mağazayı keşfet',target:'store',image:''}),
 Object.freeze({title:'KAYALIOĞLUSPOR',subtitle:'TV.',description:'Maç yayınları, özetler ve videolar.',button:'TV’ye git',target:'tv',image:''})
]);
export const defaultAppearance=()=>({primary:'#b3102a',secondary:'#ffcd27',carouselSeconds:5,banners:DEFAULT_BANNERS.map(x=>({...x})),menuOrder:[...MENU_IDS],crests:[]});
const color=(v)=>{if(typeof v!=='string'||!/^#[0-9a-fA-F]{6}$/.test(v))throw Error('Renk #RRGGBB biçiminde olmalı.');return v.toLowerCase()};
const text=(v,max,required=false)=>{if(typeof v!=='string')throw Error('Geçersiz görünüm metni.');const s=v.trim();if(s.length>max||required&&!s)throw Error('Görünüm metni eksik veya çok uzun.');return s};
const imageUrl=v=>{const s=text(v,500);if(!s)return '';let u;try{u=new URL(s)}catch{throw Error('Geçerli HTTPS görsel bağlantısı gerekli.')}if(u.protocol!=='https:'||u.username||u.password)throw Error('Geçerli HTTPS görsel bağlantısı gerekli.');return s};
export function normalizeMenu(order){
 if(!Array.isArray(order)||order.length>MENU_IDS.length||new Set(order).size!==order.length||order.some(id=>!MENU_IDS.includes(id)))throw Error('Geçersiz menü sırası.');
 const middle=order.filter(x=>x!=='home'&&x!=='admin');
 return ['home',...middle,...MENU_IDS.filter(x=>x!=='home'&&x!=='admin'&&!middle.includes(x)),'admin'];
}
export function sanitizeAppearance(raw){
 const fallback=defaultAppearance();if(raw===undefined||raw===null)return fallback;
 if(typeof raw!=='object'||Array.isArray(raw))throw Error('Geçersiz görünüm ayarı.');
 const seconds=Number(raw.carouselSeconds??fallback.carouselSeconds);if(!Number.isInteger(seconds)||seconds<3||seconds>20)throw Error('Banner süresi 3–20 saniye olmalı.');
 const banners=raw.banners??fallback.banners;if(!Array.isArray(banners)||banners.length<1||banners.length>5)throw Error('1–5 banner ekleyebilirsiniz.');
 const crests=raw.crests??[];if(!Array.isArray(crests)||crests.length>40)throw Error('En fazla 40 rakip arması eklenebilir.');
 const seen=new Set();
 return {primary:color(raw.primary??fallback.primary),secondary:color(raw.secondary??fallback.secondary),carouselSeconds:seconds,
  banners:banners.map(b=>{if(!b||typeof b!=='object'||!BANNER_TARGETS.includes(b.target))throw Error('Geçersiz banner hedefi.');const row={title:text(b.title,45,true),subtitle:text(b.subtitle??'',45),description:text(b.description??'',160),button:text(b.button,45,true),target:b.target,image:imageUrl(b.image??'')};if(row.target==='store'){
    if(/^KAYALIOĞLU(?:SPOR)?$/i.test(row.title)&&/^STORE\.?$/i.test(row.subtitle)){row.title='Mağaza1956';row.subtitle='';row.description='Sarı kırmızıyı üzerinde taşı.';}
    for(const k of ['title','subtitle','description','button'])row[k]=row[k].replace(/Kayalıoğluspor Store|Kayalıoğlu Store|\bSTORE\b/gi,'Mağaza1956');
    if(/^(Mağaza1956)[’']?a git$/i.test(row.button))row.button='Mağazayı keşfet';
    if(row.description==='Yeni forma koleksiyonu. Sarı kırmızıyı üzerinde taşı.')row.description='Sarı kırmızıyı üzerinde taşı.';
   }return row}),
  menuOrder:normalizeMenu(raw.menuOrder??fallback.menuOrder),
  crests:crests.map(c=>{if(!c||typeof c!=='object')throw Error('Geçersiz arma kaydı.');const team=text(c.team,90,true),key=canonicalTeamKey(team),image=imageUrl(c.image??'');if(!key||key==='kayalioglu'||!image||seen.has(key))throw Error('Rakip adı ve tek bir geçerli arma gerekli; Kayalıoğluspor arması korunur.');seen.add(key);return {team,image}})};
}
export function safeAppearance(raw){try{return sanitizeAppearance(raw)}catch{return defaultAppearance()}}
export function contrastText(hex){const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>0.179?'#161616':'#ffffff'}
