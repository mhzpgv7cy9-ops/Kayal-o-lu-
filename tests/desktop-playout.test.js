import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('desktop 24h mode is separate from match encoder and streams only the licensed programme master',()=>{
 const p=read('desktop-playout/kayalicast24.pl'),s=read('public/broadcast-studio.js'),l=read('desktop-playout/KayaliCast24.command');
 assert.match(p,/'-stream_loop','-1','-re','-i',\$MASTER/);assert.match(p,/'-c','copy','-t','86400'/);
 assert.match(p,/rtmps:\/\/a\.rtmps\.youtube\.com:443\/live2\/\$key/);assert.match(p, /exec\('\/usr\/bin\/caffeinate','-d','-i','-s',@args\)/);
 assert.match(p,/LocalAddr=>'127\.0\.0\.1'/);assert.match(p,/\$h\{host\}/);assert.match(p,/\$h\{origin\}/);assert.match(p,/\$f\{token\}/);
 assert.match(p,/verified_download/);assert.match(p,/sha256/i);assert.doesNotMatch(p,/getUserMedia|avfoundation|dshow|v4l2/);
 assert.match(l,/nohup/);assert.match(s,/KayaliCast24-Mac\.zip/);assert.match(s,/127\.0\.0\.1:18756/);
 assert.ok(existsSync(new URL('../public/downloads/KayaliCast24-Mac.zip',import.meta.url)));
 assert.match(read('api/cast-youtube.js'),/DASH_TTL=6\*3600/);
 const syntax=spawnSync('perl',['-c',new URL('../desktop-playout/kayalicast24.pl',import.meta.url).pathname],{encoding:'utf8'});
 if(!syntax.error)assert.equal(syntax.status,0,syntax.stderr)
});
