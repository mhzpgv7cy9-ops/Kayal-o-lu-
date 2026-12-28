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

// Remove a flat background only when it is connected to the image edge.
// Enclosed white logo lettering/shields remain untouched.
export function removeFlatSponsorBackground(data,width,height){
 if(!width||!height||data.length!==width*height*4)return false;
 const n=width*height,corners=[0,width-1,(height-1)*width,n-1],rgb=i=>[data[i*4],data[i*4+1],data[i*4+2]];
 if(corners.some(i=>data[i*4+3]<32))return true;
 const dist=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2]));
 const samples=corners.map(rgb),base=samples.find(c=>samples.filter(v=>dist(v,c)<=20).length>=3);
 if(!base)return false;
 const queue=new Int32Array(n),seen=new Uint8Array(n);let start=0,end=0;
 const add=i=>{if(i<0||i>=n||seen[i])return;seen[i]=1;const o=i*4;if(data[o+3]<32||Math.max(Math.abs(data[o]-base[0]),Math.abs(data[o+1]-base[1]),Math.abs(data[o+2]-base[2]))<=40)queue[end++]=i};
 for(let x=0;x<width;x++){add(x);add((height-1)*width+x)}for(let y=0;y<height;y++){add(y*width);add(y*width+width-1)}
 while(start<end){const i=queue[start++],x=i%width;data[i*4+3]=0;if(x)add(i-1);if(x<width-1)add(i+1);add(i-width);add(i+width)}
 // On a saturated, uniform backdrop, remove exact backdrop pixels trapped
 // inside glyph counters as well (e.g. purple around white letters). Neutral
 // backgrounds stay edge-connected to protect white shield interiors.
 if(Math.max(...base)-Math.min(...base)>45)for(let i=0;i<n;i++){const o=i*4;if(Math.max(Math.abs(data[o]-base[0]),Math.abs(data[o+1]-base[1]),Math.abs(data[o+2]-base[2]))<=16)data[o+3]=0}
 return end>0;
}
export function sponsorRotationAt(rows,startedAt,now=Date.now()){
 if(!Array.isArray(rows)||!rows.length)return null;
 return rows[Math.floor(Math.max(0,now-(Number(startedAt)||now))/5000)%rows.length]||null;
}
export async function prepareSponsorImage(image,{document:doc=globalThis.document}={}){
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;if(!w||!h)throw Error('Görsel okunamadı.');
 const ratio=Math.min(1,2880/Math.max(w,h),Math.sqrt(3000000/(w*h))),canvas=doc.createElement('canvas');canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Görsel hazırlanamadı.');
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),transparent=removeFlatSponsorBackground(pixels.data,canvas.width,canvas.height);if(!transparent)throw Error('Arka plan tek renk değil. Şeffaf PNG/WebP logo yükle.');
 ctx.putImageData(pixels,0,0);
 let left=canvas.width,top=canvas.height,right=-1,bottom=-1;
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(pixels.data[(y*canvas.width+x)*4+3]>12){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)}
 if(right<left)throw Error('Logo görünmüyor. Başka bir görsel seç.');
 const trimmed=doc.createElement('canvas'),tw=right-left+1,th=bottom-top+1,pad=Math.max(2,Math.round(Math.max(tw,th)*.015));trimmed.width=tw+2*pad;trimmed.height=th+2*pad;trimmed.getContext('2d').drawImage(canvas,left,top,tw,th,pad,pad,tw,th);
 return encodeEditedPhoto(trimmed,{document:doc,maxData:2_650_000});
}
export async function prepareArchiveSponsor(file,{document:doc=globalThis.document,ImageClass=globalThis.Image}={}){
 if(!file?.size||file.size>15_000_000)throw Error('En fazla 15 MB dosya seçin.');
 return prepareSponsorImage(await loadPhotoSource(file,{ImageClass}),{document:doc});
}
