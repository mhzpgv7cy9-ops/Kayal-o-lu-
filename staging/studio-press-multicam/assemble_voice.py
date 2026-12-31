import pathlib,json,subprocess,re,wave,math,hashlib
import numpy as np
from scipy.signal import resample_poly
p=pathlib.Path(__file__).resolve().parent
turns=json.loads((p/'voice_dialogue.json').read_text());sr=48000
frags=[];meta=[];cursor=0;react=[];shots=[]
def wavread(path):
 with wave.open(str(path)) as w: assert w.getnchannels()==1 and w.getsampwidth()==2;return np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype(np.float64)/32768,w.getframerate()
def wavwrite(path,a,rate):
 with wave.open(str(path),'wb') as w:w.setnchannels(1 if a.ndim==1 else a.shape[1]);w.setsampwidth(2);w.setframerate(rate);w.writeframes((np.clip(a,-.999,.999)*32767).astype('<i2').tobytes())
def measure(f):
 r=subprocess.run(['ffmpeg','-hide_banner','-nostdin','-i',str(f),'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True)
 m=re.findall(r'I:\s*(-?[0-9.]+) LUFS',r.stderr);peak=re.findall(r'Peak:\s*(-?[0-9.]+) dBFS',r.stderr);return float(m[-1]),float(peak[-1])
for i,t in enumerate(turns):
 path=p/f'turn-{i:02d}.wav';x,rate=wavread(path);x=resample_poly(x,sr,rate)
 level,peak=measure(path);gain=min(-19.1-level,-2.8-peak);x*=10**(gain/20)
 # 10 ms equal-gain ramps to avoid clicks after trim.
 n=min(int(sr*.010),len(x)//2);x[:n]*=np.linspace(0,1,n);x[-n:]*=np.linspace(1,0,n)
 start=cursor/sr; frags.append(x);cursor+=len(x);end=cursor/sr
 gap=(.22,.24,.25,.18)[i];frags.append(np.zeros(int(sr*gap)));cursor+=int(sr*gap)
 meta.append(dict(speaker=t['speaker'],start=round(start,5),end=round(end,5),voice=t['voice'],source_text=t['text'],source_LUFS=level,source_TP=peak,gain_dB=round(gain,2)))
 if i==0:shots.extend([dict(start=0,end=round(min(end,start+1.65),5),camera='wide'),dict(start=round(min(end,start+1.65),5),end=round(cursor/sr,5),camera='left')])
 elif i==1:shots.append(dict(start=round(start,5),end=round(cursor/sr,5),camera='right'))
 elif i==2:shots.append(dict(start=round(start,5),end=round(cursor/sr,5),camera='split'))
 else:shots.extend([dict(start=round(start,5),end=round(min(end,start+1.8),5),camera='right'),dict(start=round(min(end,start+1.8),5),end=round(cursor/sr,5),camera='wide')])
 react.append(dict(speaker='m' if t['speaker']=='f' else 'f',at=round(max(start,end-.8),5),duration=.68))
mix=np.concatenate(frags);stereo=np.column_stack([mix,mix]);wavwrite(p/'dialogue-mix.wav',stereo,sr)
# Master to 16 LUFS with headroom; no voice pitch transformation.
l,pk=measure(p/'dialogue-mix.wav');g=min(-16.0-l,-2.0-pk)
subprocess.run(['ffmpeg','-v','error','-y','-i',str(p/'dialogue-mix.wav'),'-af',f'volume={g:.3f}dB,aresample=192000,alimiter=limit=0.7943:level=false:attack=5:release=50:latency=true,aresample=48000','-c:a','aac','-b:a','160k','-ar','48000','-ac','2',str(p/'dialogue-master.m4a')],check=True)
dur=len(mix)/sr
(p/'voice-plan.json').write_text(json.dumps(dict(turns=meta,shots=shots,reactions=react,duration=dur,master=measure(p/'dialogue-master.m4a')),indent=2,ensure_ascii=False))
print('Duration',dur,'master LUFS, TP',measure(p/'dialogue-master.m4a'));print(json.dumps(meta,ensure_ascii=False))
