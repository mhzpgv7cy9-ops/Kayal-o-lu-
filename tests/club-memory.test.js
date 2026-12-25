import test from 'node:test';
import assert from 'node:assert/strict';
import {MEMORY_FOUNDING,MEMORY_HISTORICAL_RECORDS,buildMemoryTimeline,filterMemoryTimeline,memoryDate,memoryGallery,safeMemoryLink,validateMemoryStory,approvedMemoryStories,pendingMemoryStories,moderationMemoryStories,clubMemoryView,memoryModerationView} from '../public/club-memory.js';

const archive=[{id:'a',date:'1970-05-01',title:'Arşivden',body:'Tarihli kulüp arşivi kaydı',image:'https://example.test/old.jpg'},{id:'b',date:'',title:'Eski takım',body:'Tarih belirtilmeyen arşiv kaydı'}];
const news=[{id:'n',date:'2026-12-19',title:'Dört gollü galibiyet',body:'Maç raporu',source:'https://example.test/haber'},{id:'a',date:'1970-05-01',title:'Arşivden tekrar',body:'Yinelenen kayıt'}];
const sample={id:'story-1',title:'Tribünde bir gün',text:'Yıllar önce ilk kez tribüne gitmiştim; çok güzel bir gündü.',created:'2026-12-25T12:00:00Z',alias:'gösterilmemesi gereken takma ad'};
test('founding and historical records use verified sources, chronology and dedupe; missing dates stay missing',()=>{
 const rows=buildMemoryTimeline({archive,news});
 assert.equal(rows[0].date,'1956');assert.equal(rows[0].sourceLabel,'Kaynak: Kulüp arması • beIN SPORTS');
 assert.equal(MEMORY_FOUNDING.image,'/club-logo.png');
 assert.deepEqual(rows.map(r=>r.date),['1956','1970-05-01','2018-07-09','2018-08-04','2025-11-14','2026-12-19','']);assert.equal(MEMORY_HISTORICAL_RECORDS.length,3);assert.ok(MEMORY_HISTORICAL_RECORDS.every(r=>r.source.startsWith('https:')));
 assert.equal(rows[5].source,'https://example.test/haber');
 assert.equal(rows[5].sourceLabel,'Kaynak: example.test');
 assert.equal(rows[1].sourceLabel,'Kaynak: Kulüp arşivi');
 assert.equal(memoryDate('2026-02-30'),'');
 assert.equal(memoryDate('1956'),'1956');
 assert.equal(memoryDate('1956-01'),'');
 assert.deepEqual(filterMemoryTimeline(rows,{year:'1970'}).map(r=>r.id),['a']);
 assert.deepEqual(filterMemoryTimeline(rows,{year:'unknown'}).map(r=>r.id),['b']);
 assert.deepEqual(filterMemoryTimeline(rows,{query:'GOLLU'}).map(r=>r.id),['n']);
});
test('gallery requires source caption, safe image URLs and safe links; no fabricated captions',()=>{
 const rows=memoryGallery([{src:'/media/takim-beyaz.webp',caption:'Kulüp arşivi • Beyaz formalı takımımız'},{src:'/media/takim-beyaz.webp',caption:'duplicate'},{src:'javascript:alert(1)',caption:'bad'},{src:'https://example.test/a.jpg',caption:'',source:'https://example.test/x'}]);
 assert.equal(rows.length,1);assert.equal(rows[0].caption,'Kulüp arşivi • Beyaz formalı takımımız');
 assert.equal(safeMemoryLink('/club-logo.png',{image:true}),'/club-logo.png');
 assert.equal(safeMemoryLink('/api/admin',{image:true}),'');
 assert.equal(safeMemoryLink('http://example.test'),'');
 assert.equal(safeMemoryLink('https://x:y@example.test'),'');
});
test('story payload trims text, requires consent, rejects obvious private contact info and only sends expected fields',()=>{
 assert.deepEqual(validateMemoryStory({title:' '+sample.title+' ',text:' '+sample.text+' ',consent:true,phone:'ignore'}),{title:sample.title,text:sample.text,consent:true});
 for(const v of [{title:sample.title,text:sample.text,consent:false},{title:'a',text:sample.text,consent:true},{title:sample.title,text:'çok kısa',consent:true},{title:sample.title,text:sample.text+' example@example.test',consent:true},{title:sample.title,text:sample.text+' 0555 123 45 67',consent:true},{title:sample.title,text:sample.text+' <b>tag</b>',consent:true},{title:sample.title,text:sample.text+' https://example.test',consent:true}])assert.throws(()=>validateMemoryStory(v));
});
test('public projection excludes explicit pending/rejected, obvious contacts, and aliases; moderation accepts only pending story kinds',()=>{
 const rows=approvedMemoryStories([sample,{...sample,id:'p',status:'pending'},{...sample,id:'r',status:'rejected'},{...sample,id:'a',status:'approved'},{...sample,id:'x',text:sample.text+' a@b.com'}]);
 assert.deepEqual(rows.map(r=>r.id),['story-1','a']);assert.equal('alias' in rows[0],false);assert.equal(approvedMemoryStories([{...sample,alias:'Özmacır-abcdef12'}])[0].alias,'Özmacır-abcdef12');
 const pending=pendingMemoryStories([{...sample,kind:'story',status:'pending'},{...sample,id:'other',kind:'comment',status:'pending'},{...sample,id:'approved',kind:'story',status:'approved'},{...sample,id:'memory',kind:'memory',status:'pending'},{...sample,id:'noconsent',kind:'story',status:'pending',consent:false}]);
 assert.deepEqual(pending.map(r=>r.id),['story-1','memory']);assert.deepEqual(moderationMemoryStories([{...sample,kind:'story',status:'approved'},{...sample,id:'other',kind:'comment',status:'approved'}]).map(r=>r.id),['story-1']);
});
class El {
 constructor(tag){this.tagName=tag.toUpperCase();this.childNodes=[];this.handlers={};this.attrs={};this.disabled=false;this.hidden=false;this.value='';this.className='';this.textContent=''}
 append(...els){for(const el of els){if(el instanceof El)el.parent=this;this.childNodes.push(el)}}
 replaceChildren(...els){this.childNodes=[];this.append(...els)}
 remove(){if(this.parent)this.parent.childNodes=this.parent.childNodes.filter(x=>x!==this)}
 addEventListener(name,fn){(this.handlers[name]??=[]).push(fn)}
 async dispatch(name,event={}){for(const fn of this.handlers[name]||[])await fn({target:this,...event})}
 setAttribute(name,value){this.attrs[name]=String(value)}
}
function doc(){return {createElement:tag=>new El(tag)}}
function find(root,pred){if(pred(root))return root;for(const ch of root.childNodes){const result=find(ch,pred);if(result)return result}return null}
function name(root,v){return find(root,x=>x.name===v)}
function text(root,v){return find(root,x=>x.textContent===v)}
function cls(root,v){return find(root,x=>(x.className||'').split(' ').includes(v))}
const tick=()=>new Promise(r=>setTimeout(r,0));
test('public archive view loads approved stories on entry, member submission remains private and requires consent',async()=>{
 const calls=[];
 const view=clubMemoryView({document:doc(),archive,news,roster:[{name:'A'},{name:'B',coach:true}],photos:[{src:'/media/takim-beyaz.webp',caption:'Kulüp arşivi'}],member:{id:'member1'},loadStories:async()=>({stories:[sample,{...sample,status:'pending',title:'Özel bekleyen anı'}]}),submitStory:async payload=>{calls.push(payload);return {ok:true}}});
 await tick();
 assert.ok(text(view,sample.title));assert.equal(text(view,'Özel bekleyen anı'),null);assert.equal(text(view,sample.alias),null);
 assert.ok(text(view,'1 futbolcu'));
 const form=cls(view,'memory-story-form'),title=name(form,'title'),body=name(form,'text'),consent=name(form,'consent');
 title.value='Yeni özel başlık';body.value='Taraftarın yeni anısı yönetim onayına gönderilecek.';
 await form.dispatch('submit',{preventDefault(){}});assert.equal(calls.length,0);
 consent.checked=true;await form.dispatch('submit',{preventDefault(){}});
 assert.deepEqual(calls,[{title:'Yeni özel başlık',text:'Taraftarın yeni anısı yönetim onayına gönderilecek.',consent:true}]);
 assert.ok(text(view,'Anın alındı. Kulüp yönetiminin onayından önce ziyaretçilere gösterilmez.'));
 assert.equal(text(cls(view,'memory-story-list'),'Yeni özel başlık'),null);
});
test('admin queue handles only story kinds; approved entries can be removed and confirmation required',async()=>{
 let queue=[{...sample,kind:'story',status:'pending'},{...sample,id:'comment',kind:'comment',title:'Yorum',status:'pending'},{...sample,id:'published',kind:'story',title:'Onaylandı',status:'approved'}],confirm=false;const decisions=[];
 const view=memoryModerationView({document:doc(),loadPending:async()=>({items:queue}),reviewStory:async(id,decision)=>{decisions.push([id,decision]);queue=queue.filter(x=>x.id!==id);return {ok:true}},confirmReview:()=>confirm});
 await tick();assert.ok(text(view,sample.title));assert.equal(text(view,'Yorum'),null);assert.ok(text(view,'Onaylandı'));
 const approve=text(view,'Yayımla');await approve.dispatch('click');assert.deepEqual(decisions,[]);
 confirm=true;await approve.dispatch('click');assert.deepEqual(decisions,[[sample.id,'approve']]);assert.equal(text(view,sample.title),null);const remove=text(view,'Yayından kaldır');await remove.dispatch('click');assert.deepEqual(decisions,[[sample.id,'approve'],['published','remove']]);assert.equal(text(view,'Onaylandı'),null);
});
