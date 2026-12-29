import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAST_VOICE_DEFAULT,CAST_VOICE_NATURAL,normalizeCastVoice,castVoiceEnabled,castRoomVoice,castVoiceSignalMissing,castGateStep,createCastVoiceProcessor} from '../public/cast-voice.js';
import {mergeCastChanges} from '../public/cast-hybrid.js';
test('voice controls begin in safe raw mode even when old room settings requested isolation',()=>{
 assert.deepEqual(normalizeCastVoice(null),CAST_VOICE_DEFAULT);
 assert.deepEqual(normalizeCastVoice({tone:'bad',isolation:'__proto__'}),CAST_VOICE_DEFAULT);
 assert.deepEqual(normalizeCastVoice(CAST_VOICE_NATURAL),CAST_VOICE_NATURAL);
 assert.equal(castVoiceEnabled(CAST_VOICE_DEFAULT),false);
 assert.deepEqual(castRoomVoice({voiceTone:'spiker',voiceIsolation:'strong'}),CAST_VOICE_NATURAL);
 assert.deepEqual(castRoomVoice({voiceOptIn:true,voiceTone:'spiker',voiceIsolation:'strong'}),{tone:'spiker',isolation:'strong'});
 assert.equal(castVoiceSignalMissing(.03,.00005,1),true);
 assert.equal(castVoiceSignalMissing(.03,.015,1),false);
 assert.equal(castVoiceSignalMissing(.03,0,0),false);

});
test('near voice opens the expander, distant low-level input is attenuated, brief syllable gaps stay open',()=>{
 const near=castGateStep(.12,'strong',{},100);
 assert.equal(near.gain,1);
 assert.equal(castGateStep(.002,'strong',near,200).gain,1);
 assert.equal(castGateStep(.002,'strong',near,400).gain,.2);
 assert.equal(castGateStep(.002,'balanced',{},400).gain,.35);
 assert.equal(castGateStep(.002,'light',{},400).gain,.5);
 assert.equal(castGateStep(.002,'off',{},400).gain,1);
 assert.equal(castGateStep(.032,'strong',{},400).gain,1);
});
test('processor bypass keeps unsupported browser audio connected and closes its graph',()=>{
 const conn=[],gain={connect:n=>conn.push(n),disconnect:()=>conn.push('closed')},out={};
 const processor=createCastVoiceProcessor({createGain:()=>gain},out);
 processor.setSettings(CAST_VOICE_DEFAULT);assert.deepEqual(conn,[out]);processor.close();assert.deepEqual(conn,[out,'closed']);
});
test('hybrid room voice adjustments merge independently of score and master mute',()=>{
 const base={voiceTone:'spiker',voiceIsolation:'balanced',programMuted:false,seconds:0,updatedAt:100,events:[]};
 const local={...base,voiceIsolation:'strong'},remote={...base,programMuted:true,voiceTone:'natural'};
 const result=mergeCastChanges(base,local,remote,200);assert.equal(result.voiceIsolation,'strong');assert.equal(result.voiceTone,'natural');assert.equal(result.programMuted,true);
});
test('same voice settings reach the actual DASH audio path and offline shell',()=>{
 const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(get('public/broadcast-studio.js'),/getProgramVoice:\(\)=>bulletinAudioTrack\(\)\?/);
 assert.match(get('public/broadcast-studio.js'),/applyVoiceSettings\(castRoomVoice\(st\)/);
 assert.match(get('public/cast-youtube.js'),/getProgramAudioGain,getProgramVoice,getProgramSourceInfo/);
 assert.match(get('public/cast-live-control.js'),/getVoiceSettings:getProgramVoice/);
 assert.match(get('public/cast-live-encoder.js'),/audio.setVoice\?\.\(getVoiceSettings\?\.\(\)\)/);
 assert.match(get('public/sw.js'),/cast-voice\.js\?v=211/);
 assert.match(get('lib/cast-room.js'),/voiceIsolation:enumOf\(value.voiceIsolation,\['off','light','balanced','strong'\],'off'\)/);
});
