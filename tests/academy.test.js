import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAcademyRecord,academyRecords,academyView,ACADEMY_LIMITS} from '../public/academy.js';

const E=(tag,className,...children)=>({tag,className,children:children.flat(Infinity).filter(x=>x!==null&&x!==undefined)});
const walk=node=>[node,...(Array.isArray(node?.children)?node.children.flatMap(walk):[])];
const view=records=>JSON.stringify(academyView({E,records}));
const base={id:'program-1',title:'Temel eğitim',body:'Pas ve top kontrolü çalışması.'};
test('empty academy communicates non-league educational purpose and does not invent training facts or registration',()=>{
 const screen=academyView({E,records:[]}),json=JSON.stringify(screen);
 assert.match(json,/Futbol okulu lig müsabakalarına katılmaz/);
 assert.match(json,/Henüz program duyurulmadı/);
 assert.match(json,/Bu sayfadan kayıt veya başvuru alınmaz/);
 assert.match(json,/genel gelişim hedefleridir; açıklanmış bir antrenman takvimi değildir/);
 assert.equal(walk(screen).filter(n=>['form','input','button','a','img','table'].includes(n?.tag)).length,0);
 assert.doesNotMatch(json,/202[67]|\d{1,2}:\d{2}/);
});
test('exact club-provided optional program details appear only when present and no individual player fields are rendered',()=>{
 const program={...base,ageGroup:'10–12 yaş',coach:'Kulüpçe onaylanan yetişkin eğitmen',schedule:'Salı 18:00',venue:'Kulüp eğitim sahası',childName:'Özel bilgi',playerPhoto:'https://test.example/child.jpg',league:'Sözde lig'};
 const json=view([program]);
 for(const text of [program.title,program.ageGroup,program.coach,program.schedule,program.venue,program.body])assert.ok(json.includes(text));
 assert.doesNotMatch(json,/Özel bilgi|child\.jpg|Sözde lig/);
 const empty=view([base]);assert.doesNotMatch(empty,/Antrenör \/ eğitmen|Antrenman zamanı|Antrenman yeri|Yaş \/ gelişim grubu/);
});
test('sanitize validates bounded plain announcement data and rejects contact, identity, URLs and markup',()=>{
 assert.deepEqual(validateAcademyRecord(base),{id:'program-1',title:base.title,ageGroup:'',coach:'',schedule:'',venue:'',body:base.body});
 assert.throws(()=>validateAcademyRecord({...base,title:' '}),/gerekli/);
 assert.throws(()=>validateAcademyRecord({...base,body:'x'.repeat(ACADEMY_LIMITS.body+1)}),/fazla uzun/);
 assert.throws(()=>validateAcademyRecord({...base,id:"<id>"}),/Geçersiz/);
 for(const body of ['0553 597 71 02','mail@example.com','https://example.com','<script>alert(1)</script>','12345678901','@telefon','whatsapp:www.example.com'])assert.throws(()=>validateAcademyRecord({...base,body}));
 assert.equal(validateAcademyRecord({...base,schedule:'10.01.2027 13:00–15:00'}).schedule,'10.01.2027 13:00–15:00');
 assert.equal(validateAcademyRecord({...base,schedule:'2027-01-10, 14.00'}).schedule,'2027-01-10, 14.00');
});
test('view tolerates missing/bad records, deduplicates identifiers and never displays unsafe announcement',()=>{
 const rows=academyRecords([null,base,{...base,title:'Duplicate'},{...base,id:'b',body:'mail@example.com'},{id:'c',body:'no title'}]);
 assert.equal(rows.length,1);assert.equal(rows[0].title,base.title);
 const json=view([{...base,body:'<script>bad()</script>'}]);assert.match(json,/Henüz program duyurulmadı/);assert.doesNotMatch(json,/bad\(\)/);
 assert.deepEqual(academyRecords({}),[]);assert.match(view(),/Henüz program duyurulmadı/);
});
