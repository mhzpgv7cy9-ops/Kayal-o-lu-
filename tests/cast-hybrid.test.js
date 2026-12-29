import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeCastChanges,newCastEvents,CAST_EVENT_KEYS,CAST_DESK_KEYS,castDeskKey} from '../public/cast-hybrid.js';
import {CAST_EVENTS} from '../public/cast-match.js';
const at=200000,base={match:{id:'test',home:'Kayalıoğluspor',away:'Rakip',homeScore:0,awayScore:0,minute:'12:00',status:'live'},phase:'first',running:true,seconds:720,updatedAt:at,events:[],redCards:{home:0,away:0},scene:'camera',programVolume:100,programMuted:false,showLogo:true};
const gol=(side)=>({label:'GOL',side,minute:'12:01'});
test('concurrent phone and keyboard goals preserve both score deltas and both events',()=>{
 const l={...base,updatedAt:at+1000,seconds:721,match:{...base.match,homeScore:1},events:[gol('home')]};
 const r={...base,updatedAt:at+1000,seconds:721,match:{...base.match,awayScore:1},events:[gol('away')]};
 const merged=mergeCastChanges(base,l,r,at+2000);
 assert.deepEqual([merged.match.homeScore,merged.match.awayScore],[1,1]);
 assert.deepEqual(merged.events,[gol('home'),gol('away')]);
 assert.equal(merged.seconds,722);
});
test('late local goal and remote card, volume, roster, clock pause do not overwrite each other',()=>{
 const l={...base,seconds:722,updatedAt:at+2000,match:{...base.match,homeScore:1},events:[gol('home')]};
 const r={...base,seconds:721,updatedAt:at+1000,running:false,programVolume:30,programMuted:true,redCards:{home:0,away:1},match:{...base.match,awayLineup:'1 Player'},events:[{label:'KIRMIZI KART',side:'away',minute:'12:01'}]};
 const m=mergeCastChanges(base,l,r,at+2000);
 assert.equal(m.running,false);assert.equal(m.seconds,721);assert.equal(m.programVolume,30);assert.equal(m.programMuted,true);
 assert.equal(m.redCards.away,1);assert.equal(m.match.awayLineup,'1 Player');assert.equal(m.events.length,2);
});
test('same side goal deltas merge and negative correction clamps',()=>{
 const l={...base,match:{...base.match,homeScore:1},events:[gol('home')]};
 const r={...l};assert.equal(mergeCastChanges(base,l,r,at).match.homeScore,2);
 const correction={...l,match:{...base.match,homeScore:0}};assert.equal(mergeCastChanges(l,correction,base,at).match.homeScore,0);
});
test('new events prefix including repeated same event is retained exactly',()=>{
 const a=gol('home'),b=gol('away');assert.deepEqual(newCastEvents([a],[a,a]),[a]);assert.deepEqual(newCastEvents([a],[b,a]),[b]);assert.deepEqual(newCastEvents([a],[a]),[]);
});
test('all 25 football actions have unique key, and editing/IME/repeat/modified shortcuts ignored',()=>{
 assert.equal(CAST_EVENT_KEYS.length,CAST_EVENTS.length);assert.equal(new Set([...CAST_EVENT_KEYS,...Object.keys(CAST_DESK_KEYS)]).size,36);
 assert.equal(castDeskKey({key:'q'}),'Q');assert.equal(castDeskKey({key:';'}),';');
 for(const p of [{repeat:true},{isComposing:true},{metaKey:true},{ctrlKey:true},{shiftKey:true},{altKey:true},{target:{closest:()=>true}}])assert.equal(castDeskKey({key:'1',...p}),'');
});

test('join order: live phone keeps the exact programme, open camera before YouTube also keeps it, cold phone uses PC setup',async()=>{
 const {hybridJoinSeed}=await import('../public/cast-hybrid.js');
 const desk={...base,phase:'ready',running:false,seconds:0,events:[],match:{...base.match,homeScore:0,awayScore:0},magazineCaption:'BİRAZDAN'};
 const phone={...base,seconds:741,match:{...base.match,homeScore:2,awayScore:1},events:[gol('home')],newsTicker:{items:['Haber']},magazineSponsors:false,programVolume:73};
 assert.deepEqual(hybridJoinSeed(phone,desk,{publishing:true,hasCamera:true}),phone);
 const pre={...desk,magazineCaption:'CANLI YAYIN',programVolume:35};
 assert.deepEqual(hybridJoinSeed(pre,desk,{publishing:false,hasCamera:true}),pre);
 assert.deepEqual(hybridJoinSeed(pre,desk,{publishing:false,hasCamera:false}),desk);
 assert.deepEqual(hybridJoinSeed(phone,desk,{publishing:false,hasCamera:false}),phone);
});
