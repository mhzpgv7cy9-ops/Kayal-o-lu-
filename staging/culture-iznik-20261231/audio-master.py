import os,json,pathlib,subprocess,math,wave,re,hashlib
import numpy as np
from render import SR,SAMPLE_PER_FRAME
p=pathlib.Path('.');script=json.loads((p/'script.json').read_text());shots=json.loads((p/'shot-manifest.json').read_text())
assert len(shots)==len(script)+1
frames=sum(x['frames'] for x in shots);samples=frames*SAMPLE_PER_FRAME
def run(c,**kw):return subprocess.run(c,check=True,**kw)
def video_hash(path):
 return run(['ffmpeg','-v','error','-nostdin','-i',path,'-map','0:v','-c','copy','-f','hash','-hash','sha256','-'],capture_output=True,text=True).stdout.strip()
def measure(path):
 log=run(['ffmpeg','-nostdin','-v','info','-i',path,'-map','0:a','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
 summary=log[log.rfind('Summary:'):]
 lufs=float(re.search(r'I:\s*(-?[0-9.]+) LUFS',summary).group(1));peak=float(re.search(r'Peak:\s*(-?[0-9.]+) dBFS',summary).group(1))
 print('Master',path,lufs,peak,flush=True)
 return lufs,peak,summary
def limited(a, gain, cap):
 # 5ms lookahead/release envelope, both neighboring gain endpoints are constrained by each block peak.
 # No makeup-gain or undocumented limiter behavior: peak is mathematically bounded before encoding.
 x=a*gain;k=240;n=math.ceil(len(x)/k)
 padding=np.pad(x,(0,n*k-len(x)))
 peaks=np.max(np.abs(padding.reshape(n,k)),axis=1)
 near=np.maximum(peaks,np.maximum(np.r_[peaks[0],peaks[:-1]],np.r_[peaks[1:],peaks[-1]]))
 g=np.minimum(1.,cap/np.maximum(near,1e-9))
 for i in range(1,len(g)):g[i]=min(g[i],g[i-1]+.035)
 # both boundary gains remain <= that block's ceiling. 5ms ramp preserves speech instead of clipping individual samples.
 env=np.interp(np.arange(len(x)),np.arange(n+1)*k,np.r_[g,g[-1]])
 y=x*env
 assert np.max(np.abs(y))<=cap+1e-5
 return y
def build_wav(cap,targetdb):
 target=10**(targetdb/20)
 rows=[]
 with wave.open('narration-stereo.wav','wb') as f:
  f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR)
  for s,shot in zip(script,shots):
   with wave.open('wav/'+s['name']+'.wav','rb') as src:
    assert src.getframerate()==SR and src.getnchannels()==1 and src.getsampwidth()==2
    a=np.frombuffer(src.readframes(src.getnframes()),'<i2').astype(np.float64)/32768
   assert math.ceil((len(a)+int(.32*SR))/SAMPLE_PER_FRAME)==shot['frames']
   rms=np.sqrt(np.mean(a*a));assert .008<rms
   # Find gain which brings passage close to target RMS while respecting real peak ceiling.
   lo=0.;hi=min(30.,max(2.,target/rms*5.))
   for j in range(14):
    gain=(lo+hi)/2;y=limited(a,gain,cap);r=np.sqrt(np.mean(y*y))
    if r<target:lo=gain
    else:hi=gain
   y=limited(a,(lo+hi)/2,cap)
   r=np.sqrt(np.mean(y*y));peak=np.max(np.abs(y))
   rows.append({'id':s['name'],'rmsDb':round(20*np.log10(r),2),'peakDb':round(20*np.log10(peak),2)})
   out=np.zeros(shot['frames']*SAMPLE_PER_FRAME,np.int16);out[:len(y)]=(y*32767).astype(np.int16)
   f.writeframes(np.repeat(out[:,None],2,axis=1).astype('<i2').tobytes())
  f.writeframes(np.zeros((shots[-1]['frames']*SAMPLE_PER_FRAME,2),dtype='<i2').tobytes())
 (p/'master-segment-levels.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
 assert max(i['peakDb'] for i in rows)<=20*np.log10(cap)+.02
 print('Bounded PCM peak',max(i['peakDb'] for i in rows),'passages',len(rows),flush=True)
before=video_hash('original.mp4')
# Explicitly bounded PCM from fresh deterministic voice. No automatic makeup gain or downstream loudness filter.
for cap,targetdb in [(.38,-18.0),(.31,-18.0),(.24,-18.0),(.20,-18.5)]:
 build_wav(cap,targetdb)
 run(['ffmpeg','-nostdin','-v','error','-y','-i','original.mp4','-i','narration-stereo.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-ac','2','-ar','48000','-movflags','+faststart','master.mp4'])
 lufs,peak,summary=measure('master.mp4')
 if -21<lufs<-12 and peak<=-1.0:break
else:raise RuntimeError('No safe calibrated true-peak master')
after=video_hash('master.mp4');assert after==before,(before,after)
os.replace('master.mp4','programme.mp4')
(p/'audio-master.json').write_text(json.dumps({'integratedLufs':lufs,'truePeakDbfs':peak,'videoPacketSha256':after,'originalVideoPacketSha256':before,'videoUnchanged':True,'pcmCap':cap,'audioSource':'Fresh deterministic offline EMA render; 5ms lookahead bounded PCM gain envelope and explicit passage RMS matching; one final 160kbps stereo AAC encoding','sourceCommit':'88ba90853630624bb9124e06f7c4b3bd773c6c9c'},ensure_ascii=False,indent=2))
print('AUDIO_MASTER_PASS',lufs,peak,after,flush=True)
