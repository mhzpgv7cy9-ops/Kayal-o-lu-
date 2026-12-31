"""Original silent-film accompaniment; no sourced composition or melody."""
import ctypes as C, numpy as np, wave, random, math, json
from pathlib import Path
lib=C.CDLL('libfluidsynth.so.3')
def bind(n,rest,args):
 f=getattr(lib,n);f.restype=rest;f.argtypes=args;return f
P=C.c_void_p; I=C.c_int; F=C.c_double
new_settings=bind('new_fluid_settings',P,[])
setnum=bind('fluid_settings_setnum',I,[P,C.c_char_p,F])
setint=bind('fluid_settings_setint',I,[P,C.c_char_p,I])
new_synth=bind('new_fluid_synth',P,[P])
sfload=bind('fluid_synth_sfload',I,[P,C.c_char_p,I])
pc=bind('fluid_synth_program_change',I,[P,I,I])
on=bind('fluid_synth_noteon',I,[P,I,I,I])
off=bind('fluid_synth_noteoff',I,[P,I,I])
alloff=bind('fluid_synth_all_notes_off',I,[P,I])
write=bind('fluid_synth_write_s16',I,[P,I,P,I,I,P,I,I])
destroy=bind('delete_fluid_synth',None,[P]);ds=bind('delete_fluid_settings',None,[P])
SR=32000
modes={
'entente':(112,1,0,[0,7,5,9,2,7,0,0]),
'debuts':(126,2,5,[0,5,0,7,9,2,7,0]),
'nuit':(94,3,2,[0,9,4,5,2,7,0,7])
}
# Four composition states: each uses independently authored rhythmic/development
# patterns. Long section progressions alter register, mode and orchestration.
rhythms=[[0,.5,1.25,2,3],[0,.75,1.5,2.5,3.25],[0,1,1.5,2,3.5],[.25,1.25,2.25,3]]
motifs={
'entente':[[0,2,1,4,3],[0,3,2,5,4],[3,1,2,0,2],[4,3,1,2]],
'debuts':[[0,4,2,3,1],[4,2,5,3,0],[1,2,4,5,2],[3,5,2,1]],
'nuit':[[2,0,3,1,4],[4,2,1,0,3],[0,1,3,2,4],[5,3,1,0]]
}
chordtones={0:[0,4,7],2:[0,3,7],4:[0,3,7],5:[0,4,7],7:[0,4,7,10],9:[0,3,7]}
def composition(name,dur):
 bpm,seed,keybase,roots=modes[name];rng=random.Random(50128+seed);events=[];t=0;bar=0;last=60
 def note(ch,p,start,length,vel):
  if start>=dur-.08:return
  events.append((max(0,start),1,ch,p,vel));events.append((min(dur-.04,start+length),0,ch,p,0))
 while t<dur-1.3:
  section=bar//8;st=section%4;root=roots[bar%len(roots)]
  # Varied related keys avoid static repetitions; every phrase is independently voiced.
  key=keybase+[0,0,5,0,3,7,0,5][(section//2)%8]
  tempo=bpm+[-10,0,8,-3,12,-7,3,0][section%8];beat=60/tempo
  ct=chordtones[root];bass=36+key+root
  velocity=34+int(8*(.5+.5*math.sin(section*.9)))
  if name=='nuit' and st==2:velocity-=6
  # Alternating bass and voiced answer, never a copied tune.
  for b in ([0,2] if st!=3 else [0,1.5,3]):
   note(0,bass+(7 if b>0 and bar%3==0 else 0),t+b*beat,.7*beat,velocity)
  for b in ([1,3] if st!=1 else [1.25,2.75]):
   for k in ct[:3]:
    p=48+key+root+k
    while p>65:p-=12
    note(0,p,t+b*beat,.38*beat,velocity-5)
  scale=[0,2,4,5,7,9,11,12]
  if root in (2,4,9):scale=[0,2,3,5,7,8,10,12]
  idx=motifs[name][st].copy()
  if bar%4==1:idx=idx[::-1]
  if bar%4==2:idx=[(x+1)%6 for x in idx]
  if bar%4==3:idx[-1]=0
  if section%3==2:idx=[(x+2)%6 for x in idx]
  for j,(b,x) in enumerate(zip(rhythms[st],idx)):
   p=60+key+root+scale[x]
   while p-last>8:p-=12
   while last-p>8:p+=12
   if p<57:p+=12
   if p>83:p-=12
   last=p
   if rng.random()<(.11 if name!='nuit' else .19):continue
   ch=0
   if section%5==3 and j%2==0:ch=1
   vel=velocity+12+rng.randint(-4,4)
   note(ch,p,t+b*beat,(.38 if st!=3 else .70)*beat,vel)
  if section%6==4 and bar%2==0:note(2,48+key+root,t+2*beat,1.3*beat,23)
  t+=4*beat;bar+=1
 # resolve to a soft original cadence near end
 for p in (48+keybase,55+keybase,60+keybase,64+keybase):note(0,p,max(0,dur-1.1),.6,32)
 return sorted(events,key=lambda e:(e[0],e[1]))
def render(name,dur):
 st=new_settings();setnum(st,b'synth.sample-rate',SR);setnum(st,b'synth.gain',.34);setint(st,b'synth.reverb.active',1);setint(st,b'synth.chorus.active',0)
 syn=new_synth(st);assert sfload(syn,b'/usr/share/sounds/sf2/TimGM6mb.sf2',1)>=0
 pc(syn,0,0);pc(syn,1,71);pc(syn,2,45)
 events=composition(name,dur);end=round(dur*SR);cur=0
 fout=wave.open(name+'-original-score.wav','wb');fout.setnchannels(2);fout.setsampwidth(2);fout.setframerate(SR)
 def chunk(frames):
  nonlocal cur
  while frames:
   n=min(frames,16384);a=np.empty(n*2,dtype=np.int16);ptr=C.c_void_p(a.ctypes.data);assert write(syn,n,ptr,0,2,ptr,1,2)==0
   # soft fade at beginning and ending; no clipping
   idx=np.arange(cur,cur+n);env=np.minimum(1.0,np.minimum(idx/max(1,.35*SR),(end-idx)/max(1,.8*SR))).clip(0,1)
   a=(a.reshape(n,2)*env[:,None]).astype('<i2');fout.writeframesraw(a.tobytes());cur+=n;frames-=n
 for ts,kind,ch,p,vel in events:
  at=min(end,round(ts*SR));chunk(max(0,at-cur));on(syn,ch,p,vel) if kind else off(syn,ch,p)
 chunk(end-cur);fout.close();destroy(syn);ds(st);print(name,'original score',len(events),'note events',dur,flush=True)
ledger=json.loads(Path('source-ledger.json').read_text())
for name,entry in ledger.items():render(name,float(entry['duration']))
