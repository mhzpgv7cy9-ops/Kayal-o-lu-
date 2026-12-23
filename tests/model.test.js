import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,sanitize} from '../lib/model.js';
test('empty club contains no invented data',()=>assert.deepEqual(sanitize(blank()),blank()));
test('rejects unsafe image URI',()=>{const d=blank();d.news=[{id:'1',title:'Test',date:'2026-12-23',body:'Test',image:'javascript:alert(1)'}];assert.throws(()=>sanitize(d))});
test('validates score and standings',()=>{const d=blank();d.matches=[{id:'1',home:'Test A',away:'Test B',date:'2026-12-23T14:00',status:'live',homeScore:'2',awayScore:'1'}];assert.equal(sanitize(d).matches[0].homeScore,2);d.matches[0].homeScore='';assert.throws(()=>sanitize(d));d.matches=[];d.standings=[{id:'1',team:'Test',played:'2',won:'1',drawn:'0',lost:'0',gf:'3',ga:'1',points:'3'}];assert.throws(()=>sanitize(d))});
test('rejects non-YouTube link and arbitrary video',()=>{const d=blank();d.youtube.channel='https://example.com/@test';assert.throws(()=>sanitize(d));d.youtube.channel='https://www.youtube.com/@test';d.youtube.video='x';assert.throws(()=>sanitize(d));d.youtube.video='abcdefghijk';assert.equal(sanitize(d).youtube.video,'abcdefghijk')});
