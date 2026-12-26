import {photoDisplayFit} from '../public/photo-editor.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {rosterProfiles,playerProfileSource} from '../public/player-profiles.js';
import {officialLeagueRows,officialStandingsLabel,officialMatchRows} from '../public/official-scores-ui.js';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
class El{
 constructor(tag,cls,...children){this.tag=tag;this.cls=cls;this.children=children.flat().filter(c=>c!=null);this.attrs={}}
 addEventListener(){}
 setAttribute(a,b){this.attrs[a]=b}
 get text(){return this.children.map(c=>c instanceof El?c.text:String(c)).join(' ')}
 find(predicate){return predicate(this)?this:this.children.flatMap(c=>c instanceof El?[c.find(predicate)]:[]).find(Boolean)}
}
test('real player view displays 25 players, actual Fırat and coach images and unknown stat marker',()=>{
 const E=(...x)=>new El(...x),ctx={data:{players:[],matches:[]},rosterProfiles,playerProfileSource,photoDisplayFit,E,dateText:x=>x,link:(label,url)=>E('a','',label,url),heading:(...x)=>E('heading','',...x),section:(...x)=>E('section','',...x),grid:(rows,fn)=>E('grid','',rows.map(fn))};
 runInNewContext(app.slice(app.indexOf('function currentRoster(){'),app.indexOf('const TV_CHANNEL=')),ctx);
 const view=E('main','',ctx.players());
 assert.match(view.text,/25 futbolcu/);assert.match(view.text,/Fırat Aydan/);assert.match(view.text,/Deniz Kerem Kaçar/);assert.match(view.text,/≥ 2/);assert.match(view.text,/—/);
 assert.equal(view.find(x=>x.tag==='img'&&x.alt==='Fırat Aydan')?.src,'/media/player-firat-aydan.webp');
 assert.equal(view.find(x=>x.tag==='img'&&x.alt==='Deniz Kerem Kaçar')?.src,'/media/coach-deniz-kerem-kacar.webp');
 assert.doesNotMatch(view.text,/İsmet Ata Dalgıç/);
});
test('real magazine view calls page reader for published issues rather than generic article',()=>{
 const E=(...x)=>new El(...x),ctx={data:{magazine:[{id:'issue',title:'Ocak',date:'2027-01-01',pageImages:'https://example.test/01.jpg'}]},heading:(...x)=>E('heading','',...x),grid:(rows,fn)=>E('grid','',rows.map(fn)),sortDate:x=>x,magazineCard:r=>E('card','',r.title,r.pageImages),dateText:x=>x,missing:(...x)=>E('empty','',...x)};
 runInNewContext(app.slice(app.indexOf('function magazine(){'),app.indexOf('\nfunction',app.indexOf('function magazine(){')+1)),ctx);
 assert.match(E('main','',ctx.magazine()).text,/Ocak https:\/\/example.test\/01.jpg/);
 ctx.data.magazine=[];assert.match(E('main','',ctx.magazine()).text,/Onaylanan sayılar/);
});
