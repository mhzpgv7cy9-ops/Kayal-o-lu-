// On-device esame OCR. Photos, raw OCR, license IDs and dates never enter room state.
let enginePromise;
export function parseEsameRows(raw){
 const rows=[],seen=new Set();
 for(const part of String(raw||'').split(/\r?\n/)){
  const line=part.normalize('NFC').trim().replace(/^[|:]+\s*/,'').replace(/^(\d{1,2})[.)]\s+(?=\d{1,2}\s)/,'');
  const match=line.match(/^(\d{1,2})(?:\s*[.\-–:|]\s*|\s+)(.+)$/u);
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
// Prefer explicit printed starters/substitutes headings. Never promote a clearly
// marked substitute into a missing starter row. An unmarked sequential list is a preview only.
export function partitionEsameText(raw){
 const field=[],bench=[];let section='field',foundBench=false,foundField=false;
 const norm=s=>s.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i');
 for(const line of String(raw||'').split(/\r?\n/)){
  const key=norm(line);
  const h1=/\b(?:ilk[ \-]*(?:11|on[ \-]*bir)|as oyuncular|asil oyuncular|sahadaki oyuncular)\b/.test(key);
  const h2=/\b(?:yedekler|yedek oyuncular|yedek futbolcular|yedek oyuncu listesi)\b/.test(key);
  if(h1&&h2)continue; // ambiguous side-by-side headings: use verified preview order
  if(h1){section='field';foundField=true;continue}
  if(h2){section='bench';foundBench=true;continue}
  for(const row of parseEsameRows(line)){
   const dest=section==='field'?field:bench;
   if(!dest.some(v=>v.split(' ')[0]===row.split(' ')[0]))dest.push(row);
  }
 }
 if(foundBench&&(foundField||field.length)&&bench.length&&field.length<=11)return {field,bench,explicit:true};
 const rows=parseEsameRows(raw);
 return {field:rows.slice(0,11),bench:rows.slice(11),explicit:false};
}
export function bestFullEsameResult(results){
 const candidates=results.map(r=>({...partitionEsameText(r.text),confidence:Number(r.confidence)||0}));
 candidates.sort((a,b)=>(b.field.length+b.bench.length)-(a.field.length+a.bench.length)||Number(b.explicit)-Number(a.explicit)||b.confidence-a.confidence);
 const best=candidates[0]||{field:[],bench:[],explicit:false};
 // A marked list with a comparable recognized row count is safer than inferred ordering.
 return candidates.find(r=>r.explicit&&r.field.length+r.bench.length>=best.field.length+best.bench.length-1)||best;
}
export async function readFullEsamePhoto(file,options={}){
 const results=await readResults(file,{...options,kind:'all'}),result=bestFullEsameResult(results);
 if(!result.field.length&&!result.bench.length)throw Error('Forma numarası ve ad soyad okunamadı; yalnızca F.NO ve AD SOYAD sütunlarını daha yakından çekin.');
 return result;
}
const OCR_ASSET='/vendor/ocr/';
export function validEsamePhoto(file){
 if(!file?.size||file.size>25_000_000)return false;
 const type=String(file.type||'').toLowerCase(),name=String(file.name||'');
 return /^image\/(?:jpe?g|png|webp|heic|heif|gif|bmp|tiff|avif|x-heic|x-heif)$/.test(type)||(!type||type==='application/octet-stream')&&/\.(?:jpe?g|png|webp|heic|heif|gif|bmp|tiff|avif)$/i.test(name);
}
const isHeicPhoto=file=>/heic|heif/i.test(String(file.type||'')+' '+String(file.name||''));
function deadline(promise,ms,message){
 let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer));
}
async function loadEngine(doc){
 if(globalThis.Tesseract?.createWorker)return globalThis.Tesseract;
 if(!enginePromise)enginePromise=new Promise((resolve,reject)=>{
  const script=doc.createElement('script');script.src=OCR_ASSET+'tesseract.min.js';
  const fail=()=>{clearTimeout(timer);script.remove();reject(Error('Fotoğraf okuma motoru yüklenemedi. İnternet bağlantısını kontrol edip yeniden deneyin.'))};
  const timer=setTimeout(fail,25000);
  script.onload=()=>{clearTimeout(timer);globalThis.Tesseract?.createWorker?resolve(globalThis.Tesseract):fail()};
  script.onerror=fail;doc.head.append(script);
 }).catch(e=>{enginePromise=null;throw e});return enginePromise;
}
async function openImage(file,ImageClass){
 const url=URL.createObjectURL(file);
 try{return await deadline(new Promise((resolve,reject)=>{
  const image=new ImageClass();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Fotoğraf açılamadı.'));
  image.src=url;
 }),20000,'Fotoğraf hazırlanamadı. Daha küçük bir fotoğraf seçin.')}
 finally{URL.revokeObjectURL(url)}
}
export async function openEsameImage(file,{ImageClass=globalThis.Image,onProgress=()=>{}}={}){
 if(!validEsamePhoto(file))throw Error('25 MB altında JPG, PNG, WebP veya HEIC fotoğrafı seçin.');
 try{return await openImage(file,ImageClass)}catch(original){
  if(!isHeicPhoto(file))throw Error('Fotoğraf açılamadı. JPG veya PNG olarak tekrar seçin.');
  onProgress(4,'iPhone HEIC fotoğrafı dönüştürülüyor');
  try{const {heicTo}=await deadline(import(OCR_ASSET+'heic-to.mjs'),25000,'HEIC dönüştürücü yüklenemedi.');
   const blob=await deadline(heicTo({blob:file,type:'image/jpeg',quality:.94}),30000,'HEIC fotoğrafı dönüştürülemedi.');
   return await openImage(blob,ImageClass)
  }catch{throw Error('HEIC fotoğrafı bu cihazda dönüştürülemedi. iPhone’da ekran görüntüsü alın veya JPEG olarak paylaşın.')}
 }
}
export function esameCanvasSize(width,height){
 if(!width||!height)throw Error('Fotoğraf boyutu geçersiz.');
 const scale=Math.min(3,2200/width,3000/Math.max(width,height),Math.sqrt(3_500_000/(width*height)));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
function makeEsameCanvas(doc,image){
 const size=esameCanvasSize(image.naturalWidth||image.width,image.naturalHeight||image.height),canvas=doc.createElement('canvas');
 canvas.width=size.width;canvas.height=size.height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Fotoğraf işlenemedi.');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
 return canvas;
}
async function readResults(file,{document:doc=globalThis.document,kind='first',onProgress=()=>{},ImageClass=globalThis.Image,sourceImage}={}){
 if(!validEsamePhoto(file))throw Error('25 MB altında JPG, PNG, WebP veya HEIC fotoğrafı seçin.');
 let worker,abandoned=false;
 const report=(p,label)=>onProgress(p,label);
 try{
  report(2,'Fotoğraf hazırlanıyor');
  const image=sourceImage||await openEsameImage(file,{ImageClass,onProgress}),canvas=makeEsameCanvas(doc,image);
  report(6,'Okuma motoru hazırlanıyor');
  const engine=await loadEngine(doc);
  let fail;const failure=new Promise((_,reject)=>{fail=reject});let pass=0,lastProgress=6;
  const work=Promise.resolve(engine.createWorker('tur+eng',1,{
   workerPath:OCR_ASSET+'worker.min.js',workerBlobURL:false,corePath:OCR_ASSET,langPath:OCR_ASSET,cachePath:'ks-esame-v175',cacheMethod:'write',
   errorHandler:e=>fail(Error(typeof e==='string'?e:'Okuma motoru hata verdi.')),
   logger:m=>{const p=m.status==='recognizing text'?25+pass*35+Math.round((m.progress||0)*35):m.status==='initializing api'?22:10+Math.round((m.progress||0)*10);lastProgress=Math.max(lastProgress,Math.min(96,p));report(lastProgress,m.status==='recognizing text'?'Esame okunuyor':'Türkçe okuma motoru hazırlanıyor')}
  })).then(w=>{if(abandoned){void w.terminate();throw Error('Okuma süresi doldu.')}return w});
  worker=await deadline(Promise.race([work,failure]),60000,'Okuma motoru zamanında yüklenemedi. Bağlantıyı kontrol edip yeniden deneyin.');
  const results=[];
  for(const mode of ['6','11']){
   await deadline(Promise.race([worker.setParameters({tessedit_pageseg_mode:mode}),failure]),10000,'Okuma motoru yanıt vermedi.');
   results.push((await deadline(Promise.race([worker.recognize(canvas),failure]),75000,'Fotoğrafın okunması zaman aşımına uğradı. Tabloyu daha yakından çekin.')).data);pass++;
   if(kind==='first'&&parseEsameRows(results[0].text).length===11)break;
  }
  report(100,'Fotoğraf okundu');return results;
 }finally{abandoned=true;if(worker)await worker.terminate().catch(()=>{})}
}
export async function readEsamePhoto(file,options={}){
 const results=await readResults(file,options);
 const rows=bestEsameResult(results,options.kind||'first');if(!rows.length)throw Error('Forma numarası ve ad soyad okunamadı; yalnızca F.NO ve AD SOYAD sütunlarını daha yakından çekin.');
 return rows;
}

export async function readKnownRosterPhoto(file,players,options={}){
 const results=await readResults(file,options),key=s=>String(s||'').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i').replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
 const candidates=results.map(result=>{const found=new Map();for(const line of result.text.split(/\r?\n/)){const norm=' '+key(line)+' ';for(const p of players){const k=key(p.name);if(k&&norm.includes(' '+k+' ')&&!found.has(k)){const number=line.match(/^\s*(\d{1,2})\s*[.\-–:) ]/)?.[1]||p.number||'';found.set(k,number?number+' '+p.name:p.name)}}}return {rows:[...found.values()],confidence:Number(result.confidence)||0}});
 candidates.sort((a,b)=>b.rows.length-a.rows.length||b.confidence-a.confidence);
 if(!candidates[0]?.rows.length)throw Error('Güvenilir futbolcu adı bulunamadı. Tabloyu daha yakından çekin.');
 return candidates[0].rows;
}
