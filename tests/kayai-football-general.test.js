import test from 'node:test';import assert from 'node:assert/strict';
import {ruleAnswer} from '../public/kayai-rules.js';
import {localAnswer} from '../public/kayai.js';
import {parseSuperLig} from '../lib/tff-superlig.js';
import {leagueIntent,officialLeagueAnswer} from '../public/kayai-league.js';
import {fallbackOutput,groqConnection,createHandler} from '../api/kayai.js';
import {scopeQuestion,verifiedOutput} from '../lib/kayai-core.js';
test('IFAB definitions answer directly, no login or model needed; niche details remain research',()=>{
 for(const q of ['ofsayt nedir','Ofsayt kuralı nedir?','penaltı nedir','korner ne demek','maç kaç dakika','kaleci topu kaç saniye elinde tutabilir','sarı kart','VAR nedir','futbol takımı kaç oyuncuyla oynar'])assert.equal(localAnswer(q,{}).mode,'official-rule',q);
 assert.equal(ruleAnswer('Galatasaray ofsayt pozisyonu 2026'),null);assert.match(ruleAnswer('kaleci topu kaç saniye elinde tutabilir').answer,/sekiz saniye/);
 assert.equal(localAnswer('Liverpool kaç puanda?',{standings:[{team:'Kayalıoğluspor',points:18}]}),null);
});
test('TFF first division current leader separate from Super Lig',()=>{
 const html='<div>Trendyol 1. Lig 2026-2027 Sezonu Puan Cetveli</div><table class="s-table">'+Array.from({length:20},(_,i)=>'<tr>'+[(i+1)+'.'+(i===0?'BURSASPOR':'TAKIM '+(i+1)),19,14,3,2,38,20,18,45].map(v=>'<td><span>'+v+'</span></td>').join('')+'</tr>').join('')+'</table>';
 const t=parseSuperLig(html,Date.now(),'first');assert.equal(t.rows.length,20);assert.equal(officialLeagueAnswer(leagueIntent('1. Lig lideri kim?'),t).sources[0].url,'https://www.tff.org/?pageID=142');
});
test('recognizes international football names and denies unrelated or English generated answer',()=>{
 for(const q of ['Messi kimdir','Ronaldo kim','Liverpool','Arda Güler','Premier Lig'])assert(scopeQuestion(q),q);assert.equal(scopeQuestion('Kimya formülü'),false);
 const rows=[{id:1,title:'IFAB',url:'https://www.theifab.com/',content:'Example content for football laws.'}];
 assert.equal(verifiedOutput({rows,text:JSON.stringify({answer:'The player is in an offside position when the ball is played to them.',sources:[1]})}),null);
});
test('if Tavily summary is English, show a short relevant Turkish source statement instead, not a nonanswer',()=>{
 const source={rows:[{id:1,title:'Örnek haber',url:'https://www.tff.org/',content:'Bursaspor, ligde 45 puanla birinci sırada yer aldı. Puan durumu güncellendi.'}],allTrusted:true,tavilySummary:'The sources do not provide information about the team.',question:'Bursaspor kaç puan'};
 const r=fallbackOutput(source);assert.equal(r.mode,'web-results');assert.match(r.answer,/Bursaspor, ligde 45 puanla/);assert.doesNotMatch(r.answer,/Türkçe otomatik özet/);assert.equal(r.sources[0].url,'https://www.tff.org/');
});
test('Groq credential diagnostic reports only status and model; protected behind admin session',async()=>{
 const env={KAYAI_GROQ_KEY:'gsk_mock_secret_for_test'};
 const status=await groqConnection(env,async(_url,opts)=>{assert.match(opts.headers.Authorization,/gsk_mock/);return {ok:false,status:401}});assert.equal(status.http,401);assert.doesNotMatch(JSON.stringify(status),/gsk_mock/);
 let called=0;const handler=createHandler({env,db:async()=>1,diagnostics:async()=>{called++;return status}});
 async function send(cookie){const res={setHeader(){},status(n){this.code=n;return this},json(o){this.body=o;return this}};await handler({method:'GET',headers:{cookie},query:{memory:'diagnostics'}},res);return res;}
 assert.equal((await send('')).code,401);assert.equal(called,0);const result=await send('ks_session='+'a'.repeat(64));assert.equal(result.code,200);assert.equal(result.body.groq.http,401);assert.equal(called,1);
});
