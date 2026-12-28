import test from 'node:test';import assert from 'node:assert/strict';
import {CAST_EVENTS,kitTextColor,teamShort,rosterForMatch,substituteRoster,remoteMatch,roomCode} from '../public/cast-match.js';
test('each practical match incident has an independent event identifier',()=>{assert.equal(new Set(CAST_EVENTS.map(x=>x[0])).size,CAST_EVENTS.length);for(const id of ['goal','ownGoal','penaltyGoal','red','secondYellow','penaltyMissed','corner','foul','offside','injury'])assert.ok(CAST_EVENTS.some(x=>x[0]===id))});
test('club lineup belongs only to club side; rival unverified roster remains empty',()=>{const m={home:'Karabulutspor',away:'Kayalıoğluspor',lineup:'1 Kaleci\n4 Defans',substitutes:'9 Forvet'};assert.deepEqual(rosterForMatch(m,'home').field,[]);const r=rosterForMatch(m,'away');assert.deepEqual(r.field,['1 Kaleci','4 Defans']);const s=substituteRoster(r,'4 Defans','9 Forvet');assert.deepEqual(s.field,['1 Kaleci','9 Forvet']);assert.deepEqual(s.bench,[]);assert.equal(substituteRoster(s,'4 Defans','9 Forvet'),null)});
test('contrast, concise team names, room sharing and clock are deterministic',()=>{assert.equal(kitTextColor('#ffff00'),'#141414');assert.equal(kitTextColor('#000000'),'#ffffff');assert.equal(teamShort('Kayalıoğluspor'),'KAY');assert.equal(teamShort('Karakurt Gençlikspor'),'KRT');const state={match:{home:'A',away:'B'},seconds:60,running:true,updatedAt:10000,phase:'first'};assert.equal(remoteMatch(state,15000).minute,'01:05');assert.equal(roomCode('https://example.org/cast-overlay.html#room='+'a'.repeat(32)),'a'.repeat(32));assert.equal(roomCode('x'),'')});

test('whole club roster is selectable without inventing a starting XI or including coach',async()=>{
 const {mergeRosterPool,splitFullEsame,rosterIdentity}=await import('../public/cast-match.js');
 const {rosterProfiles}=await import('../public/player-profiles.js');
 const players=rosterProfiles([],[]),result=rosterForMatch({home:'Karabulutspor',away:'Kayalıoğluspor'},'away',players);
 assert.equal(result.pool.length,25);assert.equal(result.field.length,0);assert.equal(result.bench.length,0);assert.ok(!result.pool.some(x=>x.includes('Deniz Kerem')));
 const rows=Array.from({length:20},(_,i)=>(i+1)+' Oyuncu '+String.fromCharCode(65+i));
 const split=splitFullEsame(rows);assert.deepEqual(split.field,rows.slice(0,11));assert.deepEqual(split.bench,rows.slice(11));
 assert.deepEqual(mergeRosterPool(['35 Mehmet Pala'],['Mehmet Pala','Fırat Aydan']),['35 Mehmet Pala','Fırat Aydan']);
 assert.equal(rosterIdentity('9 Osman Çakır'),rosterIdentity('Osman Cakir'));
});

test('lineup holds 30 seconds, then reverses identical entrance without abrupt cut',async()=>{
 const {lineupMotion}=await import('../public/cast-match.js');const start=100000;
 assert.equal(lineupMotion(start,0,start+300).animationMs,300);
 assert.equal(lineupMotion(start,0,start+29999).animationMs,1000);
 assert.deepEqual(lineupMotion(start,0,start+30000),{elapsed:30000,animationMs:1000,closing:true,done:false});
 assert.equal(lineupMotion(start,0,start+30700).animationMs,300);
 assert.equal(lineupMotion(start,0,start+31000).done,true);
 assert.equal(lineupMotion(start,start+400,start+500).animationMs,300);
 assert.equal(lineupMotion(start,start+400,start+800).done,true);
});
