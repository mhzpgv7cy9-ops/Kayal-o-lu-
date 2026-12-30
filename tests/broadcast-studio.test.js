import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {broadcastScore,localCameraConstraints,stopMedia,drawBroadcastFrame} from '../public/broadcast-studio.js';
test('score only reflects actual match; null is not a fabricated zero',()=>{assert.equal(broadcastScore({home:'Karabulut',away:'Kayalıoğlu',status:'scheduled',homeScore:null,awayScore:null}).score,'–  :  –');assert.equal(broadcastScore({home:'A',away:'B',status:'live',homeScore:1,awayScore:0,minute:'75'}).score,'1  :  0');assert.equal(broadcastScore({status:'finished'}).time,'MAÇ SONU')});
test('camera requested only with device-appropriate 720p/1080p and tracks stop',()=>{assert.equal(localCameraConstraints().video.width.ideal,1280);assert.equal(localCameraConstraints('1080').video.width.ideal,1920);let stopped=0;stopMedia({getTracks:()=>[{stop(){stopped++}},{stop(){stopped++}}]});assert.equal(stopped,2)});
test('video canvas draws score and test indicator; no fake stream or invented lineup',()=>{const outputs=[];const ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v){outputs.push(v)},drawImage(){}};drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{scene:'lineup',match:{home:'A',away:'B',status:'scheduled'}});assert.ok(outputs.includes('DENEME • YAYIN YOK'));assert.ok(outputs.includes('Onaylı ilk 11 henüz girilmedi'));assert.ok(outputs.includes('–  :  –'))});
test('UI is admin gated and local camera; shell caches studio, microphone permission same origin only',()=>{const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');assert.match(get('public/app.js'),/if\(editGroup==='broadcast'\).*broadcastStudioView/);assert.match(get('public/sw.js'),/broadcast-studio\.js\?v=235/);assert.match(get('vercel.json'),/microphone=\(self\)/);assert.doesNotMatch(get('public/broadcast-studio.js'),/MediaRecorder|RTMPConnection/)});
test('only mobile studio auto-opens in landscape, portrait-lock fallback and manual exit persist',async()=>{
 const {studioLayout}=await import('../public/broadcast-studio.js');
 let state=studioLayout({}, {type:'enter',phone:true,landscape:false});
 assert.deepEqual(state,{phone:true,landscape:false,full:true,rotated:true});
 state=studioLayout(state,{type:'orientation',landscape:true});assert.equal(state.full,true);assert.equal(state.rotated,false);
 state=studioLayout(state,{type:'orientation',landscape:false});assert.equal(state.rotated,true);
 state=studioLayout(state,{type:'toggle'});assert.equal(state.full,false);assert.equal(state.rotated,false);
 state=studioLayout(state,{type:'orientation',landscape:true});assert.equal(state.full,false);
 assert.equal(studioLayout({}, {type:'enter',phone:false,landscape:false}).full,false);
});
test('full live workspace retains all controls; portrait preference and orientation cleanup',()=>{
 const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const css=get('public/broadcast-studio.css'),js=get('public/broadcast-studio.js');
 assert.match(css,/broadcast-studio\.broadcast-fullscreen\{position:fixed;inset:0/);
 assert.match(css,/height:100dvh/);assert.match(css,/object-fit:contain/);
 assert.match(css,/env\(safe-area-inset-right/);assert.match(js,/orientation: landscape/);
 assert.match(css,/broadcast-fullscreen>\.broadcast-settings-panel\{[^}]*display:grid/);
 assert.doesNotMatch(css,/broadcast-fullscreen>\.broadcast-settings-panel\{[^}]*display:none/);
 assert.match(js,/monitor\.append\(previewFrame,cameraSwitch,directorDevicePanel,replayDock,cameraActions,cameraDevicePanel,zoomDock,sceneBar,quickTools,monitorStatus\)/);
 assert.match(js,/panel\.append\(board/);
 assert.match(js,/screenOrientation\.lock\('landscape'\)/);
 assert.match(js,/active=false;releaseOrientation\(\);closeCamera\(\)/);
 assert.equal(JSON.parse(get('public/manifest.webmanifest')).orientation,'portrait-primary');
 assert.match(get('public/style.css'),/body:not\(\.broadcast-fullscreen-active\) main\{max-width:520px/);
});
test('local ad frames retain a transparent TV logo, a distinct label and rehearsal watermark',()=>{
 const images=[],outputs=[];const ctx={globalAlpha:1,save(){},restore(){},scale(){},fillRect(){},fillText(v){outputs.push(v)},drawImage(img){images.push([img,this.globalAlpha])}};const logo={width:100,height:100},sponsor={width:300,height:100};
 drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{adMode:'media',logo,sponsor});
 assert.ok(outputs.includes('REKLAM'));assert.ok(outputs.includes('DENEME • YAYIN YOK'));assert.ok(images.some(([i,a])=>i===logo&&a===.45));assert.ok(images.some(([i])=>i===sponsor));
 assert.ok(!outputs.some(v=>v.includes('–  :  –')));
});
test('ad videos stay local, are bounded and cannot be included in remote graphics',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(js,/adFiles\.length>=5\|\|file\.size>50_000_000/);
 assert.match(js,/URL\.createObjectURL\(file\)/);
 assert.match(js,/async function beginAd\(\)\{if\(yt\?\.isPublishing\?\.\(\)\)/);assert.match(js,/if\(role!=='local'\)\{adStatus/);
 assert.match(js,/adMode:role==='local'&&!isReplay\?adMode:''/);
 const snapshot=js.slice(js.indexOf('function snapshot()'),js.indexOf('function signature('));
 assert.doesNotMatch(snapshot,/adVideo|adFiles|adMode|blob:/);
});
test('reji pairing has an editable native dialog input, generated code is output not an input',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/broadcast-studio.css',import.meta.url),'utf8');
 assert.match(js,/roomDialog=node\(doc,'dialog','cast-reji-dialog'\)/);assert.match(js,/showCastDialog\(roomDialog\)/);assert.match(js,/dialog\.showModal\(\)/);
 assert.match(js,/roomInput\.focus\(\{preventScroll:true\}\)/);assert.match(js,/roomCodeBox=node\(doc,'output'/);assert.doesNotMatch(js,/roomInput\.readOnly/);
 assert.match(js,/navigator\.clipboard\.readText\(\)/);assert.match(css,/dialog\.cast-reji-dialog\{[^}]*transform:none/);assert.match(css,/\.cast-room-input\{[^}]*font-size:16px/);
});
test('QR pairing verifies room before joining, preview shares only after explicit camera action',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8'),sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 assert.match(js,/media\.getUserMedia\(\{audio:false,video:\{\.\.\.videoConstraints,facingMode:\{exact:requestedFacing\}/);assert.match(js,/scanCastQrFrame\(source,qrFrame/);assert.doesNotMatch(js,/qrFile|qrGallery|scanCastQrPhoto/);assert.match(js,/await connectCameraRoom\(code\)/);assert.match(js,/const verified=await readRoomVerified\(code\)/);assert.match(js,/roomApi\('castJoin',\{room:code,slot,\.\.\.\(hybrid\?\{hybrid:true\}:\{\}\)\}\)/);
 assert.match(js,/peerPreview.startCamera\(room,stream,cameraNumber,\{remote:remoteConsent.e.checked,audio:audioConsent.e.checked,previewOnly:publishingCamera\}\)/);assert.match(js,/peerPreview.startDirector\(room,hybridDesk\(\)\?1:null\)/);assert.match(js,/video:liveReady\?live:null/);
 assert.match(sw,/cast-qr-vendor\.min\.js\?v=162/);assert.match(sw,/cast-peer\.js\?v=219/);
});
test('independent director monitor uses the local received stream, no new transport; all match keys retained',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/broadcast-studio.css',import.meta.url),'utf8');
 assert.match(js,/detachedVideo.getContext\('2d'\)\?\.drawImage\(canvas,0,0\)/);assert.match(js,/sourceReady\(remote\)\)return remote;return localDirectorFallback&&videoEnabled&&sourceReady\(video\)\?video:null/);
 assert.match(js,/if\(doc.hidden\)\{clearTimeout\(recoveryTimer\)/);assert.match(js,/Yayın\/kamera oturumu açık tutuluyor/);assert.doesNotMatch(js,/if\(doc.hidden[^}]*closeCamera\(/);
 assert.match(js,/for\(const \[id,caption,graphicTitle\] of CAST_EVENTS\)/);assert.match(js,/createCastZoomControl\(doc\)/);assert.match(js,/zoom\.attach\(stream\)/);assert.match(js,/zoom\.detach\(\)/);
 assert.match(css,/cast-desk-full.broadcast-fullscreen>\.broadcast-settings-panel\{overflow:hidden/);assert.match(css,/cast-desk-full .cast-two-teams .cast-event-buttons\{grid-template-columns:repeat\(5/);
});
test('persistent announced added time is drawn beside the match clock',()=>{const labels=[];const ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v,x,y){labels.push([v,x,y])},drawImage(){}};drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{match:{home:'A',away:'B',homeScore:1,awayScore:0,status:'live',minute:'90:03',addedMinutes:5}});const clock=labels.find(x=>x[0]==='90:03'),added=labels.find(x=>x[0]==='+5');assert.ok(clock&&added);assert.equal(clock[2],added[2]);assert.ok(added[1]>clock[1])});

test('program replay draws prior camera frame and a clear replay mark instead of live goal graphics',()=>{const labels=[],images=[];const ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v){labels.push(v)},drawImage(v){images.push(v)}};const replayFrame={width:854,height:480},live={readyState:2,videoWidth:1280,videoHeight:720};drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{video:live,replayFrame,goal:'home',eventBanner:'GOL',match:{home:'Kayalıoğluspor',away:'Rakip',homeScore:1,awayScore:0,status:'live',minute:'20:00'}});assert.ok(images.includes(replayFrame));assert.ok(!images.includes(live));assert.ok(labels.includes('↶ POZİSYON TEKRARI'));assert.ok(!labels.includes('GOL'))});

test('director room may open or close while YouTube publishes without stopping the stream',()=>{const s=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');const open=s.match(/async function createRoom\(hybrid=false\)[^\n]+/)[0],close=s.match(/const leaveRoom=button[^\n]+/)[0];assert.doesNotMatch(open,/isPublishing/);assert.match(open,/localDirectorFallback=!!stream/);assert.match(close,/role==='camera'&&yt\?\.isPublishing/);assert.match(s,/cameraLink.href=new URL\('\/camera.html#room='/);assert.match(s,/if\(initialPairing\)/)});

test('partial lineup shows only supplied players and explicitly identifies missing starters',()=>{
 const labels=[],ctx={save(){},restore(){},scale(){},fillRect(){},fillText(v){labels.push(v)},drawImage(){}};
 drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{scene:'lineup',match:{home:'Rakip',away:'Kayalıoğluspor',awayLineup:'35 Mehmet Pala'}});
 assert.ok(labels.includes('KADRO BİLGİSİ'));assert.ok(!labels.includes('İLK 11'));assert.ok(labels.includes('35 Mehmet Pala'));assert.ok(labels.includes('1/11 · EKSİK KADRO'));
 const rows=Array.from({length:11},(_,i)=>(i+1)+' Oyuncu '+i).join('\n');labels.length=0;
 drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{scene:'lineup',match:{home:'A',away:'B',homeLineup:rows,awayLineup:rows}});
 assert.ok(labels.includes('İLK 11'));assert.ok(!labels.some(x=>x.includes('EKSİK KADRO')));
});
test('lineup animates over actual video with visible small reserves rather than replacing the camera',()=>{
 const commands=[],ctx={globalAlpha:1,save(){},restore(){},scale(){},fillRect(...a){commands.push(['rect',this.fillStyle,this.globalAlpha,...a])},fillText(v,x,y,w){commands.push(['text',v,this.font,this.globalAlpha,x,y,w])},drawImage(...a){commands.push(['image',...a])}};
 const camera={readyState:4,videoWidth:1280,videoHeight:720},match={home:'Rakip',away:'Kayalıoğluspor',awayLineup:Array.from({length:11},(_,i)=>'Oyuncu '+i).join('\n'),awaySubstitutes:Array.from({length:13},(_,i)=>'Yedek '+i).join('\n')};
 drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{match,video:camera,scene:'lineup',lineupElapsed:2000,test:false});
 const cameraIndex=commands.findIndex(c=>c[0]==='image'&&c[1]===camera);
 const transparentIndex=commands.findIndex(c=>c[0]==='rect'&&c[1]==='rgba(12,15,23,.74)');
 assert.ok(cameraIndex>=0&&transparentIndex>cameraIndex);
 assert.ok(commands.find(c=>c[0]==='text'&&c[1]==='Yedek 12'&&c[2].includes('15.5px')));
 assert.ok(commands.find(c=>c[0]==='text'&&c[1]==='Oyuncu 10'&&c[2].includes('21px')));
 assert.ok(!commands.find(c=>c[0]==='text'&&c[1]==='Rakip'));
 commands.length=0;drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{match,video:camera,scene:'lineup',lineupElapsed:120,test:false});
 assert.ok(commands.find(c=>c[0]==='text'&&c[1]==='Oyuncu 10'&&c[3]===0));
});

test('three phase bumpers preserve live video, show actual halftime/fulltime score, and never invent one',async()=>{
 const {matchPhaseGraphic}=await import('../public/broadcast-studio.js');
 const match={home:'Karabulutspor',away:'Kayalıoğluspor',homeScore:2,awayScore:3,status:'live'};
 assert.equal(matchPhaseGraphic('ready',match).title,'MAÇ ÖNCESİ');assert.equal(matchPhaseGraphic('ready',match).score,'VS');
 assert.equal(matchPhaseGraphic('half',match).score,'2  :  3');assert.equal(matchPhaseGraphic('end',match).title,'MAÇ SONU');
 assert.equal(matchPhaseGraphic('end',{homeScore:null,awayScore:null}).score,'–  :  –');assert.equal(matchPhaseGraphic('camera',match),null);assert.equal(matchPhaseGraphic('lineup',match),null);
 const video={readyState:4,videoWidth:1280,videoHeight:720};
 for(const scene of ['ready','half','end']){
  const calls=[],ctx={globalAlpha:1,save(){},restore(){},scale(){},fillRect(...a){calls.push(['rect',this.fillStyle,this.globalAlpha,...a])},fillText(v){calls.push(['text',v])},drawImage(...a){calls.push(['image',...a])}};
  drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{video,scene,match,score:false,test:false});
  const cam=calls.findIndex(v=>v[0]==='image'&&v[1]===video),card=calls.findIndex(v=>v[0]==='rect'&&v[1]==='rgba(9,13,24,.82)');
  assert.ok(cam>=0&&card>cam);assert.ok(calls.some(v=>v[0]==='text'&&v[1]===matchPhaseGraphic(scene,match).score));assert.ok(!calls.slice(cam+1).some(v=>v[0]==='rect'&&v[5]===1280&&v[6]===720));
 }
});

test('compact director event rows reserve actual hit area before substitutions',()=>{
 const css=readFileSync(new URL('../public/broadcast-studio.css',import.meta.url),'utf8');
 const fix=css.slice(css.indexOf('/* The compact match grid'));
 assert.match(fix,/grid-template-rows:auto auto minmax\(min-content,1fr\) auto auto/);
 assert.match(fix,/grid-auto-rows:minmax\(24px,1fr\)/);
 assert.match(fix,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
 assert.match(fix,/@supports not \(container-type:size\)/);
});

test('halftime sponsor is centered over camera, bounded away from score and TV; live and replay stay corner',()=>{
 const camera={readyState:2,videoWidth:1280,videoHeight:720},logo={width:76,height:76},sponsor={width:300,height:132},replay={width:1280,height:720};
 for(const [scene,replayFrame,showSponsor,center] of [['half',null,true,true],['camera',null,true,false],['half',replay,true,false],['half',null,false,false]]){
  const calls=[],ctx={globalAlpha:1,save(){},restore(){},scale(){},fillRect(...a){calls.push(['rect',...a])},fillText(...a){calls.push(['text',...a])},drawImage(...a){calls.push(['image',...a])}};
  drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{video:camera,logo,sponsor,scene,replayFrame,showSponsor,test:false,match:{home:'A',away:'B',homeScore:1,awayScore:0,status:'live'}});
  assert.ok(calls.some(x=>x[0]==='image'&&x[1]===(replayFrame||camera)));
  assert.ok(calls.some(x=>x[0]==='image'&&x[1]===logo));
  const mark=calls.find(x=>x[0]==='image'&&x[1]===sponsor);
  assert.equal(Boolean(mark),showSponsor);
  if(mark){assert.equal(mark[2]+mark[4]/2,center?640:1149);if(center){assert.equal(Math.round(mark[4]),390);assert.ok(mark[3]+mark[5]<490)}}
  assert.equal(calls.some(x=>x[0]==='text'&&x[1]==='YAYIN SPONSORUMUZ'),center);
 }
});

test('preview sizing is local CSS only; same program canvas remains connected and full mode is reversible',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/broadcast-studio.css',import.meta.url),'utf8');
 assert.match(js,/previewPicture\.append\(canvas\)/);assert.match(js,/previewSizes=\[65,85,100\]/);assert.match(js,/if\(previewFull\)\{e.preventDefault\(\);setPreviewFull\(false\)/);
 const sizing=js.slice(js.indexOf('function setPreviewSize'),js.indexOf("previewControls.setAttribute('aria-label'"));
 assert.doesNotMatch(sizing,/canvas\.(width|height)|stopMedia|closeCamera|captureStream|yt\.|applyConstraints/);
 assert.match(css,/cast-preview-stage\.cast-preview-expanded \.broadcast-canvas\{width:100%;height:100%\}/);
});

test('role changes do not reference the removed sponsor upload button',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.doesNotMatch(js,/\bsponsorUploadBtn\b/);
 assert.match(js,/function updateRole\(\).*paintSponsorThumbs\(\);paintLocalDevice\(\);.*updateBoard\(\)/);
});

test('expanded monitor fills local display and HUD calls original protected match actions only',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8'),css=readFileSync(new URL('../public/broadcast-studio.css',import.meta.url),'utf8');
 assert.match(js,/mayControlMatch=\(\)=>!captureOnly\(\)&&!cameraOnly&&manual&&!!currentMatch\(\)/);
 assert.match(js,/teamUI\[side\]\.goalButton\.click\(\)/);assert.match(js,/teamUI\[side\]\.correction\.click\(\)/);assert.match(js,/clockBtn\.click\(\)/);
 assert.match(js,/hudMatch\.hidden=cameraRole/);
 assert.match(css,/cast-preview-stage\.cast-preview-expanded \.cast-preview-picture\{position:absolute;inset:0;width:100%;height:100%/);
 assert.match(css,/cast-preview-stage\.cast-preview-expanded \.broadcast-canvas\{object-fit:cover\}/);
 assert.match(css,/cast-preview-stage\.cast-preview-expanded\.cast-preview-fit \.broadcast-canvas\{object-fit:contain\}/);
});

test('goal balls bounce and arrive sequentially; full-screen picker uses validated side roster and clears old scorer',async()=>{
 const {goalBallPose}=await import('../public/broadcast-studio.js');
 assert.equal(goalBallPose(350,4).opacity,0);assert.ok(goalBallPose(600,0).opacity>0);assert.notEqual(goalBallPose(1000,0).y,goalBallPose(1650,0).y);
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8'),html=readFileSync(new URL('../public/cast-overlay.html',import.meta.url),'utf8'),remote=readFileSync(new URL('../public/cast-overlay.js',import.meta.url),'utf8');
 assert.match(js,/hudScorers\[side\]\.apply\(\);teamUI\[side\]\.goalButton\.click\(\);hudScorers\[side\]\.reset\(\)/);
 assert.match(js,/main\.player\.options/);assert.equal([...html.matchAll(/class="cast-goal-ball"/g)].length,5);assert.match(remote,/goalBallPose\(elapsed,i\)/);
});

test('card and substitution graphics have colored components, persistent score marker, and no opaque background',()=>{
 const match={home:'Kayalıoğluspor',away:'Karabulutspor',homeScore:1,awayScore:0,status:'live'},calls=[],ctx={globalAlpha:1,save(){},restore(){},scale(){},translate(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){calls.push(['fill',this.fillStyle])},fillRect(...args){calls.push(['rect',this.fillStyle,this.globalAlpha,...args])},fillText(s){calls.push(['text',s])},drawImage(){}};
 const draw=g=>{calls.length=0;drawBroadcastFrame({width:1280,height:720,getContext:()=>ctx},{match,eventBanner:'event',eventGraphic:g,redCards:{home:1,away:0},test:false});return calls};
 let out=draw({kind:'yellow',side:'home',player:'Osman Çakır'});assert.ok(out.some(a=>a[1]==='#ffdb38'));assert.ok(out.some(a=>a[1]==='Osman Çakır'));assert.ok(out.some(a=>a[1]==='#ef3048'&&a[4]===8));assert.ok(out.some(a=>a[1]==='rgba(12,17,26,.76)'));
 out=draw({kind:'substitution',side:'away',incoming:'Giren',outgoing:'Çıkan'});assert.ok(out.some(a=>a[1]==='#40d884'));assert.ok(out.some(a=>a[1]==='#ff445b'));assert.ok(out.some(a=>a[1]==='Giren'));assert.ok(out.some(a=>a[1]==='Çıkan'));
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');assert.match(js,/hudScorers\[side\]\.apply\(\);teamUI\[side\]\[type\+'Button'\]\.click\(\)/);assert.match(js,/getProgramAudioGain:\(\)=>programMuted\?0:programVolume\/100/);
});

test('QR camera lens selection persists and switches only the scanner, preserving an existing program stream',()=>{const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');assert.match(js,/QR okuyucu kamerası/);assert.match(js,/option\(doc,'user','Ön kamera'\)/);assert.match(js,/ks-qr-facing/);assert.match(js,/qrFacingSelect.disabled=!!existing/);assert.match(js,/if\(scanning\)\{stopQrScan\(\);void startQrScan\(\)\}/);assert.match(js,/let incoming=existing;/);assert.match(js,/if\(qrOwnsStream\)stopMedia\(qrStream\)/);assert.match(js,/qrOwnsStream=!existing/)});

test('QR scanner uses low resolution recovery, existing video and visible pairing feedback',()=>{const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');assert.match(js,/webkit-playsinline/);assert.match(js,/reduced===true\?640:1280/);assert.match(js,/const source=existing\?video:qrPreview/);assert.match(js,/ctx.drawImage\(source,0,0,qrView.width,qrView.height\)/);assert.match(js,/Kamera eşleştiriliyor/);assert.match(js,/facing=joinFacing;paintLocalDevice\(\);start.disabled=false;start.click\(\)/)});

test('reji team settings change only broadcast names and kit colors and preserve scores',()=>{const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');assert.match(js,/Takım bilgilerini uygula/);assert.match(js,/teamNames.set\(m.id,\{home,away\}\)/);assert.match(js,/role==='camera'&&roomMatch\?\.id===select.value/);assert.match(js,/isCameraOpen:\(\)=>!!stream,canOpenStudio:/);assert.match(js,/Takımlar \/ Ayar/)});

test('headset microphone and local sidetone are independently controlled, source feeds program without joining camera audio',()=>{const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');assert.match(js,/Kulaklık mikrofonunu aç/);assert.match(js,/media.getUserMedia\(\{video:false,audio:/);assert.match(js,/ctx.createMediaStreamSource\(headsetStream\)/);assert.match(js,/ctx.setSinkId/);assert.match(js,/const headset=liveMic\(headsetStream\);if\(headset\)return headset/);assert.match(js,/closeCamera\(\);closeHeadset\(\)/)});

test('local headset monitoring uses interactive Web Audio directly, with independent gain and no media playback buffer',()=>{const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');assert.match(js,/HeadsetContext\(\{latencyHint:'interactive'\}\)/);assert.match(js,/headsetGain.connect\(headsetContext.destination\)/);assert.match(js,/headsetSource.connect\(headsetGain\)/);assert.match(js,/headsetGain.gain.setTargetAtTime/);assert.match(js,/function stopHeadsetMonitor\(\)[^\n]+ctx.close/);assert.doesNotMatch(js,/headsetMonitor.play\(/);assert.match(js,/stopHeadsetMonitor\(\);headsetStatus.textContent='Kendi sesini dinleme kapalı. Yayın mikrofonu açık.'/)});

test('video-only fallback can recover a microphone without restarting video; normal and full-screen controls share the actual program source',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(js,/async function recoverMic\(\)/);
 assert.match(js,/media.getUserMedia\(\{video:false,audio:localCameraConstraints\(\).audio\}\)/);
 assert.match(js,/priorStream.addTrack\(track\)/);
 assert.match(js,/const mute=button\(doc,'🎙 Mikrofonu kapat',toggleMic\)/);
 assert.match(js,/const hudMic=button\(doc,'🎙 Mikrofon',toggleMic\)/);
 assert.match(js,/getProgramAudioTrack:\(\)=>\{[^\n]+return bulletinAirActive\(\)\?bulletinAudioTrack\(\):programMic\(\)/);
 assert.match(js,/if\(hybridDesk\(\)\)\{if\(state.off\)\{toggleProgramMute\(false\)/);
});

test('standard director button creates shared phone/PC production room, separate classic multi-camera option; pairing does not restart active phone media',()=>{
 const s=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 const primary=s.match(/const startRoom=button[^\n]+/)[0];
 assert.match(primary,/Ortak reji odası oluştur/);assert.match(primary,/isLocalPublishing/);assert.match(primary,/createRoom\(true\)/);
 assert.match(s,/const hybridStart=button[^\n]+createRoom\(false\)/);
 const join=s.match(/async function connectCameraRoom[^\n]+/)[0];
 assert.match(join,/if\(stream&&!keepPublisher&&!hybrid\)closeCamera\(\)/);
 assert.match(join,/publishingCamera=keepPublisher\|\|hybrid/);
 assert.match(join,/if\(hybrid\)schedulePublish\(\)/);
 assert.match(join,/if\(publishingCamera&&stream\)/);
 assert.doesNotMatch(join,/stopPublishing|yt\.dispose/);
 assert.match(s,/if\(readBusy\)\{roomNoticePending=true;return\}/);
 assert.match(s,/peerPreview.notifyRoom\(1\)/);
});
test('Reklam panel exposes visual showcase upload and shared toggle while local ad clips never enter room state',()=>{
 const s=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(s,/Tanıtım görseli ekle/);assert.match(s,/TV tanıtımını başlat · 30 sn/);assert.match(s,/Reklam videolarını TV alanında prova et/);
 assert.match(s,/adJump.hidden=cameraOnly\|\|limited;/);
 const snapshot=s.slice(s.indexOf('function snapshot()'),s.indexOf('function signature('));
 assert.match(snapshot,/showcaseEnabled,showcaseImages,showcaseStartedAt/);assert.doesNotMatch(snapshot,/showcaseVideo|showcaseLocalPreview|adFiles|blob:/);
 assert.match(s,/!adMode&&!showcaseLocalPreview,getProgramBlockReason/);
 assert.match(s,/showcaseVideo.muted=true/);
});

test('hybrid desk receives the existing phone audio, unmutes only on operator request and preserves publisher tracks on detach',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../public/broadcast-studio.css',import.meta.url),'utf8');
 assert.match(js,/programPreviewAudio=bulletinAudioTrack\(\)\|\|localMic\(\);if\(programPreviewAudio\)programPreviewStream.addTrack\(programPreviewAudio\)/);
 assert.match(js,/audio:true,reserveAudio:true,previewOnly:true/);
 assert.match(js,/function stopProgramPreview\(\)\{[^\n]*getAudioTracks\(\)[^\n]*removeTrack\(t\);stopMedia\(programPreviewStream\)/);
 assert.match(js,/peerPreview.replaceAudio\(cameraNumber,next\)/);
 assert.match(js,/monitorSound=checkbox\('Seçili kamera sesini dinle',false\)/);
 assert.match(css,/\.field:not\(\.cast-monitor-audio\)/);
 assert.match(js,/monitorSound.l.hidden=role!=='director'/);
 assert.match(js,/hybridDesk\(\)\?\(!programMuted&&programVolume>0&&!st.replaying\)/);
 assert.match(js,/if\(command.value&&hybridPhone\(\)&&!localMic\(\)\)return recoverMic\(\)/);
});
