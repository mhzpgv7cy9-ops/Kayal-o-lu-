"""Full-sentence Turkish EMA + only explicitly labelled English spans read in English.
Spoken words stay separate from published captions. Does not change feed or publication.
"""
import base64,hashlib,json,os,re,subprocess,sys,wave,math
from pathlib import Path
import numpy as np
BASE=Path(__file__).parent.resolve();RATE=48000
EDGE='.,!?;:"“”‘’()[]{}%'
# Only editors designate English spans. Never classify Turkish names heuristically.
# Use {"text":"NBA","spoken":"N B A"} when English orthography needs an override.
def clean(word):return word.strip(EDGE).casefold()
def neutral_openers(text):
    # Only replace a greeting used as an opening sentence, not news quotations or times.
    text=re.sub(r'^\s*(?:iyi sabahlar|günaydın|iyi günler|iyi akşamlar|iyi geceler)(?:[\s,]+(?:sayın\s+|değerli\s+|sevgili\s+)?(?:seyirciler|izleyiciler|dinleyiciler))?[\s,!.]*', 'Kayalıoğluspor TV spor gündemine hoş geldiniz. ', text,flags=re.I)
    return text.strip()
def spans_for(text,words,frontend,english):
    tokens=[clean(w.text) for w in words]
    ranges=[];used=set()
    for item in english:
        target=item if isinstance(item,str) else item['text'];spoken=target if isinstance(item,str) else item.get('spoken',target)
        if not target.strip() or len(target)>160 or len(spoken)>200:raise ValueError('invalid English cue')
        want=[clean(w) for w in frontend(target).split()];n=len(want)
        matches=[i for i in range(len(tokens)-n+1) if tokens[i:i+n]==want]
        if not matches:raise ValueError(f'English target not aligned: {target!r}. Keep foreign phrases as independent words (no attached Turkish suffix); use editorial cue.')
        for i in matches:
            indexes=set(range(i,i+n))
            if used & indexes:raise ValueError(f'Overlapping English targets: {target!r}')
            used|=indexes
            a=round(words[i].start*RATE);b=round(words[i+n-1].end*RATE)
            if a<0 or b<=a:raise ValueError('bad EMA word alignment')
            ranges.append((a,b,target,spoken))
    return sorted(ranges)
def trim_native(pcm,rate):
    x=np.frombuffer(base64.b64decode(pcm),dtype='<i2').astype(np.float32)/32768
    # Detect speech envelope in 5 ms slabs, omit TTS padding but preserve plosives.
    step=max(1,round(rate*.005));env=np.array([np.sqrt(np.mean(x[i:i+step]**2)) for i in range(0,len(x),step)])
    active=np.flatnonzero(env>max(float(np.max(env))*.025,.0015))
    if len(active):x=x[max(0,active[0]*step-round(rate*.025)):min(len(x),(active[-1]+1)*step+round(rate*.028))]
    p=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(rate),'-ac','1','-i','pipe:0','-ar',str(RATE),'-ac','1','-f','f32le','pipe:1'],input=x.astype('<f4').tobytes(),capture_output=True,check=True,timeout=15)
    return np.frombuffer(p.stdout,dtype='<f4').copy()
def match_loudness(x,reference):
    def rms(y):
        if len(y)==0:return .04
        a=np.abs(y);active=y[a>max(float(np.max(a))*.06,.004)]
        return float(np.sqrt(np.mean(active**2))) if len(active) else .04
    gain=np.clip(rms(reference)/max(rms(x),1e-5),.35,3.0)
    x=x*gain;peak=float(np.max(np.abs(x)))
    if peak>.94:x=x*(.94/peak)
    return x.astype(np.float32)
def crossfade(a,b,ms=6):
    n=min(int(RATE*ms/1000),len(a)//2,len(b)//2)
    if n<1:return np.concatenate([a,b])
    w=np.linspace(0,1,n,dtype=np.float32)
    return np.concatenate([a[:-n],a[-n:]*(1-w)+b[:n]*w,b[n:]])
def load_ema(weights):
    os.environ.setdefault('OMP_NUM_THREADS','2')
    import torch
    from ema_lightning import EMA
    from ema_lightning.model import load_acoustic
    from ema_lightning.decoder import load_decoder
    from ema_lightning.frontend import Frontend
    torch.set_num_threads(2)
    for name,sha in {'ema.pt':'95aec03dafbe0e1d69bca774ab597c779464729a14bc99bfcb52480090c7dfe6','decoder.pt':'9595819b173f411340f63d11332695121a97f8bf1f6d8b6fef0b21cf99c7ad67'}.items():
        assert hashlib.sha256((weights/name).read_bytes()).hexdigest()==sha
    d=torch.device('cpu');m=load_acoustic(str(weights/'ema.pt'),d);dec=load_decoder(str(weights/'decoder.pt'),d);fe=Frontend(m.vocab)
    tts=EMA._from_parts(m,dec,fe,d);tts._batch_size=1
    return tts,fe
def render_mixed(tts,fe,text,english,seed):
    speech=tts.say(text,speed=.94,seed=seed,sample_rate=RATE)
    a=np.asarray(speech.audio,dtype=np.float32)
    if not english:return a,[]
    ranges=spans_for(text,speech.words,fe,english)
    p=subprocess.run([str(BASE/'venv/bin/python'),str(BASE/'piper_batch.py')],input=json.dumps([i[3] for i in ranges],ensure_ascii=False),encoding='utf-8',capture_output=True,check=True,timeout=120,env={**os.environ,'OMP_NUM_THREADS':'2','PYTHONDONTWRITEBYTECODE':'1'})
    clips=json.loads(p.stdout);assert len(clips)==len(ranges)
    out=np.empty(0,dtype=np.float32);start=0;dbg=[]
    for (lo,hi,target,spoken),native in zip(ranges,clips):
        lo=min(lo,len(a));hi=min(hi,len(a));assert lo>=start and hi>lo
        raw=trim_native(native['pcm'],native['sample_rate'])
        if len(raw)<RATE*.035:raise ValueError('English cue empty')
        clip=match_loudness(raw,a[lo:hi])
        out=crossfade(out,a[start:lo]);out=crossfade(out,clip);start=hi
        dbg.append({'target':target,'native_spoken':spoken,'old_seconds':round((hi-lo)/RATE,3),'english_seconds':round(len(clip)/RATE,3),'phonemes':native['phonemes']})
    out=crossfade(out,a[start:]);return out,dbg
def save(path,a):
    assert np.isfinite(a).all() and 0.1<len(a)/RATE<180
    with wave.open(str(path),'wb') as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(RATE);w.writeframes((np.clip(a,-.999,.999)*32767).astype('<i2').tobytes())
def main():
    import argparse
    p=argparse.ArgumentParser();p.add_argument('--weights',type=Path,required=True);p.add_argument('--feed',type=Path,required=True);p.add_argument('--out',type=Path,required=True);args=p.parse_args()
    feed=json.loads(args.feed.read_text());tts,fe=load_ema(args.weights);args.out.mkdir(parents=True,exist_ok=True)
    for i,h in enumerate(feed['headlines']):
        text=neutral_openers(h['narration'])
        a,dbg=render_mixed(tts,fe,text,h.get('english_spans',[]),18+i)
        tmp=args.out/f'news-{i}.new.wav';save(tmp,a);tmp.replace(args.out/f'news-{i}.wav')
        print(json.dumps({'story':i,'duration':round(len(a)/RATE,3),'english':dbg},ensure_ascii=False),flush=True)
if __name__=='__main__':main()
