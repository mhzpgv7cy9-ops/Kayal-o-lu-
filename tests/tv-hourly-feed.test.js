import test from 'node:test';
import assert from 'node:assert/strict';
import {validatedHourlyFeed,fetchHourlyFeed} from '../public/tv-hourly-feed.js';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const r=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const news={version:1,edition:'2026-12-30T02:00:00+03:00',status:'verified',headlines:[{category:'MANİSA',title:'Saatlik spor özeti',body:'Doğrulanmış haber.',source:'Manisa ASKF',url:'https://manisaaskf.com.tr/duyurular'}]};
test('hourly public feed validates schema, source and limits without executing any content',async()=>{
 assert.deepEqual(validatedHourlyFeed(news),news);assert.equal(validatedHourlyFeed({...news,headlines:[]}),null);
 for(const bad of ['javascript:alert(1)','https://example.com@evil.example/','http://manisaaskf.com.tr/'])assert.equal(validatedHourlyFeed({...news,headlines:[{...news.headlines[0],url:bad}]}),null);
 const got=await fetchHourlyFeed(async(url,init)=>{assert.ok(url.includes('/tv-hourly/tv-feed.json'));assert.equal(init.credentials,'omit');return {ok:true,text:async()=>JSON.stringify(news)}});assert.deepEqual(got,news)
});
test('Mac hourly programme output uses one encoder, independent updater and atomic local text/media; match transport untouched',()=>{
 const p=r('desktop-playout/hourly-playout.pl'),main=r('desktop-playout/kayalicast24.pl');
 assert.match(p,/hourly_updater\(\$ff\)/);assert.match(p,/hourly_writer\(\$ff,\$parts,\$limit\)/);assert.match(p,/drawtext=.*reload=30:expansion=none/);
 assert.match(p,/hourly_write\('hourly-ready.json'/);assert.match(p,/hourly_file_sha\("\$raw\.part"\) ne \$v->\{sha256\}/);assert.match(p,/hourly_has_drawtext\(\$ff\)/);assert.match(p,/hourly_prepared_media\(\$ff,'programme'/);assert.match(p,/hourly_prepared_media\(\$ff,'documentary'/);assert.match(p,/if \$native_text/);
 assert.match(main,/--hourly-stream/);assert.match(main,/archive-parts.json/);assert.match(main,/'-d','-i','-s',@args/);
 assert.match(r('public/tv-schedule-view.js'),/refreshHourly\(\)/);
 assert.equal(JSON.parse(r('vercel.json')).git.deploymentEnabled['*'],false);
 const syntax=spawnSync('perl',['-c',new URL('../desktop-playout/hourly-playout.pl',import.meta.url).pathname],{encoding:'utf8'});if(!syntax.error)assert.equal(syntax.status,0,syntax.stderr);
});
test('long feature and club highlight validation are separate from hourly news file',()=>{
 const feature={title:'Chamonix 1924',creator:'Jean de Rovera',license:'Public Domain',silent:true,sha256:'1'.repeat(64),seconds:2236,bytes:82951508,url:'https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2d/chamonix.webm/chamonix.webm.360p.vp9.webm'};
 const highlight={title:'Kayalıoğluspor Gölmarmaraspor',license:'Club-owned',sha256:'2'.repeat(64),seconds:174};
 const feed=validatedHourlyFeed({...news,feature,highlight});assert.equal(feed.feature.seconds,2236);assert.equal(feed.highlight.kind,'highlight');assert.equal(validatedHourlyFeed({...news,feature:{...feature,url:'https://bad.example/video.webm'}}).feature,undefined);
});
