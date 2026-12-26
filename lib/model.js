import {validSizes,CATALOG_VERSION} from '../public/store-core.js';
import {validateAcademyRecord} from '../public/academy.js';
import {safeWeatherForecast} from '../public/weather-forecast.js';
import {sanitizeMagazinePages,sanitizeMagazineUrl} from '../public/magazine-reader.js';
import {defaultAppearance,sanitizeAppearance} from '../public/appearance.js';
export const fields={
 news:{title:'text',date:'date',body:'long',image:'url',imageCaption:'text'},
 matches:{competition:'text',date:'datetime',venue:'text',home:'text',away:'text',status:['scheduled','live','finished'],homeScore:'score',awayScore:'score',minute:'text',manual:'text',lineup:'long',substitutes:'long',events:'long',image:'url',imageCaption:'text',weatherForecast:'weather-forecast'},
 standings:{team:'text',played:'number',won:'number',drawn:'number',lost:'number',gf:'number',ga:'number',points:'number'},
 players:{name:'text',number:'text',position:'text',bio:'long',image:'url',stats:'long'},
 fans:{title:'text',body:'long',image:'url',audio:'url'},
 magazine:{title:'text',date:'date',body:'long',image:'url',pageImages:'magazine-pages',pdf:'magazine-url'},
 store:{title:'text',body:'long',price:'text',image:'url',website:'url',category:'text',sizes:'sizes'},
 archive:{title:'text',date:'date',body:'long',image:'url',imageCaption:'text'},
 academy:{title:'text',ageGroup:'text',coach:'text',schedule:'text',venue:'text',body:'long'},
 sponsors:{name:'text',description:'long',image:'url',website:'url'}
};
export const blank=()=>({version:0,storeCatalogVersion:0,news:[],matches:[],standings:[],players:[],fans:[],magazine:[],store:[],archive:[],sponsors:[],academy:[],youtube:{channel:'',video:''},appearance:defaultAppearance()});
const required={news:['title','date','body'],matches:['home','away','date','status'],standings:['team','played','won','drawn','lost','gf','ga','points'],players:['name','position'],fans:['title','body'],magazine:['title','body'],store:['title','body'],archive:['title','body'],sponsors:['name'],academy:['title','body']};
function clean(v,t){
 if(t==='sizes')return validSizes(v);
 if(t==='weather-forecast')return safeWeatherForecast(v);
 if(t==='magazine-pages')return sanitizeMagazinePages(v);
 if(t==='magazine-url')return sanitizeMagazineUrl(v);
 if(Array.isArray(t)){if(!t.includes(v))throw Error('Geçersiz seçim');return v}
 if(t==='number'||t==='score'){if(v===''||v==null){if(t==='score')return null;throw Error('Sayı gerekli')}const n=Number(v);if(!Number.isInteger(n)||n<0||n>9999)throw Error('Geçersiz sayı');return n}
 if(typeof v!=='string')throw Error('Geçersiz metin');
 const s=v.trim();if(s.length>(t==='long'?10000:500))throw Error('Metin fazla uzun');
 if(t==='url'&&s){const u=new URL(s);if(u.protocol!=='https:')throw Error('HTTPS bağlantısı gerekli')}
 if(t==='date'&&s&&(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(Date.parse(s))))throw Error('Geçersiz tarih');
 if(t==='datetime'&&s&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)||Number.isNaN(Date.parse(s))))throw Error('Geçersiz tarih');
 return s
}
export function sanitize(data){
 if(!data||!Number.isSafeInteger(data.version)||data.version<0)throw Error('Geçersiz sürüm');
 const out=blank();out.version=data.version;out.storeCatalogVersion=data.storeCatalogVersion===CATALOG_VERSION?CATALOG_VERSION:0;
 for(const [group,schema] of Object.entries(fields)){
  const rows=data[group]??[];if(!Array.isArray(rows)||rows.length>(group==='academy'?100:500))throw Error('Geçersiz kayıt sayısı');
  const ids=new Set();
  out[group]=rows.map(row=>{if(!row||typeof row.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(row.id)||ids.has(row.id))throw Error('Geçersiz kayıt');ids.add(row.id);const r={id:row.id};for(const [k,t] of Object.entries(schema))r[k]=clean(row[k]??'',t);for(const k of required[group])if(r[k]===''||r[k]===null)throw Error('Zorunlu alan eksik');
   if(group==='matches'&&r.status!=='scheduled'&&(r.homeScore===null||r.awayScore===null))throw Error('Canlı veya biten maç için skor gerekli');
   if(group==='standings'&&r.played!==r.won+r.drawn+r.lost)throw Error('Maç sayısı G+B+M ile eşleşmeli');if(group==='academy')return validateAcademyRecord(r);return r})
 }
 const channel=clean(data.youtube?.channel??'','url');if(channel){const u=new URL(channel);if(!['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)||!/^\/(?:@[\w.-]+|channel\/[\w-]+|c\/[\w.-]+|user\/[\w.-]+)\/?$/.test(u.pathname))throw Error('YouTube kanal adresi gerekli')}
 const video=clean(data.youtube?.video??'','text');if(video&&!/^[\w-]{11}$/.test(video))throw Error('YouTube video kimliği 11 karakter olmalı');
 out.youtube={channel,video};out.appearance=sanitizeAppearance(data.appearance);return out
}
