"""Offline, single female Turkish EMA Lightning voice, pinned checkpoints, no external speech API."""
import argparse,json,hashlib,os,time,wave,re
from pathlib import Path
BASE=Path(__file__).resolve().parent
WEIGHTS={'ema.pt':'95aec03dafbe0e1d69bca774ab597c779464729a14bc99bfcb52480090c7dfe6','decoder.pt':'9595819b173f411340f63d11332695121a97f8bf1f6d8b6fef0b21cf99c7ad67'}
def initialize():
 for n,d in WEIGHTS.items():assert hashlib.sha256((BASE/n).read_bytes()).hexdigest()==d,n
 import torch
 from ema_lightning import EMA
 from ema_lightning.model import load_acoustic
 from ema_lightning.decoder import load_decoder
 from ema_lightning.frontend import Frontend
 torch.set_num_threads(int(os.environ.get('EMA_THREADS','2')))
 d=torch.device('cpu');model=load_acoustic(str(BASE/'ema.pt'),d);dec=load_decoder(str(BASE/'decoder.pt'),d);fe=Frontend(model.vocab)
 tts=EMA._from_parts(model,dec,fe,d);tts._batch_size=1;return tts,fe
def render(tts,fe,text,out,seed,speed):
 import numpy as np
 # Written sentence punctuation only supplies prosody. No punctuation words,
 # digits or decorative signs are inserted by this normalizer.
 text=text.strip()
 norm=fe(text)
 bad=re.findall(r'\b(?:nokta|virgül|parantez|tırnak|iki nokta)\b',norm,re.I)
 if bad:raise ValueError('Literal punctuation words in normalized speech: '+repr(bad))
 t=time.monotonic();speech=tts.say(text,speed=speed,seed=seed,sample_rate=48000);a=np.asarray(speech.audio,dtype=np.float32)
 assert np.isfinite(a).all() and len(a)>2000
 out.parent.mkdir(parents=True,exist_ok=True);tmp=out.with_suffix('.new.wav')
 with wave.open(str(tmp),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes((np.clip(a,-.999,.999)*32767).astype('<i2').tobytes())
 tmp.replace(out)
 print(json.dumps({'file':str(out),'seconds':round(len(a)/48000,3),'render_seconds':round(time.monotonic()-t,3),'source_text':text,'normalized':norm,'voice':'EMA single female synthetic, offline one pass','seed':seed,'speed':speed,'sha256':hashlib.sha256(out.read_bytes()).hexdigest()},ensure_ascii=False),flush=True)
def main():
 p=argparse.ArgumentParser();p.add_argument('--feed',type=Path);p.add_argument('--texts',type=Path,nargs='+');p.add_argument('--out',type=Path,required=True);p.add_argument('--speed',type=float,default=.96);p.add_argument('--seed',type=int,default=18);p.add_argument('--skip-existing',action='store_true');p.add_argument('--raw',action='store_true');a=p.parse_args();assert bool(a.feed)!=bool(a.texts)
 if a.feed:
  j=json.loads(a.feed.read_text());stories=j['headlines'] if isinstance(j,dict) else j
 else:stories=[{'name':t.stem,'narration':t.read_text()} for t in a.texts]
 tts,fe=initialize()
 for i,h in enumerate(stories):
  if isinstance(h,str):h={'narration':h}
  name=h.get('name',f'speech-{i:02}');assert re.fullmatch('[A-Za-z0-9_.-]+',name),name
  out=a.out/(name+'.wav')
  if a.skip_existing and out.exists():continue
  render(tts,fe,h['narration'],out,a.seed+i,a.speed)
if __name__=='__main__':main()
