import test from 'node:test';import assert from 'node:assert/strict';
import {parseSuperLig,fetchSuperLig} from '../lib/tff-superlig.js';
import {leagueIntent,officialLeagueAnswer,SUPERLIG_URL} from '../public/kayai-league.js';
import {localAnswer} from '../public/kayai.js';
import {createHandler} from '../api/kayai.js';
const now=()=>Date.parse('2026-12-26T02:00:00Z');
const fixture=(n=18)=>'<div>Trendyol Süper Lig 2026-2027 Sezonu Puan Cetveli</div><table class="s-table">'+Array.from({length:n},(_,i)=>'<tr>'+[(i+1)+'.'+(i===0?'GALATASARAY A.Ş.':i===1?'BEŞİKTAŞ A.Ş.':'TAKIM '+(i+1)),16,12,3,1,38,20,18,39].map(v=>'<td><span>'+v+'</span></td>').join('')+'</tr>').join('')+'</table>';
test('understands typo, generic table, named team; refuses historic/future ambiguous questions',()=>{
 assert.equal(leagueIntent('Trendyol süper ligte kim liser').type,'leader');
 assert.equal(leagueIntent("Trendyol Süper Lig’de kim lider?").type,'leader');
 assert.equal(leagueIntent('Süper Lig puan durumu').type,'table');
 assert.equal(leagueIntent('Beşiktaş kaç puanda?').type,'team');
 for(const q of ['Kayalıoğluspor kaç puanla lider?','Süper Lig geçen sezon kim liderdi?', 'Süper Lig 2025 puan durumu','Kadınlar Süper Lig lideri','Premier Lig lideri','Galatasaray Avrupa Ligi kaç puanda?','Süper Lig gol kralı']) assert.equal(leagueIntent(q),null,q);
 const club={standings:[{team:'Kayalıoğluspor',points:18}]};assert.equal(localAnswer('Trendyol Süper Lig lideri kim?',club),null);assert.equal(localAnswer('Premier Lig lideri',club),null);assert.match(localAnswer('Kayalıoğluspor kaç puanda?',club).answer,/18 puan/);
});
test('official source parser reads all 18 sequential rows, rejects incomplete and logically malformed data',()=>{
 const t=parseSuperLig(fixture(),now());assert.equal(t.rows.length,18);assert.equal(t.rows[0].points,39);assert.equal(t.rows[0].team,'GALATASARAY A.Ş.');
 assert.equal(officialLeagueAnswer({type:'leader'},t).answer,'TFF’nin son yayımlanan puan cetveline göre Galatasaray, 39 puanla Trendyol Süper Lig’in lideri. 16 maç oynadı.');assert.match(officialLeagueAnswer(leagueIntent('Beşiktaş kaç puanda?'),t).answer,/Beşiktaş.*39 puanla 2\. sırada/);
 assert.equal(parseSuperLig(fixture(17),now()),null);assert.equal(parseSuperLig(fixture().replace('<span>16</span>','<span>99</span>'),now()),null);
 assert.equal(parseSuperLig(fixture().replace('Trendyol Süper Lig','Kadınlar Süper Lig'),now()),null);
});
test('charset-aware official fetch uses fixed source, no personal data or AI service',async()=>{
 let calls=0;const t=await fetchSuperLig({now,fetcher:async(url,opts)=>{calls++;assert.equal(url,SUPERLIG_URL);assert.equal(opts.redirect,'error');return {ok:true,headers:new Headers({'content-type':'text/html; charset=utf-8'}),arrayBuffer:async()=>new TextEncoder().encode(fixture()).buffer}}});
 assert.equal(calls,1);assert.equal(t.rows[0].points,39);
});
test('official answer bypasses web provider, quota and fan auth without exposing other data; failure is explicit',async()=>{
 const call=async(table)=>{const handler=createHandler({env:{},now,leagueTable:async()=>table,db:async()=>assert.fail('no db'),generate:async()=>assert.fail('no provider')});const res={setHeader(){},status(n){this.code=n;return this},json(body){this.body=body;return this}};await handler({method:'POST',headers:{origin:'https://example.test',host:'example.test','sec-fetch-site':'same-origin'},body:{question:'Trendyol süper ligte kim liser'}},res);return res};
 const ok=await call(parseSuperLig(fixture(),now()));assert.equal(ok.code,200);assert.equal(ok.body.mode,'official');assert.match(ok.body.answer,/Galatasaray, 39 puanla/);
 const fail=await call(null);assert.equal(fail.code,200);assert.match(fail.body.answer,/doğrulayamadım/);assert.doesNotMatch(fail.body.answer,/Galatasaray/);
});
