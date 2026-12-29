import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,statSync,readFileSync} from 'node:fs';
import {TV_LIBRARY,programmeOrder,programmeAt,TV_PROGRAM_SOURCES} from '../public/tv-program-library.js';
import {sanitizeCastState} from '../lib/cast-room.js';
test('every hour and moment has a playable allowed local video and a valid offset, key and next programme',()=>{
 const start=Date.UTC(2026,11,29,21);let last=null,transitions=0;
 for(let sec=0;sec<86400;sec+=7){const p=programmeAt(start+1000*sec);assert.ok(TV_LIBRARY[p.id]);assert.equal(p.url,TV_LIBRARY[p.id].url);assert.ok(p.offset>=0&&p.offset<p.duration);assert.ok(p.key&&p.next&&p.programme);if(last!==p.key)transitions++;last=p.key}
 assert.ok(transitions>200);for(let h=0;h<24;h++)assert.equal(new Set(programmeOrder(h)).size,24);assert.equal(new Set(Array.from({length:24},(_,h)=>programmeOrder(h)[0])).size,24);
});
test('library has 24 video files and explicit license/credit inventory, none precached',()=>{
 assert.equal(Object.keys(TV_LIBRARY).length,24);const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 for(const p of Object.values(TV_LIBRARY)){const file=new URL('../public'+p.url,import.meta.url);assert.ok(existsSync(file));assert.ok(statSync(file).size>1000);assert.ok(p.duration>0);assert.ok(!sw.includes(p.url))}
 const credits=readFileSync(new URL('../public'+TV_PROGRAM_SOURCES,import.meta.url),'utf8');assert.match(credits,/Samson Ssemakadde/);assert.match(credits,/Maximilian Schönherr/);assert.match(credits,/Yiga Norvan Bashir/);assert.match(credits,/creativecommons\.org\/licenses\/by-sa\/4\.0/);
});
test('room permits only known program IDs and stops programme state at running kickoff',()=>{
 const now=Date.now();for(const kind of ['schedule', ...Object.keys(TV_LIBRARY).map(k=>'program-'+k)]){const s=sanitizeCastState({bulletinKind:kind,bulletinStartedAt:now},now);assert.equal(s.bulletinKind,kind);assert.equal(s.bulletinStartedAt,now);const live=sanitizeCastState({...s,running:true},now);assert.equal(live.bulletinStartedAt,0)}
 assert.throws(()=>sanitizeCastState({bulletinKind:'https://bad.example/movie.mp4',bulletinStartedAt:now},now),{status:400});
});
