// Local Web Audio processing: no audio uploaded separately, no cloud speech model.
// Browser capture noise suppression is complemented by a level-sensitive expander.
export const CAST_VOICE_NATURAL=Object.freeze({tone:'natural',isolation:'off'});
export const CAST_VOICE_DEFAULT=CAST_VOICE_NATURAL;
const LEVELS=Object.freeze({
 off:{threshold:0,floor:1},
 light:{threshold:10**(-50/20),floor:.5},
 balanced:{threshold:10**(-44/20),floor:.35},
 strong:{threshold:10**(-38/20),floor:.2}
});
export function normalizeCastVoice(value,defaults=CAST_VOICE_DEFAULT){
 return {tone:['natural','spiker'].includes(value?.tone)?value.tone:defaults.tone,isolation:Object.prototype.hasOwnProperty.call(LEVELS,value?.isolation)?value.isolation:defaults.isolation};
}
export function castVoiceEnabled(value){const v=normalizeCastVoice(value);return v.tone==='spiker'||v.isolation!=='off'}
export function castRoomVoice(state){return state?.voiceOptIn===true?normalizeCastVoice({tone:state.voiceTone,isolation:state.voiceIsolation}):CAST_VOICE_NATURAL}
// A sustained input with practically no corresponding output can be a device/graph failure.
export function castVoiceSignalMissing(input,output,volume){return volume>=.1&&input>=.004&&output<Math.max(.00035,input*volume*.035)}
// Hysteresis + a short hang prevents chopping syllables. Quiet sound is reduced,
// rather than pretending to identify a particular speaker or removing all crowd speech.
export function castGateStep(level,isolation,state={},now=0){
 const p=LEVELS[isolation]||LEVELS.off;
 if(isolation==='off'||!p.threshold)return {open:true,until:now,gain:1};
 const rms=Number.isFinite(level)?Math.max(0,level):0;
 if(rms>=p.threshold||(state.open&&rms>=p.threshold*.58))return {open:true,until:now+180,gain:1};
 if(state.open&&now<(state.until||0))return {open:true,until:state.until,gain:1};
 return {open:false,until:0,gain:p.floor};
}
const ramp=(param,value,ctx,time=.02)=>param.setTargetAtTime(value,ctx.currentTime,time);
function biquad(ctx,type,frequency,gain=0,q=.707){
 const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=frequency;n.gain.value=gain;n.Q.value=q;return n;
}
function compressor(ctx,{threshold,knee,ratio,attack,release}){
 const n=ctx.createDynamicsCompressor();for(const [k,v] of Object.entries({threshold,knee,ratio,attack,release}))n[k].value=v;return n;
}
export function createCastVoiceProcessor(ctx,output,{clock=()=>performance.now(),setTimer=setInterval,clearTimer=clearInterval}={}){
 const input=ctx.createGain();
 if(!ctx.createBiquadFilter||!ctx.createDynamicsCompressor||!ctx.createAnalyser){
  input.connect(output);return {input,setSettings(){},close(){input.disconnect()}};
 }
 const dry=ctx.createGain(),wet=ctx.createGain(),highpass=biquad(ctx,'highpass',85),probe=ctx.createAnalyser(),gate=ctx.createGain(),plain=ctx.createGain(),colored=ctx.createGain();
 probe.fftSize=1024;const samples=new Float32Array(probe.fftSize);
 const body=biquad(ctx,'lowshelf',165,3.5),mud=biquad(ctx,'peaking',420,-2.5,.9),presence=biquad(ctx,'peaking',3200,2.2,1.1);
 const comp=compressor(ctx,{threshold:-21,knee:12,ratio:3.5,attack:.008,release:.15}),makeup=ctx.createGain(),limit=compressor(ctx,{threshold:-3,knee:0,ratio:20,attack:.003,release:.09});
 makeup.gain.value=.85;dry.gain.value=1;wet.gain.value=0;plain.gain.value=1;colored.gain.value=0;
 input.connect(dry);dry.connect(output);input.connect(highpass);highpass.connect(probe);probe.connect(gate);
 gate.connect(plain);plain.connect(wet);gate.connect(body);body.connect(mud);mud.connect(presence);presence.connect(comp);comp.connect(makeup);makeup.connect(limit);limit.connect(colored);colored.connect(wet);wet.connect(output);
 let settings=CAST_VOICE_NATURAL,state={open:false,until:0,gain:1},last=-1,timer=null,closed=false;
 function signalLevel(){try{probe.getFloatTimeDomainData(samples);let total=0;for(const v of samples)total+=v*v;return Math.sqrt(total/samples.length)}catch{return 0}}
 function tick(){
  if(closed||settings.isolation==='off')return;
  state=castGateStep(signalLevel(),settings.isolation,state,clock());
  if(state.gain!==last){last=state.gain;ramp(gate.gain,last,ctx,state.open ? .004 : .055)}
 }
 function setSettings(value){
  if(closed)return;const next=normalizeCastVoice(value,CAST_VOICE_NATURAL);
  if(next.tone===settings.tone&&next.isolation===settings.isolation)return;
  const isolationChanged=next.isolation!==settings.isolation;settings=next;
  const active=next.tone==='spiker'||next.isolation!=='off';ramp(dry.gain,active?0:1,ctx);ramp(wet.gain,active?1:0,ctx);
  ramp(plain.gain,next.tone==='spiker'?0:1,ctx);ramp(colored.gain,next.tone==='spiker'?1:0,ctx);
  if(isolationChanged){state={open:false,until:0,gain:1};last=-1;if(timer!==null){clearTimer(timer);timer=null}if(next.isolation==='off'){last=1;ramp(gate.gain,1,ctx)}else{tick();timer=setTimer(tick,15)}}
 }
 return {input,setSettings,signalLevel,close(){if(closed)return;closed=true;if(timer!==null)clearTimer(timer);for(const n of [input,dry,wet,highpass,probe,gate,plain,colored,body,mud,presence,comp,makeup,limit])try{n.disconnect()}catch{}}};
}
