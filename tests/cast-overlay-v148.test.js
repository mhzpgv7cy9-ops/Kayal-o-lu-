import test from 'node:test';
import assert from 'node:assert/strict';
import {remoteRoom,shortTeam,kitColor,readableKitText,remoteClock,remoteDisplay,teamCrestURL,sponsorOnly,imageURL,outputScene} from '../public/cast-overlay.js';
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

test('club crests fall back to known artwork and never use external sources',()=>{
 const origin='https://kayaliogluspor.vercel.app';
 assert.equal(teamCrestURL('Kayalıoğluspor','',origin),origin+'/club-logo.png');
 assert.equal(teamCrestURL('Karabulutspor','https://external.test/evil.png',origin),origin+'/crests/karabulut.png');
 assert.equal(teamCrestURL('Karabulutspor','/media/override.png',origin),origin+'/media/override.png');
 assert.equal(teamCrestURL('Bilinmeyen SK','https://external.test/logo.png',origin),'');
 assert.equal(imageURL('',origin),'');
});
test('sponsor is image only and requires a same-origin logo',()=>{
 const origin='https://kayaliogluspor.vercel.app';
 assert.equal(sponsorOnly({showSponsor:true,sponsorName:'Sponsor'},origin),'');
 assert.equal(sponsorOnly({showSponsor:false,sponsorImage:'/media/logo.png'},origin),'');
 assert.equal(sponsorOnly({showSponsor:true,sponsorImage:'https://external.test/logo.png'},origin),'');
 assert.equal(sponsorOnly({showSponsor:true,sponsorImage:'/api/club?action=image&id=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'},origin),origin+'/api/club?action=image&id=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
});

test('public OBS output keeps an integrated static logo; advertiser scenes and videos fall back to live camera',()=>{
 for(const value of ['sponsor','video','ad','commercial','unknown',null])assert.equal(outputScene(value),'camera');
 for(const value of ['ready','lineup','half','end','camera'])assert.equal(outputScene(value),value);
});
