import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const fn=source.slice(source.indexOf('function noticeVideo('),source.indexOf('function notificationCard('));
const E=(tag,cls,...children)=>({tag,cls,children,style:{},setAttribute(k,v){this[k]=v}});
const link=(label,url)=>({label,url});
const context={E,link};
runInNewContext(fn,context);
const url='https://kayaliogluspor.vercel.app/media/notification-yilbasi-2027.mp4';
test('approved same-origin video appears only in notice detail',()=>{
 const body='Yeni yıl geri sayımı\n'+url;
 const list=context.noticeVideo(body,false);assert.equal(list.text,'Yeni yıl geri sayımı');assert.equal(list.media,null);
 const detail=context.noticeVideo(body,true);const player=detail.media.children[0];assert.equal(player.src,url);assert.equal(player.controls,true);assert.equal(player.playsInline,true);assert.equal(player.preload,'metadata');assert.equal(detail.media.children[1].url,url);
});
test('plain notices and external video URLs remain text',()=>{
 for(const body of ['Kulüp duyurusu','https://example.test/media/notification-x.mp4','https://kayaliogluspor.vercel.app/media/notification-x.mp4?bad=1','https://kayaliogluspor.vercel.app/media/../notification-x.mp4']){
  const r=context.noticeVideo(body,true);assert.equal(r.text,body);assert.equal(r.media,null);
 }
});
