"""Fit original voiced turns to a real clock slot without omitted words or repetitive filler."""
from pathlib import Path
import concurrent.futures as cf,subprocess as sp,json,sys,os,wave,math
P=Path('local').resolve();root=P.parent
rows=json.loads((P/'dialogue.json').read_text())['headlines'];cfg=json.loads((P/'programme.json').read_text());target=int(cfg['target'])*30
rh=root/'Rhubarb-Lip-Sync-1.14.0-Linux/rhubarb'
env={**os.environ,'OPENCV_DIR':str(root/'opencv-fast'),'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1','MKL_NUM_THREADS':'1'}
def wavinfo(p):
 with wave.open(str(p)) as w:return w.getnframes(),w.getframerate()
raw=sum(n/r for n,r in [wavinfo(P/'voices'/f"{x['name']}.wav") for x in rows])
ratio=raw/(target/30-0.8)
assert .80<ratio<1.20,('speech pace outside safe range',raw,ratio)
print('VOICE_PACE',raw,target/30,ratio,flush=True)
def convert(x):
 n=x['name'];a=P/'adjusted'/f'{n}.wav'
 af=f"rubberband=pitch={cfg['pitch'][n[-1]]}:formant=shifted:transients=smooth:pitchq=quality,atempo={ratio:.7f},highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=7"
 sp.check_call(['ffmpeg','-v','error','-y','-i',str(P/'voices'/f'{n}.wav'),'-af',af,'-ar','48000','-ac','1','-c:a','pcm_s16le',str(a)])
with cf.ThreadPoolExecutor(max_workers=3) as ex:list(ex.map(convert,rows))
# Quantize all but the final turn; retime the final whole narration very slightly,
# then add <=1 second of natural tail padding. Never truncate the spoken ending.
used=sum(math.ceil(wavinfo(P/'adjusted'/f"{x['name']}.wav")[0]/1600) for x in rows[:-1])
remain=target-used;last=P/'adjusted'/f"{rows[-1]['name']}.wav";n,sr=wavinfo(last);seconds=n/sr;wanted=remain/30
assert wanted>0 and .90<seconds/wanted<1.10,('last turn pace',seconds,wanted)
if seconds>wanted-.25:
 speed=seconds/(wanted-.35);assert .90<speed<1.12
 tmp=last.with_suffix('.retime.wav')
 sp.check_call(['ffmpeg','-v','error','-y','-i',str(last),'-af',f'atempo={speed:.8f}','-ar','48000','-ac','1','-c:a','pcm_s16le',str(tmp)])
 tmp.replace(last)
n,sr=wavinfo(last);assert sr==48000 and 0<=remain*1600-n<=96000,(n,remain)
with wave.open(str(last)) as w:frames=w.readframes(n)
with wave.open(str(last),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes(frames+b'\0\0'*(remain*1600-n))
def render(x):
 n=x['name'];a=P/'adjusted'/f'{n}.wav';c=P/'cues'/f'{n}.wav'
 sp.check_call(['ffmpeg','-v','error','-y','-i',str(a),'-ar','16000','-ac','1','-c:a','pcm_s16le',str(c)])
 sp.check_call([str(rh),'--threads','1','-q','-r','phonetic','-f','json','-o',str(c.with_suffix('.json')),str(c)])
 sp.check_call([sys.executable,str(P/'render_duo.py'),'--stem',n],env=env)
with cf.ThreadPoolExecutor(max_workers=3) as ex:list(ex.map(render,rows))
sp.check_call([sys.executable,str(P/'assemble.py')],env=env)
