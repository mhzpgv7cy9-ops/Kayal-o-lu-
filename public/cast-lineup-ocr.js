// On-device esame OCR. Photos, raw OCR, license IDs and dates never enter room state.
let enginePromise;
export function parseEsameRows(raw){
 const rows=[],seen=new Set();
 for(const part of String(raw||'').split(/\r?\n/)){
  const line=part.normalize('NFC').trim().replace(/^[|:]+\s*/,'');
  const match=line.match(/^(\d{1,2})\s*[.\-–:|]?\s+(.+)$/u);
  if(!match)continue;
  const no=Number(match[1]);if(no<0||no>99||seen.has(no))continue;
  // Stop at any numeric or non-name data, so license/ID/DOB columns are never emitted.
  const name=match[2].split(/[\d|/;:,]/u)[0].trim().replace(/[.\-–]+$/u,'').trim();
  if(!/^[\p{L}][\p{L} .’'\-]{2,65}$/u.test(name)||name.split(/\s+/).length<2||/\b(takım|forma|adı soyadı|yedek|lisans|hakem|antrenör|oyuncu)\b/iu.test(name))continue;
  seen.add(no);rows.push(no+' '+name);
  if(rows.length>=32)break;
 }
 return rows;
}
export function normalizeKnownEsame(rows,players=[]){
 const key=s=>String(s||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i').replace(/\s+/g,' ').trim();
 const names=new Map();for(const p of players){const name=String(p?.name||'').trim(),k=key(name);if(!k)continue;if(names.has(k)&&names.get(k)!==name)names.set(k,null);else if(!names.has(k))names.set(k,name)}
 return rows.map(row=>{const m=row.match(/^(\d{1,2})\s+(.+)$/u);if(!m)return row;const name=names.get(key(m[2]));return name?m[1]+' '+name:row});
}
export function bestEsameResult(results,kind='first'){
 const ranked=results.map(x=>({rows:parseEsameRows(x.text),confidence:Number(x.confidence)||0}));
 const score=x=>(kind==='first'?(x.rows.length===11?1000:Math.min(11,x.rows.length)*50-Math.max(0,x.rows.length-11)*20):x.rows.length*50)+x.confidence;
 ranked.sort((a,b)=>score(b)-score(a));return ranked[0]?.rows||[];
}
async function loadEngine(doc){
 if(globalThis.Tesseract?.createWorker)return globalThis.Tesseract;
 if(!enginePromise)enginePromise=new Promise((resolve,reject)=>{
  const script=doc.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
  const timer=setTimeout(()=>reject(Error('Fotoğraf okuma motoru yüklenemedi.')),30000);
  script.onload=()=>{clearTimeout(timer);globalThis.Tesseract?.createWorker?resolve(globalThis.Tesseract):reject(Error('Fotoğraf okuma motoru hazır değil.'))};
  script.onerror=()=>{clearTimeout(timer);reject(Error('Fotoğraf okuma motoru yüklenemedi.'))};doc.head.append(script);
 }).catch(e=>{enginePromise=null;throw e});return enginePromise;
}
export async function readEsamePhoto(file,{document:doc=globalThis.document,kind='first',onProgress=()=>{},ImageClass=globalThis.Image}={}){
 if(!file?.size||file.size>20_000_000||!/^image\//.test(file.type))throw Error('20 MB altında bir fotoğraf seçin.');
 const image=new ImageClass(),url=URL.createObjectURL(file);let worker;
 try{
  image.src=url;await image.decode();
  const scale=Math.min(3,2200/image.naturalWidth,3500/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=doc.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Fotoğraf işlenemedi.');ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const engine=await loadEngine(doc);
  worker=await engine.createWorker('tur+eng',1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',langPath:'https://tessdata.projectnaptha.com/4.0.0',logger:m=>{if(m.status==='recognizing text')onProgress(Math.round(m.progress*100))}});
  const results=[];for(const mode of ['6','11']){await worker.setParameters({tessedit_pageseg_mode:mode});results.push((await worker.recognize(canvas)).data)}
  const rows=bestEsameResult(results,kind);if(!rows.length)throw Error('Forma numarası ve ad soyad okunamadı; tabloyu daha yakından çekin.');
  return rows;
 }finally{URL.revokeObjectURL(url);if(worker)await worker.terminate()}
}
