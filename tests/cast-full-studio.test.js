import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('both full studios have a persistent picture-level YouTube entry, with actual start at top of dialog',()=>{
 const s=read('public/broadcast-studio.js'),yt=read('public/cast-youtube.js'),control=read('public/cast-live-control.js'),css=read('public/broadcast-studio.css');
 assert.match(s,/const previewYouTube=button\(doc,'YouTube yayını'/);
 assert.match(s,/previewControls\.append\([^\n]*previewYouTube,previewQuality,studioQuick,previewExpand\)/);
 assert.match(s,/if\(cameraOnly\|\|captureOnly\(\)\)\{switchToFullStudio\(true\);return\}openTool\('youtube'\)/);
 assert.match(yt,/root\.insertBefore\(direct\.element,status\)/);
 assert.match(control,/element\.append\(heading,actions,status,row,note,watch\)/);
 assert.match(control,/● YouTube yayını başlat/);
 assert.doesNotMatch(css,/\.cast-hybrid-desk \.cast-tool-dock \[data-tool="youtube"\]/);
 assert.match(s,/isProgramReady:\(\)=>active&&!deviceTestBusy&&!hybridDesk\(\)/);
 assert.match(s,/getProgramBlockReason:\(\)=>deviceTestBusy\?[^\n]+:hybridDesk\(\)/);
});
test('paired phone can use match settings and leave room without waiting for network or stopping encoder',()=>{
 const s=read('public/broadcast-studio.js'),app=read('public/app.js');
 assert.match(s,/function applyTeamSettings\(\)\{if\(captureOnly\(\)\|\|cameraOnly\)return/);
 assert.match(s,/select\.disabled=cameraOnly\|\|captureOnly\(\)/);
 const part=s.slice(s.indexOf('function switchToFullStudio('),s.indexOf('const fullModeBtn='));
 assert.match(part,/detachRoom\(\);void roomApi/);
 assert.doesNotMatch(part,/stopPublishing|yt\.dispose|closeCamera\(/);
 assert.match(s,/const keepLocal=role==='camera'&&publishingCamera/);
 assert.match(s,/if\(!keepLocal\)\{replay\.detach\(\);cleanAttached=false\}/);
 assert.match(s,/if\(e\.status===404\|\|hybridPhone\(\)&&\[401,403\]\.includes\(e\.status\)\)/);
 assert.match(part,/location\.assign\('\/#admin\/broadcast'\)/);
 assert.match(app,/if\(location\.hash==='#admin\/broadcast'\)\{editGroup='broadcast'/);
});
