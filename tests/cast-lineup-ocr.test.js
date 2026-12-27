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
 const draw=(goal,goalRemaining)=>{const words=[];const ctx={globalAlpha:1,save(){},restore(){},scale(){},fillRect(){},fillText(v){words.push(v)},drawImage(){}};drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{match:{home:'Karabulutspor',away:'Kayalıoğluspor',homeScore:0,awayScore:1,status:'live'},goal,goalRemaining,goalText:'GOL · Osman Çakır'});return words};
 assert.ok(draw('away',6000).includes('GOOOOOL'));assert.ok(!draw('home',6000).includes('GOOOOOL'));assert.ok(!draw('away',1500).includes('GOOOOOL'));assert.ok(draw('away',1500).includes('GOL · Osman Çakır'));
});

test('known club player spelling corrected only on exact normalized text match',()=>assert.deepEqual(normalizeKnownEsame(['2 Osman Cakir','9 Firat Aydan','3 Uydurulmuş Ad'],[{name:'Osman Çakır'},{name:'Fırat Aydan'}]),['2 Osman Çakır','9 Fırat Aydan','3 Uydurulmuş Ad']));
