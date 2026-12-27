import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {photoRatio,photoFrame,photoSize,photoDisplayFit,encodeEditedPhoto,editPhoto} from '../public/photo-editor.js';
test('fit keeps the full original photograph, with equal transparent side margins',()=>{
 assert.deepEqual(photoFrame(1600,800,400,400),{x:0,y:100,w:400,h:200,ex:0,ey:0});
 assert.deepEqual(photoFrame(800,1600,400,400),{x:100,y:0,w:200,h:400,ex:0,ey:0});
 assert.deepEqual(photoFrame(1600,800,400,400,{mode:'fit',zoom:4,x:1,y:1}),photoFrame(1600,800,400,400));
});
test('crop fills the frame and exposes full move range with clamped zoom and drag',()=>{
 const center=photoFrame(1600,800,400,400,{mode:'crop'});
 assert.deepEqual(center,{x:-200,y:0,w:800,h:400,ex:200,ey:0});
 assert.equal(photoFrame(1600,800,400,400,{mode:'crop',x:1}).x,0);
 assert.equal(photoFrame(1600,800,400,400,{mode:'crop',x:-8}).x,-400);
 const zoom=photoFrame(1600,800,400,400,{mode:'crop',zoom:2,y:1});assert.equal(zoom.y,0);assert.equal(zoom.h,800);
});
test('aspect presets and dimensions respect upload caps, never stretch image',()=>{
 assert.equal(photoRatio('original',1263,1245),1263/1245);assert.equal(photoRatio('4:5',10,10),.8);
 assert.deepEqual(photoSize(1263,1245,1263/1245),{width:1263,height:1245});
 assert.deepEqual(photoSize(4000,3000,16/9),{width:1600,height:900});
 assert.deepEqual(photoSize(4000,3000,9/16),{width:900,height:1600});
 assert.throws(()=>photoFrame(0,200,400,400));
});
test('display containment is explicit and old banner images are unchanged',()=>{
 assert.equal(photoDisplayFit('https://club.example/api/club?action=image&id=abc&fit=contain'),'contain');
 assert.equal(photoDisplayFit('https://club.example/api/club?action=image&id=abc'),'cover');
 assert.equal(photoDisplayFit('https://cdn.example/photo.jpg?fit=contain'),'cover');
});
test('WebP or PNG encoder never mislabels fallback output and preserves alpha',()=>{
 const output=encodeEditedPhoto({toDataURL:type=>type==='image/webp'?'data:image/png;base64,aA==':'data:image/png;base64,aA=='});
 assert.deepEqual(output,{type:'image/png',base64:'aA=='});
});
test('main upload and saved image re-edit route through editor; magazine and studio opt in; shell caches editor',()=>{
 const get=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8'),app=get('app.js'),reader=get('magazine-reader.js'),studio=get('media-studio.js');
 assert.match(app,/Mevcut fotoğrafı düzenle/);assert.match(app,/await editPhoto\(bitmap\);if\(!canvas\)/);assert.match(app,/encodeEditedPhoto\(canvas\)/);
 assert.match(reader,/if\(adjust.checked\)/);assert.match(studio,/Fotoğrafı kırp \/ sığdır/);
 assert.match(get('sw.js'),/\/photo-editor\.js/);assert.match(get('index.html'),/photo-editor\.css\?v=160/);
});

class Element{
 constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.attrs={};this.dataset={};this.classList={toggle(){}};this.draws=[]}
 append(...children){for(const child of children){child.parent=this;this.children.push(child)}}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,fn){(this.handlers[k]??=[]).push(fn)}
 dispatch(k,event={}){for(const fn of this.handlers[k]||[])fn(event)}
 showModal(){this.open=true}
 close(){this.open=false;this.dispatch('close')}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}
 getContext(){return {clearRect(){},fillRect(){},drawImage:(...args)=>this.draws.push(args)}}
 find(fn){if(fn(this))return this;for(const child of this.children){const found=child.find(fn);if(found)return found}}
}
test('dialog lets user choose ratio, crop, zoom, apply and cancel without upload',async()=>{
 const doc={createElement:tag=>new Element(tag),body:new Element('body')};
 const image={naturalWidth:1600,naturalHeight:800};
 const pending=editPhoto(image,{document:doc});const dialog=doc.body.children[0];assert.equal(dialog.open,true);
 const ratio=dialog.find(e=>e.tag==='select');ratio.value='1:1';ratio.dispatch('change');
 dialog.find(e=>e.textContent==='Kırp / doldur').dispatch('click');
 const slider=dialog.find(e=>e.type==='range');slider.value='2';slider.dispatch('input');
 dialog.find(e=>e.textContent==='Uygula').dispatch('click');
 const result=await pending;assert.equal(result.width,1600);assert.equal(result.height,1600);assert.equal(result.dataset.displayFit,'cover');
 assert.equal(result.draws[0][3],6400);assert.equal(doc.body.children.length,0);
 const cancelled=editPhoto(image,{document:doc});doc.body.children[0].find(e=>e.textContent==='Vazgeç').dispatch('click');assert.equal(await cancelled,null);
 const kept=editPhoto(image,{document:doc});doc.body.children[0].find(e=>e.textContent==='Uygula').dispatch('click');assert.equal((await kept).dataset.displayFit,'contain');
});
