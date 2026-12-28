import test from 'node:test';
import assert from 'node:assert/strict';
import {remoteRoom,shortTeam,kitColor,readableKitText,remoteClock,remoteDisplay,teamCrestURL,sponsorOnly,imageURL,outputScene,clubGoalActive,lineupColumns} from '../public/cast-overlay.js';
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

test('only confirmed Kayalıoğlu side goals celebrate; first five seconds, then ordinary scorer',()=>{
 const match={home:'Kayalıoğlu Spor Kulübü',away:'Karabulutspor',homeScore:1,awayScore:0,status:'live'};
 const s={match,goalSide:'home',goalText:'GOL · Fırat Aydan',eventUntil:107000};
 assert.equal(clubGoalActive(s,100000),true);
 assert.equal(clubGoalActive(s,104999),true);
 assert.equal(clubGoalActive(s,105000),false);
 assert.equal(remoteDisplay(s,106999).goal,s.goalText);
 assert.equal(remoteDisplay(s,107000).goal,'');
 assert.equal(clubGoalActive({...s,goalSide:'away'},100000),false);
 assert.equal(clubGoalActive({...s,goalSide:'',eventText:'PENALTI',goalText:''},100000),false);
 assert.equal(clubGoalActive({...s,goalText:''},100000),false);
 assert.equal(clubGoalActive({...s,match:{home:'Karabulutspor',away:'Kayalıoğluspor'},goalSide:'away'},100000),true);
 assert.equal(clubGoalActive({...s,match:{home:'Kayalıoğlu Akademi',away:'Karabulutspor'}},100000),false);
 assert.equal(clubGoalActive(s,100000,99000),false);
});
test('lineup has both explicit teams, legacy club-only roster stays on correct side',()=>{
 const match={home:'Karabulutspor',away:'Kayalıoğluspor',lineup:'1 Ali\n2 Bora'};
 assert.deepEqual(lineupColumns(match).map(t=>t.players),[[],['1 Ali','2 Bora']]);
 assert.deepEqual(lineupColumns({...match,homeLineup:'1 Kemal',awayLineup:'2 Deniz'}).map(t=>t.players),[['1 Kemal'],['2 Deniz']]);
 assert.deepEqual(lineupColumns({...match,homeLineup:'',awayLineup:''}).map(t=>t.players),[[],[]]);
 assert.deepEqual(lineupColumns({home:'Kayalıoğluspor',away:'Karabulutspor',lineup:'3 Deniz'}).map(t=>t.players),[['3 Deniz'],[]]);
 assert.equal(lineupColumns({homeLineup:Array.from({length:14},(_,i)=>'Oyuncu '+i).join('\n')})[0].players.length,11);
});
test('OBS graphic retains announced added time independently of the running clock',()=>{const s={match:{home:'A',away:'B',homeScore:1,awayScore:0,status:'live'},updatedAt:100000,seconds:5400,running:true,phase:'second',addedMinutes:5};assert.equal(remoteDisplay(s,103000).time,'90:03');assert.equal(remoteDisplay(s,103000).addedMinutes,5);assert.equal(remoteDisplay({...s,addedMinutes:0,phase:'half'},104000).addedMinutes,0)});
test('lineup graphic omits unfilled rival, keeps confirmed reserves and pages without inventing lineup',async()=>{
 const {lineupVisibleColumns,lineupHeading,lineupBenchPage}=await import('../public/cast-match.js');
 const starting=Array.from({length:11},(_,i)=>(i+1)+' Oyuncu '+i).join('\n'),bench=Array.from({length:20},(_,i)=>(12+i)+' Yedek '+i);
 const match={home:'Rakipspor',away:'Kayalıoğluspor',awayLineup:starting,awaySubstitutes:bench.join('\n')};
 assert.equal(lineupVisibleColumns(match).length,1);assert.equal(lineupHeading(match),'İLK 11');
 assert.deepEqual(lineupVisibleColumns(match)[0].bench,bench);
 assert.deepEqual(lineupBenchPage(bench,2000).players,bench.slice(0,16));assert.deepEqual(lineupBenchPage(bench,8000).players,bench.slice(16));
 assert.equal(lineupHeading({...match,awayLineup:'1 Oyuncu'}),'KADRO BİLGİSİ');
});
