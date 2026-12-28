import test from 'node:test';
import assert from 'node:assert/strict';
import {castPairingCode,castPairingTarget,castPairingPayload,castQrMatrix,drawCastQr,decodeCastQrPixels,scanCastQrPhoto,scanCastQrFrame} from '../public/cast-qr.js';
const code='0123456789abcdef0123456789abcdef',origin='https://kayaliogluspor.vercel.app',options={origin};
test('pairing codes and exact-origin links only',()=>{
 assert.equal(castPairingCode(code.toUpperCase(),origin),code);
 assert.equal(castPairingCode(origin+'/cast-overlay.html#room='+code,origin),code);
 assert.equal(castPairingCode(origin+'/#room='+code,origin),code);assert.deepEqual(castPairingTarget(origin+'/camera.html#room='+code+'&slot=2',origin),{room:code,slot:2});
 for(const input of ['',code.slice(1),'https://evil.test/cast-overlay.html#room='+code,origin+'/unrelated#room='+code,'javascript:#room='+code,origin+'/#room='+code+'&room='+code])assert.equal(castPairingCode(input,origin),'');
});
function drawPixels(canvas,matrix,scale=6){
 const size=(matrix.length+8)*scale,data=new Uint8ClampedArray(size*size*4).fill(255);
 matrix.forEach((row,y)=>row.forEach((dark,x)=>{if(!dark)return;for(let j=0;j<scale;j++)for(let i=0;i<scale;i++){let p=4*((y*scale+j+4*scale)*size+x*scale+i+4*scale);data[p]=data[p+1]=data[p+2]=0}}));
 return {data,width:size,height:size};
}
test('high-correction generator and decoder round-trip actual matrix pixels including rotation',()=>{
 const matrix=castQrMatrix(code,options),bitmap=drawPixels(null,matrix);
 assert.ok(matrix.length>=21&&matrix.length<=41);
 assert.equal(decodeCastQrPixels(bitmap.data,bitmap.width,bitmap.height,options),code);
 const rotated=new Uint8ClampedArray(bitmap.data.length),n=bitmap.width;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const p=4*(y*n+x),q=4*(x*n+n-y-1);rotated.set(bitmap.data.subarray(p,p+4),q)}
 assert.equal(decodeCastQrPixels(rotated,n,n,options),code);
});
test('canvas draw uses integer modules, white quiet zone and local decoder',()=>{
 let pixels,color,canvas={setAttribute(){},getContext(){pixels=new Uint8ClampedArray(canvas.width*canvas.height*4);return {set fillStyle(v){color=v},fillRect(x,y,w,h){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){let p=4*(j*canvas.width+i),v=color==='#fff'?255:0;pixels[p]=pixels[p+1]=pixels[p+2]=v;pixels[p+3]=255}}}}};
 assert.equal(drawCastQr(canvas,code,{origin,pixels:250}),code);
 assert.equal(canvas.width,canvas.height);
 assert.equal(pixels[0],255);
 assert.equal(decodeCastQrPixels(pixels,canvas.width,canvas.height,{origin}),code);
 assert.throws(()=>drawCastQr(canvas,'invalid',{origin}));
});
test('invalid, oversized and nonphoto input rejected without opening a photo',async()=>{
 assert.equal(decodeCastQrPixels(new Uint8ClampedArray(0),0,0,{origin}),'');
 await assert.rejects(scanCastQrPhoto(undefined,{origin}),/fotoğrafını seçin/);
 await assert.rejects(scanCastQrPhoto({size:26*1024*1024,type:'image/jpeg'},{origin}),/çok büyük/);
 await assert.rejects(scanCastQrPhoto({size:1024,type:'image/svg+xml'},{origin}),/fotoğraf seçin/);
});

test('live video frame is decoded directly and unready video is ignored',()=>{
 const bits=drawPixels(null,castQrMatrix(code,options));
 const video={videoWidth:bits.width,videoHeight:bits.height,readyState:2};let drawn=0;
 const canvas={getContext(){return {drawImage(v){assert.equal(v,video);drawn++},getImageData(){return {data:bits.data}}}}};
 assert.equal(scanCastQrFrame(video,canvas,options),code);assert.equal(drawn,1);
 assert.equal(scanCastQrFrame({...video,readyState:1},canvas,options),'');assert.equal(drawn,1);
});

test('slot-specific QR auto-pairs the intended camera; legacy room code still accepted',()=>{const slot=3,raw=code+':3',target=castPairingTarget(raw,origin);assert.deepEqual(target,{room:code,slot});assert.equal(castPairingPayload(code,{origin,slot}),raw);assert.deepEqual(castPairingTarget(code,origin),{room:code,slot:null});assert.equal(castPairingTarget(code+':9',origin),null);assert.equal(castPairingTarget(origin+'/#room='+code+'&slot=2&slot=3',origin),null);const bits=drawPixels(null,castQrMatrix(raw,options));assert.equal(decodeCastQrPixels(bits.data,bits.width,bits.height,{origin,includeSlot:true}),raw);assert.equal(decodeCastQrPixels(bits.data,bits.width,bits.height,{origin}),code);const video={videoWidth:bits.width,videoHeight:bits.height,readyState:2};const canvas={getContext(){return {drawImage(){},getImageData(){return {data:bits.data}}}}};assert.equal(scanCastQrFrame(video,canvas,{origin,includeSlot:true}),raw)});

test('native camera link QR is also accepted by the existing app decoder and retains slot',()=>{const bits=drawPixels(null,castQrMatrix(code,{origin,slot:4,nativeLink:true}));assert.equal(decodeCastQrPixels(bits.data,bits.width,bits.height,{origin,includeSlot:true}),code+':4');assert.equal(decodeCastQrPixels(bits.data,bits.width,bits.height,{origin:'https://example.org',includeSlot:true}),'')});
test('centered close-up QR scan retains crop bounds and slot',()=>{const bits=drawPixels(null,castQrMatrix(code,{origin,slot:1}));const video={videoWidth:1920,videoHeight:1080,readyState:2};let args;const canvas={getContext(){return {drawImage(...a){args=a},getImageData(){return {data:new Uint8ClampedArray(canvas.width*canvas.height*4)}}}}};scanCastQrFrame(video,canvas,{origin,centerCrop:true});assert.deepEqual(args.slice(1,5),[539,119,842,842]);assert.equal(canvas.width,842)});
