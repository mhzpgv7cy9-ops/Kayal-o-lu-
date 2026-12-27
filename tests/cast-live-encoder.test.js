import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DASH_FORMAT,encodeBase64,joinBytes} from '../public/cast-live-encoder.js';
import {drawBroadcastFrame} from '../public/broadcast-studio.js';
test('DASH client encodes bounded binary segments without corrupting bytes',()=>{
 const data=Uint8Array.from({length:1048576},(_,i)=>i%256);
 assert.deepEqual(Buffer.from(encodeBase64(data),'base64'),Buffer.from(data));
 assert.deepEqual(joinBytes(data.subarray(0,13),data.subarray(13)),data);
 assert.deepEqual(DASH_FORMAT,{container:'webm',width:1280,height:720,frameRate:30,codecs:'vp8,opus'});
});
test('program output contains live graphics without false rehearsal watermark',()=>{
 const outputs=[];const ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v){outputs.push(v)},drawImage(){}};
 drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{test:false,match:{home:'Kayalıoğluspor',away:'Karabulutspor',homeScore:1,awayScore:0,status:'live',minute:'20:00'}});
 assert.ok(outputs.includes('1  :  0'));assert.ok(!outputs.includes('DENEME • YAYIN YOK'));
});
test('direct broadcast is restricted to club channel and explicit private-default action',()=>{
 const control=readFileSync(new URL('../public/cast-live-control.js',import.meta.url),'utf8'),studio=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(control,/UC5hDAWoPiNP-qc9fmiwo7CA/);assert.match(control,/option\(privacy,'private'/);assert.match(control,/isProgramReady\?\.\(\)/);assert.match(control,/state\.canStart&&segments>0/);assert.match(control,/state\.lifecycleStatus==='live'/);
 assert.match(studio,/getProgramCanvas:\(\)=>\{if\(doc.hidden\)renderProgramFrame/);assert.match(studio,/getProgramAudioTrack:/);assert.match(studio,/test:!\['buffering','starting','live'\]/);
});
