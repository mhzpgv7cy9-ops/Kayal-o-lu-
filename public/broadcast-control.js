// Independent football broadcast board: local override cannot write to club data.
// Time is derived from monotonic elapsed time, not a decrementing timer.
export const MAX_MATCH_SECONDS=180*60;
const cap=(n,min,max)=>Math.max(min,Math.min(max,Math.floor(Number(n)||0)));
export function secondsFromMinute(value){const v=String(value??'').trim().match(/^(\d{1,3})(?:\+(\d{1,2}))?['′]?$/);return v?cap((+v[1]+(+v[2]||0))*60,0,MAX_MATCH_SECONDS):0}
export function studioClock(seconds){const s=cap(seconds,0,MAX_MATCH_SECONDS);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
export class FootballBroadcastControl{
 constructor(now=()=>performance.now()){this.now=now;this.reset(null)}
 reset(match){this.matchID=match?.id||'';this.home=cap(match?.homeScore,0,99);this.away=cap(match?.awayScore,0,99);this.base=secondsFromMinute(match?.minute);this.startedAt=null;this.phase=match?.status==='finished'?'end':/^(İY|IY|HT|DEVRE ARASI)$/i.test(String(match?.minute||''))?'half':match?.status==='live'?'first':'ready';this.events=[];this.goal=null;this.addedMinutes=0;this.redCards={home:0,away:0}}
 get time(){return cap(this.base+(this.startedAt===null?0:(this.now()-this.startedAt)/1000),0,MAX_MATCH_SECONDS)}
 get running(){return this.startedAt!==null}
 setAddedMinutes(value){if(!Number.isInteger(value)||value<0||value>30)return false;this.addedMinutes=value;this.event("İlave süre +"+value+" dk");return true}
 restore(state,wallNow=Date.now()){this.home=cap(state.match?.homeScore,0,99);this.away=cap(state.match?.awayScore,0,99);this.matchID=state.match?.id||"";this.phase=state.phase;this.base=cap((Number(state.seconds)||0)+(state.running?Math.max(0,wallNow-state.updatedAt)/1000:0),0,MAX_MATCH_SECONDS);this.startedAt=state.running?this.now():null;this.addedMinutes=cap(state.addedMinutes,0,30);this.events=Array.isArray(state.events)?state.events.map(e=>({...e})):[];this.redCards={home:cap(state.redCards?.home,0,11),away:cap(state.redCards?.away,0,11)};this.goal=state.goalSide&&state.eventUntil>wallNow?{side:state.goalSide,label:"GOL",until:this.now()+state.eventUntil-wallNow}:null}
 get clock(){return this.phase==='half'?'DEVRE ARASI':this.phase==='end'?'MAÇ SONU':studioClock(this.time)}
 event(label,side){const item={minute:studioClock(this.time),label,side};this.events.unshift(item);if(this.events.length>80)this.events.pop();return item}
 adjust(side,delta,player="",label="Gol"){if(!['home','away'].includes(side)||![-1,1].includes(delta))return false;const prior=this[side],next=cap(prior+delta,0,99);if(next===prior)return false;this[side]=next;this.event(delta===1?label+(player?' • '+player:''):'Gol düzeltildi',side);this.goal=delta===1?{side,player,label,until:this.now()+7000}:null;return true}
 toggle(){if(this.phase==='half'||this.phase==='end')return false;if(this.running){this.base=this.time;this.startedAt=null}else{if(this.phase==='ready')this.phase='first';this.startedAt=this.now()}return true}
 setMinute(minute){if(!Number.isFinite(Number(minute))||Number(minute)<0||Number(minute)>180)return false;this.base=cap(Number(minute)*60,0,MAX_MATCH_SECONDS);if(this.running)this.startedAt=this.now();return true}
 setPhase(phase){if(!['first','half','second','end'].includes(phase))return;const prior=this.time;this.goal=null;this.startedAt=null;this.phase=phase;this.addedMinutes=0;if(phase==='first'){this.base=0;this.startedAt=this.now()}else if(phase==='half')this.base=Math.max(45*60,prior);else if(phase==='second'){this.base=45*60;this.startedAt=this.now()}else this.base=Math.max(90*60,prior);this.event({first:'İlk yarı başladı',half:'Devre arası',second:'İkinci yarı başladı',end:'Maç sonu'}[phase])}
 dismiss(side){if(!['home','away'].includes(side))return false;this.redCards[side]=cap(this.redCards[side]+1,0,11);return true}
 card(side,type){if(['home','away'].includes(side)&&['Sarı kart','Kırmızı kart','Oyuncu değişikliği'].includes(type))this.event(type,side)}
 activeGoalDetail(){return this.goal&&this.now()<this.goal.until?this.goal:null}
 activeGoal(){return this.goal&&this.now()<this.goal.until?this.goal.side:null}
 overlay(match){return match?{...match,homeScore:this.home,awayScore:this.away,minute:this.clock,addedMinutes:this.addedMinutes,status:this.phase==='end'?'finished':this.phase==='ready'?'scheduled':'live'}:null}
}
