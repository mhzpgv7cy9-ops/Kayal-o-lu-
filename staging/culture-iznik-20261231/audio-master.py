import os,json,pathlib,subprocess,math,wave,re,hashlib
import numpy as np
from render import voice,SR,SAMPLE_PER_FRAME
p=pathlib.Path('.')
script=json.loads((p/'script.json').read_text());shots=json.loads((p/'shot-manifest.json').read_text())
assert len(shots)==len(script)+1
frames=sum(x['frames'] for x in shots);samples=frames*SAMPLE_PER_FRAME
with wave.open('narration-stereo.wav','wb') as f:
 f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR)
 for s,shot in zip(script,shots):
  mono,n,stats=voice('wav/'+s['name']+'.wav');assert n==shot['frames'],(s['name'],n,shot['frames'])
  f.writeframes(np.repeat(mono[:,None],2,axis=1).astype('<i2').tobytes())
 f.writeframes(np.zeros((shots[-1]['frames']*SAMPLE_PER_FRAME,2),dtype='<i2').tobytes())
def run(c,**kw):return subprocess.run(c,check=True,**kw)
def video_hash(path):
 return run(['ffmpeg','-v','error','-nostdin','-i',path,'-map','0:v','-c','copy','-f','hash','-hash','sha256','-'],capture_output=True,text=True).stdout.strip()
def measure(path):
 log=run(['ffmpeg','-nostdin','-v','info','-i',path,'-map','0:a','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
 summary=log[log.rfind('Summary:'):]
 lufs=float(re.search(r'I:\s*(-?[0-9.]+) LUFS',summary).group(1));peak=float(re.search(r'Peak:\s*(-?[0-9.]+) dBFS',summary).group(1))
 print('Master',path,lufs,peak,flush=True)
 return lufs,peak,summary
before=video_hash('original.mp4')
# Mild compression plus stereo-domain loudness and oversampled safety limiter. AAC is encoded only once from original synthetic voice, not transcoded from the earlier AAC.
for limit in [.65,.56,.48]:
 af=f'acompressor=threshold=.13:ratio=2:attack=10:release=100:makeup=1.2, loudnorm=I=-16:TP=-3.5:LRA=7:linear=false,aresample=192000,alimiter=limit={limit}:attack=5:release=50:level=false:latency=true,aresample=48000,apad,atrim=end_sample={samples}'.replace(' ','')
 run(['ffmpeg','-nostdin','-v','error','-y','-i','original.mp4','-i','narration-stereo.wav','-map','0:v','-map','1:a','-c:v','copy','-af',af,'-c:a','aac','-b:a','128k','-ac','2','-ar','48000','-movflags','+faststart','master.mp4'])
 lufs,peak,summary=measure('master.mp4')
 if -20<lufs<-12 and peak<=-1.0: break
else:raise RuntimeError('No safe calibrated true-peak master')
after=video_hash('master.mp4');assert after==before,(before,after)
os.replace('master.mp4','programme.mp4')
(p/'audio-master.json').write_text(json.dumps({'integratedLufs':lufs,'truePeakDbfs':peak,'videoPacketSha256':after,'originalVideoPacketSha256':before,'videoUnchanged':True,'audioSource':'Fresh deterministic offline EMA render; stereo-domain compression and true-peak limiter, single final AAC encoding','sourceCommit':'88ba90853630624bb9124e06f7c4b3bd773c6c9c'},ensure_ascii=False,indent=2))
print('AUDIO_MASTER_PASS',lufs,peak,after,flush=True)
