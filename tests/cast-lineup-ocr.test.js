import test from 'node:test';import assert from 'node:assert/strict';
import {parseEsameRows,bestEsameResult,normalizeKnownEsame} from '../public/cast-lineup-ocr.js';
import {sanitizeCastState} from '../lib/cast-room.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
test('OCR preserves football shirt numbers and names, ignores private digits and headings',()=>{
 const rows=parseEsameRows('F.NO ADI SOYADI LİSANS\n9 Osman Çakır 12345678901\n16 Emrecan Alkan 101010101010\n9 Tekrar Oyuncu\n22 Haktan Morgül | 10/01/2000\n6 Furkan Okka\nTFF BELGESİ\n31 762923');
 assert.deepEqual(rows,['9 Osman Çakır','16 Emrecan Alkan','22 Haktan Morgül','6 Furkan Okka']);
});
test('OCR prefers actual full 11 with no invented names',()=>{
 const full=Array.from({length:11},(_,i)=>(i+1)+' Ali Örnek').join('\n');
 assert.equal(bestEsameResult([{text:full,confidence:65},{text:'9 Osman Çakır',confidence:99}]).length,11);
 assert.deepEqual(bestEsameResult([{text:'Yalnızca başlık',confidence:95}]),[]);
});
test('remote snapshot supports two confirmed lineups, without transmitting OCR photos or raw IDs',()=>{
 const m={id:'fixture',home:'Karabulutspor',away:'Kayalıoğluspor',homeLineup:'1 Ali Örnek',awayLineup:'9 Osman Çakır',homeSubstitutes:'12 Veli Örnek',awaySubstitutes:'17 Atilla Yakıt',ocrImage:'data:image/png;base64,secret',rawOCR:'12345678901'};
 const result=sanitizeCastState({match:m,scene:'lineup'});assert.equal(result.match.homeLineup,m.homeLineup);assert.equal(result.match.awayLineup,m.awayLineup);assert.equal(result.match.ocrImage,undefined);assert.equal(result.match.rawOCR,undefined);
});
test('scoreboard celebration only for Kayalı goal, then returns to score and scorer',()=>{
 const draw=(goal,goalRemaining)=>{const words=[];const ctx={globalAlpha:1,save(){},restore(){},scale(){},translate(){},rotate(){},beginPath(){},arc(){words.push('ball')},fill(){},stroke(){},moveTo(){},lineTo(){},closePath(){},fillRect(){},fillText(v){words.push(v)},drawImage(){}};drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{match:{home:'Karabulutspor',away:'Kayalıoğluspor',homeScore:0,awayScore:1,status:'live'},goal,goalRemaining,goalText:'GOL · Osman Çakır'});return words};
 assert.equal(draw('away',6000).filter(x=>x==='ball').length,5);assert.ok(!draw('home',6000).includes('ball'));assert.ok(!draw('away',1500).includes('ball'));assert.ok(draw('away',1500).includes('GOL · Osman Çakır'));
});

test('known club player spelling corrected only on exact normalized text match',()=>assert.deepEqual(normalizeKnownEsame(['2 Osman Cakir','9 Firat Aydan','3 Uydurulmuş Ad'],[{name:'Osman Çakır'},{name:'Fırat Aydan'}]),['2 Osman Çakır','9 Fırat Aydan','3 Uydurulmuş Ad']));

test('OCR accepts mobile camera JPEG/HEIC, including iOS files with empty MIME, and bounds canvas memory',async()=>{
 const {validEsamePhoto,esameCanvasSize}=await import('../public/cast-lineup-ocr.js');
 const f=(name,type,size=500)=>({name,type,size});
 assert.equal(validEsamePhoto(f('IMG_1234.HEIC','')),true);
 assert.equal(validEsamePhoto(f('IMG_1234.HEIF','application/octet-stream')),true);
 assert.equal(validEsamePhoto(f('photo.jpg','image/jpeg')),true);
 assert.equal(validEsamePhoto(f('photo.png','image/png',25_000_001)),false);
 assert.equal(validEsamePhoto(f('bad.svg','image/svg+xml')),false);
 assert.equal(validEsamePhoto(f('bad.exe','')),false);
 const {width,height}=esameCanvasSize(4032,3024);
 assert.ok(width*height<=3_501_000&&width<=2200&&height<=3000);
 assert.ok(Math.abs(width/height-4032/3024)<.003);
 assert.throws(()=>esameCanvasSize(0,100),/geçersiz/);
});
test('OCR handles adjacent punctuation and table row prefixes without retaining license data',()=>{
 assert.deepEqual(parseEsameRows('1. 9 Osman Çakır 12345678901\n16|Emrecan Alkan\n6:Furkan Okka\n7 Çetin Örnek 01/01/2000'),['9 Osman Çakır','16 Emrecan Alkan','6 Furkan Okka','7 Çetin Örnek']);
});

test('whole esame OCR ranks full squad, rather than truncating to eleven',()=>{
 const all=Array.from({length:20},(_,i)=>(i+1)+' Ali Örnek'+String.fromCharCode(65+i)).join('\n');
 assert.equal(bestEsameResult([{text:all,confidence:70},{text:all.split('\n').slice(0,11).join('\n'),confidence:99}],'all').length,20);
});

test('printed section headings preserve substitutes even if OCR misses starters',async()=>{
 const {partitionEsameText,bestFullEsameResult}=await import('../public/cast-lineup-ocr.js');
 const raw='İLK 11\n1 Ali Örnek\n2 Veli Örnek\nYEDEK OYUNCULAR\n15 Cenk Örnek\n16 Mert Örnek';
 const result=partitionEsameText(raw);
 assert.equal(result.explicit,true);assert.deepEqual(result.field,['1 Ali Örnek','2 Veli Örnek']);assert.deepEqual(result.bench,['15 Cenk Örnek','16 Mert Örnek']);
 assert.equal(bestFullEsameResult([{text:raw,confidence:75},{text:raw.replace('YEDEK OYUNCULAR',''),confidence:99}]).explicit,true);
 const rows=Array.from({length:18},(_,i)=>(i+1)+' Ali Örnek'+String.fromCharCode(65+i)).join('\n');
 const fallback=partitionEsameText(rows);assert.equal(fallback.explicit,false);assert.equal(fallback.field.length,11);assert.equal(fallback.bench.length,7);
});
