"""Free local mixed-language news: native English Kokoro prosody + OpenVoice V2 conversion
to the existing synthetic EMA female voice. Turkish EMA speech is kept whole except
explicit foreign spans. No real-person cloning. No external service, telemetry disabled.
OpenVoice MIT: https://github.com/myshell-ai/OpenVoice
Weights MIT: https://huggingface.co/myshell-ai/OpenVoiceV2/tree/fd981100305a0e4291f93a9ad169c6d9f7bed54a
Kokoro English source Apache-2.0: https://huggingface.co/hexgrad/Kokoro-82M
EMA: Apache-2.0 https://huggingface.co/canberkkkkkk/ema-lightning
"""
import argparse,sys,time,json,hashlib,wave,os,types
from pathlib import Path
import numpy as np
import soundfile as sf
import torch
from scipy.signal import resample_poly
# The acoustic model is used directly; no automatic G2P pipeline or network download.
# Load the package's model module without optional pipeline initializers.
EXTRA=Path(__file__).resolve().parent/'pure-extra'
sys.path.insert(0,str(EXTRA))
pkg=types.ModuleType('kokoro');pkg.__path__=[str(EXTRA/'kokoro')];sys.modules['kokoro']=pkg
from kokoro.model import KModel
from mixed_tts import load_ema,spans_for,crossfade,match_loudness,save,neutral_openers
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'openvoice-v2/code'))
from openvoice.models import SynthesizerTrn
from openvoice.mel_processing import spectrogram_torch
SR=22050; OUT_SR=48000
torch.set_num_threads(3)
def log(j):print(json.dumps(j,ensure_ascii=False),flush=True)
def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def resample(a,fr,to):
    from math import gcd
    g=gcd(fr,to);return resample_poly(a,to//g,fr//g).astype(np.float32) if fr!=to else a
def load_wave(path):
    a,s=sf.read(path,dtype='float32');return resample(a.mean(axis=1) if a.ndim==2 else a,s,SR)
def trim(a,sr=OUT_SR,minimum=.0015):
    step=max(1,round(sr*.005));env=np.array([np.sqrt(np.mean(a[i:i+step]**2)) for i in range(0,len(a),step)])
    active=np.flatnonzero(env>max(float(np.max(env))*.025,minimum))
    if not len(active):raise ValueError('empty speech')
    return a[max(0,active[0]*step-round(sr*.024)):min(len(a),(active[-1]+1)*step+round(sr*.028))]
class Converter:
    def __init__(self,ref):
        t=time.monotonic(); cfg=json.loads((ROOT/'openvoice-v2/config.json').read_text());h=cfg['data'];self.h=h
        ckpt=ROOT/'openvoice-v2/checkpoint.pth'
        assert sha(ckpt)=='9652c27e92b6b2a91632590ac9962ef7ae2b712e5c5b7f4c34ec55ee2b37ab9e'
        self.model=SynthesizerTrn(0,h['filter_length']//2+1,n_speakers=h['n_speakers'],**cfg['model']).eval()
        state=torch.load(ckpt,map_location='cpu',weights_only=True)
        missing,extra=self.model.load_state_dict(state['model'],strict=False)
        assert not missing and not extra,(missing,extra)
        assert sha(ROOT/'kokoro/kokoro-v1_0.pth')=='496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4'
        assert sha(ROOT/'kokoro/config.json')=='5abb01e2403b072bf03d04fde160443e209d7a0dad49a423be15196b9b43c17f'
        assert sha(ROOT/'kokoro/voices/af_heart.pt')=='0ab5709b8ffab19bfd849cd11d98f75b60af7733253ad0d67b12382a102cb4ff'
        self.kokoro=KModel(repo_id='hexgrad/Kokoro-82M',config=str(ROOT/'kokoro/config.json'),model=str(ROOT/'kokoro/kokoro-v1_0.pth')).to('cpu').eval()
        self.style=torch.load(ROOT/'kokoro/voices/af_heart.pt',map_location='cpu',weights_only=True)
        self.tgt=self.embedding(load_wave(ref))
        self.src=self.embedding(self.native('calibration')[0])
        self.tgt_sha=hashlib.sha256(self.tgt.detach().numpy().tobytes()).hexdigest()
        log({'loaded':round(time.monotonic()-t,2),'target_vector':self.tgt_sha,'shape':list(self.tgt.shape),'reference_sha':sha(ref)})
    def native(self,text):
        # Explicit native-English IPA cues. Kokoro's published vocabulary uses
        # uppercase diphthong symbols A=eɪ, I=aɪ, O=oʊ, W=aʊ and affricates ʧ,ʤ.
        pronunciations={
            "calibration":"spˈɔɹts nˈuz ænd ənˈæləsəs. ðə mˈæʧ wɪl bi plˈAd nˈɛkst wˈikˌɛnd. wˈi bɹˈɪŋ ju ðə lˈAtəst nˈuz fɹəm əɹˈWnd ðə wˈɜɹld.",
            "N B A":"ˌɛn bˌi ˈA",
            "Indiana Pacers":"ˌɪndiˈænə pˈAsɚz",
            "Los Angeles Clippers":"lˌɔs ˈænʤələs klˈɪpɚz",
            "Premier League":"pɹəmˈɪɹ lˈiɡ",
            "Fulham":"fˈʊləm",
            "Arsenal":"ˈɑɹsənəl",
            "Manchester United":"mˈænʧɛstɚ junˈItɪd",
            "Sunderland":"sˈʌndɚlənd",
            "Aston Villa":"ˈæstən vˈɪlə",
            "Liverpool":"lˈɪvɚpˌul",
            "Ipswich Town":"ˈɪpswɪʧ tˈWn",
            "Chelsea":"ʧˈɛlsi",
            "Atlanta Hawks":"ətlˈæntə hˈɔks",
            "Chicago Bulls":"ʃɪkˈɑɡO bˈʊlz",
            "Nickeel Alexander Walker":"nɪkˈil ˌælɪɡzˈændɚ wˈɔkɚ",
            "Dyson Daniels":"dˈIsən dˈænjəlz",
        }
        ps=pronunciations[text]
        assert all(i in self.kokoro.vocab for i in ps),[i for i in ps if i not in self.kokoro.vocab]
        with torch.inference_mode():
            wav=self.kokoro(ps,self.style[len(ps)-1],speed=.96).detach().numpy().astype(np.float32)
        assert len(wav)>0
        return resample(wav,24000,SR),ps
    def spec(self,x):return spectrogram_torch(torch.from_numpy(x)[None,:],self.h['filter_length'],SR,self.h['hop_length'],self.h['win_length'],center=False)
    def embedding(self,x):
        with torch.inference_mode():return self.model.ref_enc(self.spec(x).transpose(1,2)).unsqueeze(-1).detach()
    def convert(self,x):
        # Model receives exactly the same target synthetic-speaker embedding every time.
        # No external TTS endpoint, no watermark stripping; OpenVoice V2 raw conversion model.
        pad=round(SR*.075);x=np.pad(x,(pad,pad))
        with torch.inference_mode():
            spec=self.spec(x);lens=torch.LongTensor([spec.shape[-1]])
            audio=self.model.voice_conversion(spec,lens,sid_src=self.src,sid_tgt=self.tgt,tau=.3)[0][0,0].detach().numpy().astype(np.float32)
        assert np.isfinite(audio).all()
        return trim(resample(audio,SR,OUT_SR))
def render_story(tts,frontend,cv,h,seed,i,out):
    text=neutral_openers(h['narration']);s=tts.say(text,speed=.94,seed=seed,sample_rate=OUT_SR);raw=np.asarray(s.audio,dtype=np.float32)
    cues=spans_for(text,s.words,frontend,h.get('english_spans',[]));p=np.empty(0,dtype=np.float32);start=0;dbg=[]
    for lo,hi,target,spoken in cues:
        t=time.monotonic();src,ph=cv.native(spoken);converted=cv.convert(src)
        if len(converted)<OUT_SR*.09:raise ValueError('empty converted cue')
        lo=min(lo,len(raw));hi=min(hi,len(raw));assert lo>=start and hi>lo
        # Keep native pronunciation with original target audio; prevent extreme changes in pacing.
        if len(converted)/OUT_SR>max(3.5,(hi-lo)/OUT_SR*3.0):raise ValueError('implausible converted cue duration '+target)
        clip=match_loudness(converted,raw[lo:hi])
        p=crossfade(p,raw[start:lo]);p=crossfade(p,clip);start=hi
        sf.write(out/f'cue-{i}-{len(dbg):02d}-source.wav',src,SR);sf.write(out/f'cue-{i}-{len(dbg):02d}-converted.wav',clip,OUT_SR)
        d={'target':target,'spoken':spoken,'phonemes':ph,'old_seconds':round((hi-lo)/OUT_SR,3),'seconds':round(len(clip)/OUT_SR,3),'source_seconds':round(len(src)/SR,3),'runtime':round(time.monotonic()-t,2),'target_vector':cv.tgt_sha}
        dbg.append(d);log(d)
    p=crossfade(p,raw[start:]);save(out/f'news-{i}.wav',p);save(out/f'news-{i}-original-tr.wav',raw)
    log({'story':i,'duration':round(len(p)/OUT_SR,3),'cues':len(dbg),'sha256':sha(out/f'news-{i}.wav')})
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--ref',default=str(ROOT/'ref-female.wav'));ap.add_argument('--feed',type=Path);ap.add_argument('--outdir',type=Path,default=ROOT/'openvoice-demo');a=ap.parse_args();a.outdir.mkdir(parents=True,exist_ok=True)
    cv=Converter(a.ref)
    if a.feed:
        tts,fe=load_ema(ROOT);feed=json.loads(a.feed.read_text())
        for i,h in enumerate(feed['headlines']):render_story(tts,fe,cv,h,18+i,i,a.outdir)
    else:
        tts,fe=load_ema(ROOT);render_story(tts,fe,cv,{'narration':'Kayalıoğluspor TV spor gündemine hoş geldiniz. Basketbolda NBA gündeminde, Indiana Pacers ile Los Angeles Clippers karşı karşıya geldi. Premier League maçlarını da takip ediyoruz.','english_spans':[{'text':'NBA','spoken':'N B A'},'Indiana Pacers','Los Angeles Clippers','Premier League']},18,0,a.outdir)
