import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localCameraConstraints} from '../public/broadcast-studio.js';
test('full-screen local and remote zoom route to existing validated zoom controllers',()=>{
 const js=readFileSync(new URL('../public/broadcast-studio.js',import.meta.url),'utf8');
 assert.match(js,/previewHUD\.append\(hudMatch,hudCamera,hudZoom,hudStatus\)/);
 assert.match(js,/function requestHudZoom\(value\).*deviceCommand\(z.slot,\{type:'zoom'/);
 assert.match(js,/zoom\.controller\.request\(Math\.min\(z.range.max/);
 assert.match(js,/cameraZoomPresets\(r\)\.includes\(v\)/);
 assert.equal(localCameraConstraints('720-60').video.width.ideal,1280);
 assert.equal(localCameraConstraints('720-60').video.frameRate.ideal,60);
});
