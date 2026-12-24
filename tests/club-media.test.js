import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {newsMedia,matchMedia,CLUB_MEDIA,archiveMedia} from '../public/club-media.js';
import {sanitize,blank} from '../lib/model.js';
test('each real archive article has an accurately captioned local visual',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const rows=JSON.parse(app.match(/const pressArchive=(\[.*?\]);/)[1]);
 assert.equal(rows.length,11);
 for(const row of rows){const m=newsMedia(row);assert(m.caption);assert(existsSync(new URL('../public'+m.src,import.meta.url))||m===CLUB_MEDIA.crest);}
 for(const m of archiveMedia){const bytes=readFileSync(new URL('../public'+m.src,import.meta.url));assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');assert(bytes.length<500000)}
 assert.match(newsMedia(rows[0]).caption,/maç özeti grafiği/);assert.match(newsMedia(rows[2]).caption,/Cevdet Yıldırım/);
});
test('match media never associates photo with a different fixture, custom photo takes precedence',()=>{
 const soma={home:'Turgutalp Gençlikspor',away:'Kayalıoğluspor',date:'2026-12-13T12:00'};
 assert.equal(matchMedia(soma),CLUB_MEDIA.soma);
 assert.equal(matchMedia({...soma,date:'2027-01-13T12:00'}),null);
 assert.equal(matchMedia({...soma,home:'Karakurtspor'}),null);
 assert.equal(matchMedia({home:'Kayalıoğluspor',away:'Gölmarmaraspor',date:'2026-12-19T14:00'}),CLUB_MEDIA.result);
 assert.equal(matchMedia({home:'Kırkağaç Altay (Gördes)',away:'Kayalıoğluspor',date:'2026-12-06T14:00'}),CLUB_MEDIA.white);
 assert.deepEqual(matchMedia({...soma,image:'https://example.org/new.jpg',imageCaption:'Yeni fotoğraf'}),{src:'https://example.org/new.jpg',caption:'Yeni fotoğraf'});
 assert.equal(newsMedia({id:'press-2026-2',image:'javascript:alert(1)'}),CLUB_MEDIA.soma);
});
test('admin photo and credit survive model normalization; existing rows still work',()=>{
 const d=blank();d.matches=[{id:'fixture',home:'Kayalıoğluspor',away:'Gölmarmaraspor',date:'2026-12-19T14:00',status:'scheduled',image:'https://example.org/photo.webp',imageCaption:'Kulüp arşivi'}];
 d.news=[{id:'press-2026-0',title:'Haber',date:'2026-12-19',body:'Maç',imageCaption:'Fotoğraf kaynağı'}];
 d.archive=[{id:'old',title:'Arşiv',body:'Anılar'}];
 const s=sanitize(d);assert.equal(s.matches[0].imageCaption,'Kulüp arşivi');assert.equal(s.matches[0].image,'https://example.org/photo.webp');assert.equal(s.news[0].imageCaption,'Fotoğraf kaynağı');assert.equal(s.archive[0].image,'');
});
