import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PROGRAMS,HEADLINES,CARDS,clockSlot,scheduledCard,initialNewsTicker} from '../public/tv-schedule.js';
import {parseCastNews} from '../public/cast-news.js';
test('24 hour schedule follows Turkey time, midnight rollover, and next program',()=>{
 assert.equal(PROGRAMS.length,24);assert.equal(new Set(PROGRAMS).size,24);
 for(let h=0;h<24;h++){const now=Date.UTC(2026,11,29,h-3,30);const slot=clockSlot(now);assert.equal(slot.hour,h);assert.equal(slot.title,PROGRAMS[h]);assert.equal(slot.next,PROGRAMS[(h+1)%24]);assert.ok(scheduledCard(now).title)}
 assert.equal(clockSlot(Date.UTC(2026,11,29,21)).hour,0);
});
test('headline ticker is within existing production limits and all nine groups have independent source cards',()=>{
 assert.deepEqual(parseCastNews(HEADLINES.join('\n')),HEADLINES);
 assert.equal(CARDS.filter(c=>c.title.startsWith('Süper Amatör Lig')).length,3);
 assert.equal(CARDS.filter(c=>c.title.startsWith('1. Amatör Lig')).length,6);
 assert.ok(CARDS.every(c=>c.source&&c.url.startsWith('https://')));
});
test('studio starts with headlines, preserves prior edit and off state',()=>{
 assert.deepEqual(initialNewsTicker(null,null).items,HEADLINES);
 const previous={items:['Özel haber'],startedAt:123};
 assert.deepEqual(initialNewsTicker(previous,'Taslak'),{items:['Özel haber'],startedAt:123,draft:'Taslak'});
 assert.deepEqual(initialNewsTicker({items:[],startedAt:0},'Taslak').items,[]);
});
test('public channel entry point and offline shell are independent of encoder, studio starts ticker',()=>{
 const get=p=>readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
 assert.match(get('app.js'),/tvScheduleView\(\)/);assert.match(get('broadcast-studio.js'),/initialNewsTicker\(saved,/);
 assert.match(get('broadcast-studio.js'),/sessionStorage\.setItem\('ks-cast-news-active',JSON\.stringify\(newsTicker\)\)/);
 assert.ok(get('sw.js').includes('tv-schedule.js?v=224'));assert.ok(get('sw.js').includes('tv-program-library.js?v=224'));assert.ok(get('sw.js').includes('tv-schedule-view.js?v=231'));assert.ok(get('sw.js').includes('tv-hourly-feed.js?v=230'));assert.ok(get('sw.js').includes('tv-schedule.css?v=222'));
 assert.doesNotMatch(get('tv-schedule-view.js'),/getUserMedia|MediaRecorder|startBroadcast|RTMP/);
});
