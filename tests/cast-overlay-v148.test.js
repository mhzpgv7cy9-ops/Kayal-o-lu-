import test from 'node:test';
import assert from 'node:assert/strict';
import {remoteRoom,shortTeam,kitColor,readableKitText,remoteClock,remoteDisplay} from '../public/cast-overlay.js';
const room='0123456789abcdef0123456789abcdef';
test('remote viewer accepts high entropy room fragment only',()=>{
 assert.equal(remoteRoom('#room='+room),room);assert.equal(remoteRoom('#room=<bad>'),'');assert.equal(remoteRoom('#room=1234'),'');
});
test('three letter club labels and contrast follow kit colors',()=>{
 assert.equal(shortTeam('Kayalıoğluspor'),'KAY');assert.equal(shortTeam('Karabulutspor'),'KAR');assert.equal(shortTeam('Karakurt Gençlikspor'),'KRT');assert.equal(shortTeam('Gölmarmara'),'GÖL');assert.equal(kitColor('red'),'#3d174f');assert.equal(readableKitText('#ffdd00'),'#141414');assert.equal(readableKitText('#0000ff'),'#ffffff');
});
test('remote clock runs independently of polling, freezes when paused or disconnected',()=>{
 const state={match:{home:'Kayalıoğlu',away:'Karabulutspor',homeScore:1,awayScore:0,status:'live'},updatedAt:100000,seconds:2820,running:true,phase:'second',goalText:'Fırat Aydan',eventText:'Sarı kart',eventUntil:106000};
 assert.equal(remoteClock(state,103000),'47:03');
 assert.equal(remoteClock({...state,running:false},103000),'47:00');
 assert.equal(remoteClock({...state,phase:'half'},103000),'DEVRE ARASI');
 assert.equal(remoteDisplay(state,103000).goal,'Fırat Aydan');
 assert.equal(remoteDisplay(state,107000).goal,'');
 assert.equal(remoteDisplay(state,107000,104000).time,'47:04');
 assert.equal(remoteDisplay(state,107000,104000).stale,true);
 assert.equal(remoteDisplay(state,119000,104000),null);
});
