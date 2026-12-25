import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_MAGAZINE_PAGES,magazineUrl,sanitizeMagazineUrl,sanitizeMagazinePages,magazinePages,pageNumber,reorderMagazinePages,orderPageFiles,createMagazineReader,magazineCard,magazinePagesField} from '../public/magazine-reader.js';
const image=i=>'https://example.test/pages/'+i+'.webp';
const urls=Array.from({length:3},(_,i)=>image(i+1));
const row={title:'Ocak 2027 • Sayı 1',date:'2027-01-01',body:'Aylık kulüp dergisi',pageImages:urls.join('\n'),pdf:'https://example.test/ocak.pdf'};

test('magazine URL/ordered page list validation; preserves duplicate art, rejects unsafe or oversized inputs',()=>{
 assert.equal(magazineUrl(' https://example.test/dergi.pdf '),'https://example.test/dergi.pdf');
 for(const bad of ['http://example.test','javascript:alert(1)','data:image/svg+xml,abc','https://user:pass@example.test/a','https://example.test/a b','//example.test/a','https://example.test/'+('a'.repeat(501))])
  {assert.equal(magazineUrl(bad),'');assert.throws(()=>sanitizeMagazineUrl(bad))}
 assert.equal(sanitizeMagazineUrl('  '),'');
 assert.equal(sanitizeMagazinePages(image(1)+'\r\n\n'+image(2)+'\n'+image(1)),image(1)+'\n'+image(2)+'\n'+image(1));
 assert.deepEqual(magazinePages(row),urls);assert.deepEqual(magazinePages({}),[]);
 assert.throws(()=>sanitizeMagazinePages([image(1)]));
 assert.throws(()=>sanitizeMagazinePages(Array.from({length:MAX_MAGAZINE_PAGES+1},(_,i)=>image(i)).join('\n')));
 assert.throws(()=>sanitizeMagazinePages(image(1)+'\nhttp://example.test/bad'));
 assert.deepEqual(magazinePages({pageImages:'javascript:x'}),[]);
});

test('natural filename order, page bounds and page reorder',()=>{
 assert.deepEqual(orderPageFiles([{name:'p10.jpg'},{name:'p2.jpg'},{name:'p01.jpg'}]).map(x=>x.name),['p01.jpg','p2.jpg','p10.jpg']);
 assert.equal(pageNumber(-3,3),0);assert.equal(pageNumber(8,3),2);assert.equal(pageNumber(1.8,3),1);
 assert.equal(reorderMagazinePages(row.pageImages,1,-1),[urls[1],urls[0],urls[2]].join('\n'));
 assert.equal(reorderMagazinePages(row.pageImages,0,-1),row.pageImages);
});

class El{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.doc=doc;this.childNodes=[];this.handlers={};this.attrs={};this.disabled=false;this.hidden=false;this.value='';this.className='';this.textContent='';this._src='';}
 get firstChild(){return this.childNodes[0]}
 append(...els){for(const el of els){if(el instanceof El)el.parent=this;this.childNodes.push(el)}}
 replaceChildren(...els){this.childNodes=[];this.append(...els)}
 remove(){if(this.parent)this.parent.childNodes=this.parent.childNodes.filter(x=>x!==this)}
 addEventListener(name,fn){(this.handlers[name]??=[]).push(fn)}
 async dispatch(name,event={}){for(const fn of this.handlers[name]||[])await fn({target:this,...event})}
 setAttribute(name,value){this.attrs[name]=String(value);}
 removeAttribute(name){delete this.attrs[name]}
 set src(value){this._src=value;if(value)this.doc.loads.push(value)}
 get src(){return this._src}
 scrollTo(){}
 showModal(){this.setAttribute('open','')}
 close(){this.removeAttribute('open');this.dispatch('close')}
 set href(v){this._href=v}
 get href(){return this._href}
}
function fakeDocument(){const doc={loads:[],createElement:tag=>new El(tag,doc)};doc.body=doc.createElement('body');return doc}
function find(root,matcher){if(matcher(root))return root;for(const el of root.childNodes||[]){const result=find(el,matcher);if(result)return result}return null}
function text(root,label){return find(root,x=>x.textContent===label)}
function cls(root,name){return find(root,x=>(x.className||'').split(' ').includes(name))}
test('reader presents only current image; previous/next/select, keyboard, zoom and swipe navigate correctly',async()=>{
 const doc=fakeDocument(),reader=createMagazineReader(row,{document:doc}),dialog=reader.dialog;
 const prev=text(dialog,'← Önceki'),next=text(dialog,'Sonraki →'),counter=cls(dialog,'magazine-counter'),select=cls(dialog,'magazine-page-select'),view=cls(dialog,'magazine-viewport');
 assert.deepEqual(doc.loads,[urls[0]]);
 assert.equal(counter.textContent,'1 / 3');assert.equal(prev.disabled,true);
 await next.dispatch('click');assert.equal(reader.getPage(),1);assert.deepEqual(doc.loads,urls.slice(0,2));
 assert.equal(cls(dialog,'magazine-page').alt,row.title+' – sayfa 2');
 select.value='2';await select.dispatch('change');assert.equal(counter.textContent,'3 / 3');assert.ok(next.disabled);
 assert.deepEqual(doc.loads,urls);
 await dialog.dispatch('keydown',{key:'ArrowLeft',preventDefault(){}});assert.equal(reader.getPage(),1);
 await view.dispatch('touchstart',{touches:[{clientX:30,clientY:20}]});await view.dispatch('touchend',{changedTouches:[{clientX:150,clientY:25}]});assert.equal(reader.getPage(),0);
 reader.setZoom(2);assert.ok(view.className.includes('is-zoomed'));
 await view.dispatch('touchstart',{touches:[{clientX:200,clientY:20}]});await view.dispatch('touchend',{changedTouches:[{clientX:20,clientY:20}]});assert.equal(reader.getPage(),0);
 reader.setPage(2);assert.equal(cls(dialog,'magazine-stage').className,'magazine-stage magazine-zoom-100');
 const im=cls(dialog,'magazine-page');await im.dispatch('error');assert.equal(cls(dialog,'magazine-load-error').hidden,false);
 await text(dialog,'Tekrar dene').dispatch('click');assert.equal(doc.loads.at(-1),urls[2]);assert.equal(cls(dialog,'magazine-load-error').hidden,true);
 assert.equal(cls(dialog,'magazine-pdf').href,row.pdf);
});
test('public card only displays reader when real pages are provided, a safe PDF is optional',()=>{
 const doc=fakeDocument(),card=magazineCard(row,{document:doc});assert.ok(text(card,'Dergiyi oku'));assert.equal(cls(card,'magazine-cover').src,urls[0]);assert.equal(cls(card,'magazine-pdf').href,row.pdf);
 const invalid=magazineCard({...row,pageImages:'javascript:alert(1)',pdf:'http://bad.test',image:'data:x'},{document:doc});assert.equal(text(invalid,'Dergiyi oku'),null);assert.equal(cls(invalid,'magazine-pdf'),null);
});
test('admin page uploads require explicit approval; uploads are sequential and page ordering can be edited',async()=>{
 const doc=fakeDocument(),calls=[],ids=['b'.repeat(64),'c'.repeat(64)],origin='https://club.example';
 let confirmed=false;
 const root=magazinePagesField('Sayfalar','',{document:doc,origin,confirmUpload:()=>confirmed,encodeFile:async f=>({type:'image/jpeg',base64:f.name}),api:async(action,v)=>{calls.push([action,v.base64]);return {id:ids[calls.length-1]}}});
 const files=find(root,e=>e.type==='file'),input=cls(root,'magazine-page-links');
 files.files=[{name:'p10.jpg'},{name:'p2.jpg'}];await files.dispatch('change');assert.deepEqual(calls,[]);assert.equal(input.value,'');
 confirmed=true;files.files=[{name:'p10.jpg'},{name:'p2.jpg'}];await files.dispatch('change');
 assert.deepEqual(calls,[['upload','p2.jpg'],['upload','p10.jpg']]);
 assert.equal(input.value,ids.map(id=>origin+'/api/club?action=image&id='+id).join('\n'));
 const firstDown=find(root,x=>x.attrs?.['aria-label']==='Sayfa 1 aşağı');await firstDown.dispatch('click');assert.equal(input.value,ids.slice().reverse().map(id=>origin+'/api/club?action=image&id='+id).join('\n'));
 assert.equal(files.disabled,false);assert.equal(input.readOnly,false);
});
