// Independent two-operator room. Compare changes against the local acknowledged
// snapshot, not the moving scoreboard clock. Concurrent score changes are deltas.
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const bounded=(n,min,max)=>Math.max(min,Math.min(max,n));
const clockAt=(s,now)=>bounded((s.seconds||0)+(s.running?Math.max(0,now-(s.updatedAt||now))/1000:0),0,10800);
// A full-studio phone retains its ongoing programme when it joins a new
// desk. A phone with its camera already open owns the programme, even
// before YouTube starts. A cold phone accepts the desk’s prepared fixture.
export function hybridJoinSeed(phone,desk,{publishing=false,hasCamera=false}={}){
 if(!phone)return desk;
 const begun=phone.running||phone.events?.length>0;
 if(publishing||hasCamera||begun)return {...phone};
 return desk;
}
export function newCastEvents(before=[],after=[]){
 for(let n=0;n<=after.length;n++){
  const tail=after.slice(n);
  if(tail.length&&tail.every((e,i)=>eq(e,before[i])))return after.slice(0,n);
 }
 return eq(before,after)?[]:after;
}
export function mergeCastChanges(base,local,remote,now=Date.now()){
 const next={...remote,updatedAt:now,seconds:Math.floor(clockAt(remote,now))};
 if(!base||!local)return next;
 const sameFixture=base.match?.id===local.match?.id&&base.match?.id===remote.match?.id;
 if(base.match?.id!==local.match?.id){next.match=local.match;next.events=local.events;next.redCards=local.redCards;next.seconds=local.seconds;next.phase=local.phase;next.running=local.running;next.addedMinutes=local.addedMinutes;}
 else if(sameFixture&&local.match&&remote.match){
  next.match={...remote.match};
  for(const key of Object.keys(local.match)){
   if(['minute','status','homeScore','awayScore'].includes(key))continue;
   if(!eq(base.match[key],local.match[key]))next.match[key]=local.match[key];
  }
  for(const key of ['homeScore','awayScore']){
   const delta=(local.match[key]||0)-(base.match[key]||0);
   if(delta)next.match[key]=bounded((remote.match[key]||0)+delta,0,99);
  }
  const additions=newCastEvents(base.events,local.events);
  if(additions.length)next.events=[...additions,...(remote.events||[])].slice(0,20);
  next.redCards={...remote.redCards};
  for(const side of ['home','away']){
   const delta=(local.redCards?.[side]||0)-(base.redCards?.[side]||0);
   if(delta)next.redCards[side]=bounded((remote.redCards?.[side]||0)+delta,0,11);
  }
  if(base.running!==local.running||base.phase!==local.phase||Math.abs(clockAt(base,local.updatedAt)-local.seconds)>2){
   next.seconds=local.seconds;next.running=local.running;next.phase=local.phase;next.match.minute=local.match.minute;next.match.status=local.match.status;
  }
  if(base.addedMinutes!==local.addedMinutes)next.addedMinutes=local.addedMinutes;
 }
 const groups=[['scene','lineupStartedAt','lineupCloseAt'],['goalSide','goalText','eventText','eventGraphic','eventUntil'],['sponsorName','sponsorImage','sponsorRotation','sponsorRotationStartedAt'],['homeCrest','awayCrest','homeColor','awayColor'],['score'],['showLogo'],['showSponsor'],['graphic'],['lowerThird'],['newsTicker'],['magazineEnabled','magazineStartedAt'],['showcaseEnabled','showcaseImages','showcaseStartedAt'],['bulletinKind','bulletinStartedAt'],['magazineSponsors'],['magazineCaption'],['magazineTitle'],['scoreScale'],['scoreAlpha'],['youtubePrivacy'],['programVolume'],['programMuted'],['voiceTone'],['voiceIsolation'],['voiceOptIn']];
 for(const group of groups)if((sameFixture||base.match?.id!==local.match?.id||!group.includes('goalSide'))&&group.some(key=>!eq(base[key],local[key])))for(const key of group)next[key]=local[key];
 return next;
}
// Keyboard shortcuts work only on the active production desk, never in inputs,
// dialogs, browser key combinations or repeated/IME key events.
export const CAST_EVENT_KEYS=Object.freeze(['1','2','3','4','5','6','7','8','9','0','Q','W','E','R','T','Y','U','I','O','P','A','S','D','F','G']);
export const CAST_DESK_KEYS=Object.freeze({H:'home',J:'away',K:'clock',L:'lineup',Z:'substitution',X:'scoreCorrection',C:'scorerCorrection',V:'replay',B:'goalReplay',N:'live',M:'mute'});
export function castDeskKey(event){
 if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.target?.closest?.('input,textarea,select,[contenteditable],dialog'))return '';
 const key=String(event.key||'').toUpperCase();return [',','.','/',';'].includes(key)||CAST_EVENT_KEYS.includes(key)||Object.prototype.hasOwnProperty.call(CAST_DESK_KEYS,key)?key:'';
}
