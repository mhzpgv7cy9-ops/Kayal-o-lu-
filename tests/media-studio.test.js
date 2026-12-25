import test from 'node:test';
import assert from 'node:assert/strict';
import {STUDIO_FORMATS,STUDIO_TYPES,studioCrestPath,studioMinute,studioScore,studioGoal,studioDefaultFields,buildStudioSpec,containBox,drawStudioGraphic,mediaStudioView} from '../public/media-studio.js';
const fixture={id:'fixture-1',date:'2026-12-19T14:00',venue:'Kayalıoğlu Sahası',competition:'Manisa 1. Amatör Lig · 9. Hafta',home:'Kayalıoğluspor',away:'Gölmarmaraspor',status:'finished',homeScore:4,awayScore:0,minute:'MS',events:'',lineup:''};
const lineup=['1 Mustafa Çakıcı','2 Fırat Aydan','3 Emre Aydoğan','4 Haktan Morgül','5 Halil Akman','6 Osman Çakır','7 Erol Bican','8 Furkan Okka','9 İsmail Çiftçi','10 Emrecan Alkan','11 Koray Uslu'].join('\n');
test('matchday preserves selected teams, date, venue and format, never shows a scheduled score or fake fixture',()=>{
 const m={...fixture,status:'scheduled',homeScore:null,awayScore:null,date:'2027-01-10T13:00',minute:'Planlanan tarih'};
 const s=buildStudioSpec(m,'matchday','4:5');
 assert.equal(s.home,fixture.home);assert.match(s.date,/10 Ocak 2027.*13:00/);assert.equal(s.venue,'Kayalıoğlu Stadı');assert.deepEqual([s.width,s.height],[1080,1350]);assert.equal(s.score,null);assert.ok(s.draft);assert.match(s.reasons.join(' '),/teyit/);
 assert.throws(()=>buildStudioSpec(null,'matchday','4:5'));assert.equal(buildStudioSpec(m,'prematch','4:5').title,'MAÇA DOĞRU');
 assert.equal(buildStudioSpec({...m,date:'2026-02-30T14:00'},'matchday','4:5').date,'');
});
test('half and final score require the correct verified phase; manual or absent is visibly draft',()=>{
 assert.deepEqual(buildStudioSpec(fixture,'final','16:9').score,[4,0]);assert.equal(buildStudioSpec(fixture,'final','16:9').draft,false);
 const halfUnknown=buildStudioSpec(fixture,'half','16:9');assert.equal(halfUnknown.score,null);assert.ok(halfUnknown.draft);
 assert.ok(buildStudioSpec(fixture,'half','16:9',{homeScore:'0',awayScore:'0'}).draft);
 assert.equal(buildStudioSpec({...fixture,status:'live',minute:'İY',homeScore:0,awayScore:0},'half','4:5').draft,false);
 assert.ok(buildStudioSpec(fixture,'final','4:5',{homeScore:'9',awayScore:'0'}).draft);
 assert.equal(studioScore(null),null);assert.equal(studioScore(''),null);assert.equal(studioScore('0'),0);assert.equal(studioScore('100'),null);
});
test('lineup preserves actual text, no generated names, requires 11 unique real lines or draft',()=>{
 const s=buildStudioSpec({...fixture,lineup},'lineup','9:16');assert.equal(s.draft,false);assert.equal(s.lineup.length,11);assert.equal(s.lineup[0],'1 Mustafa Çakıcı');
 const absent=buildStudioSpec(fixture,'lineup','4:5');assert.ok(absent.draft);assert.equal(absent.lineup.length,0);
 assert.ok(buildStudioSpec(fixture,'lineup','4:5',{lineup}).draft);
 assert.ok(buildStudioSpec({...fixture,lineup:lineup+'\n1 Ahmet Deniz'},'lineup','4:5').draft);
 assert.ok(buildStudioSpec({...fixture,lineup:lineup.replace('11 Koray Uslu','1 Koray Uslu')},'lineup','4:5').draft);
});
test('full lineup includes confirmed substitutes or separate bench export; manually changed bench remains draft',()=>{
 const substitutes=['12 Servet Can Hasırcı','13 Mehmet Koray Uslu','14 Batuhan Berke Aksu','15 Ege Naymancı','16 Burak Küçükyaşar'].join('\n');
 const match={...fixture,lineup,substitutes};
 const full=buildStudioSpec(match,'lineup','4:5',{lineupScope:'full'});
 assert.equal(full.title,'MAÇ KADROSU');assert.equal(full.draft,false);assert.equal(full.substitutes.length,5);assert.equal(full.lineup.length,11);
 const bench=buildStudioSpec(match,'lineup','16:9',{lineupScope:'bench'});
 assert.equal(bench.title,'YEDEKLER');assert.equal(bench.lineup.length,0);assert.deepEqual(bench.substitutes,full.substitutes);assert.equal(bench.draft,false);
 assert.ok(buildStudioSpec({...match,substitutes:''},'lineup','4:5',{lineupScope:'full',substitutes}).draft);
 assert.ok(buildStudioSpec(match,'lineup','4:5',{lineupScope:'full',substitutes:substitutes+'\n1 Ahmet Deniz'}).draft);
 const long=Array.from({length:13},(_,i)=>i+20+' A Futbolcu').join('\n');
 assert.throws(()=>buildStudioSpec(match,'lineup','4:5',{lineupScope:'full',substitutes:long}),/ayrı görsel/);
 const c=new El('canvas'),home={width:100,height:100},away={width:100,height:100},photo={width:1800,height:1200};drawStudioGraphic(c,full,{homeCrest:home,awayCrest:away,photo});
 assert.equal(c.ctx.images.length,2);assert.ok(full.substitutes.every(name=>c.ctx.strings.some(v=>String(name).includes(v[0]))));
});
test('goal graphic uses explicit recorded team/scorer/minute only and drops invalidated goal',()=>{
 const m={...fixture,status:'live',minute:'46',homeScore:1,awayScore:0,events:"31 • Gol • Kayalıoğluspor • Emre Aydoğan\n35 • Gol • Gölmarmaraspor • Ali Deniz\n40 • Gol iptal edildi • Gölmarmaraspor"};
 assert.deepEqual(studioGoal(m),{side:'home',team:'Kayalıoğluspor',player:'Emre Aydoğan',minute:'31'});
 const s=buildStudioSpec(m,'goal','4:5');assert.equal(s.goalMinute,'31');assert.equal(s.goalPlayer,'Emre Aydoğan');assert.equal(s.score,null);assert.equal(s.draft,false);
 const live={...m,events:m.events+'\n45+2 • Gol • Kayalıoğluspor • Fırat Aydan',homeScore:2};
 assert.deepEqual(studioDefaultFields(live,'goal'),{homeScore:'2',awayScore:'0',lineup:'',substitutes:'',lineupScope:'first',goalPlayer:'Fırat Aydan',goalMinute:'45+2',goalSide:'home'});
 assert.ok(buildStudioSpec(live,'goal','4:5',{goalPlayer:'Başka Futbolcu'}).draft);
 assert.ok(buildStudioSpec(fixture,'goal','4:5').draft);assert.equal(studioMinute('45+2'), '45+2');assert.equal(studioMinute('44+2'),'');
});
test('only exact local crest assets allowed; images contain instead of cropping or distorting',()=>{
 assert.equal(studioCrestPath('/club-logo.png'),'/club-logo.png');assert.equal(studioCrestPath('/crests/karabulut.png'),'/crests/karabulut.png');
 for(const path of ['https://evil.example/logo.png','//example.test/logo.png','/crests/../../image.png','/crests/unknown.png','/club-logo.png?x'])assert.equal(studioCrestPath(path),'');
 assert.deepEqual(containBox(400,200,0,0,100,100),{x:0,y:25,w:100,h:50});
 assert.deepEqual(containBox(100,200,0,0,100,100),{x:25,y:0,w:50,h:100});
});
class FakeContext{
 constructor(){this.strings=[];this.images=[];this.rects=[];}
 createLinearGradient(){return {addColorStop(){}}}
 fillRect(...args){this.rects.push(args)}
 measureText(s){return {width:String(s).length*Number(this.font?.match(/(\d+)px/)?.[1]||20)*.57}}
 fillText(...args){this.strings.push(args)}
 beginPath(){}lineTo(){}moveTo(){}closePath(){}fill(){}
 drawImage(...args){this.images.push(args)}
}
class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.childNodes=[];this.handlers={};this.attrs={};this.disabled=false;this.hidden=false;this.value='';this.className='';this._text='';this.checked=false;this.ctx=null;}
 set textContent(v){this._text=String(v);this.childNodes=this._text?[{textContent:this._text}]:[]}
 get textContent(){return this.childNodes.length?this.childNodes.map(x=>x.textContent||'').join(''):this._text}
 get firstChild(){return this.childNodes[0]}
 append(...els){for(const el of els){if(el instanceof El)el.parent=this;this.childNodes.push(el)}}
 replaceChildren(...els){this._text='';this.childNodes=[];this.append(...els)}
 remove(){if(this.parent)this.parent.childNodes=this.parent.childNodes.filter(x=>x!==this)}
 addEventListener(name,fn){(this.handlers[name]??=[]).push(fn)}
 async dispatch(name,event={}){for(const fn of this.handlers[name]||[])await fn({target:this,...event})}
 setAttribute(name,value){this.attrs[name]=String(value)}
 getContext(){this.ctx=new FakeContext();return this.ctx}
 toBlob(cb){cb(new Blob(['fake png'],{type:'image/png'}))}
 click(){return this.dispatch('click')}
}
function doc(){return {body:new El('body'),createElement:tag=>new El(tag)}}
function find(root,pred){if(pred(root))return root;for(const c of root.childNodes||[]){const found=find(c,pred);if(found)return found}return null}
function named(root,k){return find(root,x=>x.name===k)}
function byText(root,s){return find(root,x=>x.tagName==='BUTTON'&&x.textContent===s)}
function cls(root,s){return find(root,x=>(x.className||'').split(' ').includes(s))}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
test('canvas covers all six templates and three output ratios, source image draw is contain-only, draft label visible',()=>{
 const photo={naturalWidth:1600,naturalHeight:900},home={width:100,height:100},away={width:100,height:100};
 for(const format of Object.keys(STUDIO_FORMATS))for(const kind of Object.keys(STUDIO_TYPES)){
  const spec=buildStudioSpec({...fixture,lineup},kind,format);
  const c=new El('canvas');drawStudioGraphic(c,spec,{homeCrest:home,awayCrest:away,photo});
  assert.deepEqual([c.width,c.height],STUDIO_FORMATS[format]);assert.equal(c.ctx.images.length,3);
  const [h,a,p]=c.ctx.images;assert.equal(h.length,5);assert.equal(a.length,5);assert.equal(p.length,5);
  assert.equal(h[3],a[3]);assert.equal(h[4],a[4]);assert.ok(Math.abs(p[3]/p[4]-1600/900)<1e-10);
  if(spec.draft)assert.ok(c.ctx.strings.some(x=>String(x[0]).startsWith('TASLAK')));
 }
});
test('admin studio DOM entry selects real match, builds PNG, refreshes edits and shares only on explicit tap; no network',async()=>{
 const calls=[],loaded=[];
 class ImageMock{set src(s){loaded.push(s);this.width=this.height=100;queueMicrotask(()=>this.onload())}}
 const view=mediaStudioView({document:doc(),matches:[fixture],crestFor:n=>n===fixture.home?'/club-logo.png':'/crests/golmarmara.png',ImageClass:ImageMock,navigator:{canShare:()=>true,share:async o=>{calls.push(o)}}});
 await tick();assert.deepEqual(loaded,['/club-logo.png','/crests/golmarmara.png']);
 const canvas=cls(view,'media-studio-canvas'),share=byText(view,'Paylaş / Fotoğraflara kaydet'),kind=named(view,'studioKind'),ratio=named(view,'studioRatio');
 assert.deepEqual([canvas.width,canvas.height],[1080,1350]);assert.equal(share.disabled,false);assert.deepEqual(calls,[]);
 kind.value='final';await kind.dispatch('change');await tick();assert.equal(named(view,'homeScore').value,'4');assert.equal(named(view,'awayScore').value,'0');
 ratio.value='16:9';await ratio.dispatch('change');await tick();assert.deepEqual([canvas.width,canvas.height],[1920,1080]);
 named(view,'homeScore').value='9';await named(view,'homeScore').dispatch('input');assert.equal(share.disabled,true);
 await byText(view,'Önizlemeyi yenile').dispatch('click');await tick();assert.match(cls(view,'media-studio-status').textContent,/TASLAK/);assert.equal(share.disabled,false);
 await share.dispatch('click');assert.equal(calls.length,1);assert.equal(calls[0].files[0].type,'image/png');assert.equal(calls[0].files[0].name,'kayaliogluspor-final-16x9.png');
});
