import {loadPhotoSource,encodeEditedPhoto} from './photo-editor.js';
export const PRIVACY_OPTIONS=[['private','Gizli','Yalnızca kanal sahibi ve izin verilen kişiler. Deneme için en güvenli.'],['unlisted','Liste dışı','Bağlantıyı bilenler izleyebilir.'],['public','Herkese açık','YouTube’da herkes görebilir. Maç yayını için.']];
export function privacyMode(value){return PRIVACY_OPTIONS.some(x=>x[0]===value)?value:'private'}
export function safeCastCrest(value,origin=globalThis.location?.origin){
 try{if(!value||!origin)return '';const u=new URL(value,origin);if(u.origin!==origin&&!(/^https:\/\/kayaliogluspor\.vercel\.app$/.test(u.origin)))return '';if(u.pathname==='/club-logo.png'||/^(\/crests\/|\/media\/)[A-Za-z0-9_.-]+$/.test(u.pathname))return u.pathname;
 if(u.pathname==='/api/club'&&u.searchParams.get('action')==='image'&&/^[a-f0-9]{64}$/.test(u.searchParams.get('id')||''))return u.pathname+'?action=image&id='+u.searchParams.get('id');return ''}catch{return ''}
}
export async function prepareCastSponsor(file,{document:doc=globalThis.document,ImageClass=globalThis.Image}={}){
 if(!file?.size||file.size>15_000_000)throw Error('En fazla 15 MB dosya seçin.');
 const image=await loadPhotoSource(file,{ImageClass});
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;if(!w||!h)throw Error('Görsel okunamadı.');
 const ratio=Math.min(1,2880/Math.max(w,h));const canvas=doc.createElement('canvas');canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));const ctx=canvas.getContext('2d');if(!ctx)throw Error('Görsel hazırlanamadı.');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);
 return encodeEditedPhoto(canvas,{document:doc,maxData:2_650_000});
}
