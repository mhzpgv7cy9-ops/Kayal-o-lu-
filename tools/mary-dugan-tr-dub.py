# Copyright: KayaliCast workflow; synthetic Turkish voices, no external music.
import os, sys, json, re, pathlib, subprocess, hashlib, math, textwrap
import numpy as np
import torch
from scipy.signal import resample_poly, correlate
from huggingface_hub import snapshot_download
from faster_whisper import WhisperModel
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM
torch.set_num_threads(4)
MODELS=pathlib.Path(snapshot_download('oddadmix/tiny-voca-turkish',allow_patterns=['tiny-voca-turkish.pt','code/tiny_voca/**','README.md','LICENSE*']))
sys.path.insert(0,str(MODELS/'code'))
from tiny_voca.infer import load_model, speak_text
tts=load_model(str(MODELS/'tiny-voca-turkish.pt'))
SR=24000
def run(*args): subprocess.run(list(args),check=True)
def pcm(path,rate,start=0,duration=None):
    cmd=['ffmpeg','-v','error','-ss',str(start),'-i',str(path)]
    if duration is not None: cmd+=['-t',str(duration)]
    cmd+=['-map','0:a:0','-ac','1','-ar',str(rate),'-f','f32le','pipe:1']
    return np.frombuffer(subprocess.check_output(cmd),dtype='<f4').copy()
def stamp(s):
    ms=max(0,round(s*1000));h,ms=divmod(ms,3600000);m,ms=divmod(ms,60000);sec,ms=divmod(ms,1000)
    return f'{h:02}:{m:02}:{sec:02},{ms:03}'
def seconds(s):
    hh,m,rest=s.split(':');ss,ms=rest.split(',');return int(hh)*3600+int(m)*60+int(ss)+int(ms)/1000
def read_srt(path):
    out=[]
    for block in re.split(r'\n\s*\n',path.read_text(encoding='utf-8-sig').strip()):
        lines=block.splitlines()
        if len(lines)<3: continue
        a,b=lines[1].split(' --> ')
        out.append(dict(start=seconds(a),end=seconds(b),tr=' '.join(lines[2:])))
    return out
def write_srt(path,rows):
    path.write_text('\n\n'.join(f"{i+1}\n{stamp(z['start'])} --> {stamp(z['end'])}\n"+'\n'.join(textwrap.wrap(z['tr'],64)) for i,z in enumerate(rows))+'\n',encoding='utf-8')
def voice_type(samples):
    # A conservative vocal pitch heuristic, not reliable character identification.
    x=resample_poly(samples,1,2)
    votes=[]
    for a in range(0,max(0,len(x)-480),240):
        y=x[a:a+480];y=y-np.mean(y)
        if np.sqrt(np.mean(y*y))<0.009: continue
        y=y*np.hanning(len(y))
        c=correlate(y,y,mode='full',method='fft')[len(y)-1:]
        lo,hi=30,172
        if len(c)<=hi or c[0]<=0: continue
        peak=lo+int(np.argmax(c[lo:hi]))
        if c[peak]/c[0]>.28:votes.append(12000/peak)
    return 'tr_female' if len(votes)>=4 and float(np.median(votes))>=170 else 'tr_male'
def speed_fit(audio,available):
    # Time compression keeps pitch; no words deliberately truncated.
    factor=max(1,len(audio)/(SR*available))
    if factor<=1.015: return audio
    factors=[]
    while factor>2:
        factors.append(2.0);factor/=2
    factors.append(factor)
    af=','.join('atempo='+str(x) for x in factors)
    result=subprocess.check_output(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','pipe:0','-af',af,'-f','f32le','pipe:1'],input=audio.astype('<f4').tobytes())
    return np.frombuffer(result,dtype='<f4').copy()
def dub(original,rows,duration,outwav):
    import soundfile as sf
    n=round(duration*SR)
    orig=np.zeros(n,dtype=np.float32);orig[:min(n,len(original))]=original[:n]
    spoken=np.zeros_like(orig);gain=np.ones_like(orig)
    stats={'male':0,'female':0,'fast':0,'empty':0}
    rows=sorted(rows,key=lambda r:r['start'])
    for i,z in enumerate(rows):
        if z['start']>=duration or z['end']<=z['start']: continue
        start=max(0,z['start'])
        next_start=rows[i+1]['start'] if i+1<len(rows) else duration
        limit=min(duration,max(start+.25,min(next_start-.02,z['end']+.25)))
        available=max(.25,limit-start)
        begin=int(start*SR);stop=min(n,int(limit*SR))
        if stop-begin < SR*.2: continue
        voice=voice_type(orig[begin:min(n,int(z['end']*SR))])
        text=' '.join(z['tr'].strip().split())
        if not text: stats['empty']+=1;continue
        wav,_=speak_text(tts,text,voice)
        x=np.asarray(wav.detach().cpu().numpy() if hasattr(wav,'detach') else wav,dtype=np.float32).reshape(-1)
        if len(x)<SR*.1 or not np.isfinite(x).all(): raise RuntimeError('Invalid TTS audio')
        if len(x)>available*SR*1.35: stats['fast']+=1
        x=speed_fit(x,available)
        if len(x)>stop-begin:
            x=speed_fit(x,(stop-begin)/SR*.96)
        if len(x)>stop-begin+SR*.08: raise RuntimeError('Cannot fit cue without truncation')
        # Preserve tail by letting any encoder rounding use nearby available silence.
        end=min(n,begin+len(x)); x=x[:end-begin]
        rms=max(.001,float(np.sqrt(np.mean(x*x))))
        x=x*min(9.0,.15/rms)
        x=np.tanh(x)*.9
        fade=min(240,len(x)//3)
        if fade:
            x[:fade]*=np.linspace(0,1,fade)
            x[-fade:]*=np.linspace(1,0,fade)
        spoken[begin:end]+=x
        # Duck original dialogue; preserve ambience between cues.
        gstart=max(0,begin-2400);gend=min(n,max(end,int(z['end']*SR))+3600)
        if begin>gstart:gain[gstart:begin]=np.minimum(gain[gstart:begin],np.linspace(1,.10,begin-gstart))
        body_end=min(gend,max(end,int(z['end']*SR)))
        gain[begin:body_end]=np.minimum(gain[begin:body_end],.10)
        if gend>body_end:gain[body_end:gend]=np.minimum(gain[body_end:gend],np.linspace(.10,1,gend-body_end))
        stats['female' if voice=='tr_female' else 'male']+=1
    assert stats['male']+stats['female']>=4,stats
    mix=np.clip(orig*gain+spoken,-.94,.94)
    sf.write(str(outwav),mix,SR,subtype='PCM_16')
    return stats
def encode(source,out,rows,start,duration,burn):
    orig=pcm(source,SR,start,duration);wav=out.with_suffix('.mix.wav')
    stats=dub(orig,rows,duration,wav)
    srt=out.with_suffix('.tr.srt');write_srt(srt,rows)
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(start),'-i',str(source),'-i',str(wav),'-t',str(duration),'-map','0:v:0','-map','1:a:0']
    if burn:
        cmd+=['-vf',f"subtitles={srt.resolve()}:force_style='FontName=DejaVu Sans,FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=3,Outline=2,Shadow=0,Alignment=2,MarginV=40,MarginL=30,MarginR=30'",'-c:v','libx264','-preset','fast','-crf','25','-maxrate','600k','-bufsize','1200k','-pix_fmt','yuv420p']
    else: cmd+=['-c:v','copy']
    cmd+=['-af','loudnorm=I=-16:TP=-1.5:LRA=8','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','-movflags','+faststart',str(out)]
    run(*cmd)
    run('ffmpeg','-v','error','-xerror','-i',str(out),'-f','null','-')
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(out)]))
    assert abs(float(info['format']['duration'])-duration)<1.5
    assert out.stat().st_size<90000000
    wav.unlink()
    return {**stats,'durationSeconds':round(duration),'bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'file':out.name}
def preview(src,out):
    start=120;duration=180
    whisper=WhisperModel('small.en',device='cpu',compute_type='int8',cpu_threads=4,num_workers=1)
    segments,_=whisper.transcribe(pcm(src,16000,start,duration),language='en',beam_size=5,vad_filter=True,condition_on_previous_text=False,temperature=0.0)
    rows=[]
    for s in segments:
        if s.no_speech_prob>.8 or s.avg_logprob<-1.3 or not s.text.strip(): continue
        if s.start>=duration: continue
        rows.append(dict(start=s.start,end=min(duration,s.end),en=' '.join(s.text.split())))
    assert len(rows)>=8
    name='Helsinki-NLP/opus-tatoeba-en-tr';tok=AutoTokenizer.from_pretrained(name);model=AutoModelForSeq2SeqLM.from_pretrained(name).eval()
    for i in range(0,len(rows),16):
        batch=rows[i:i+16];inputs=tok([x['en'] for x in batch],return_tensors='pt',padding=True,truncation=True,max_length=256)
        with torch.inference_mode():pred=model.generate(**inputs,max_new_tokens=180,num_beams=4)
        for x,tr in zip(batch,tok.batch_decode(pred,skip_special_tokens=True)):
            x['tr']=' '.join(tr.split())
    result=encode(src,out,rows,start,duration,True)
    out.with_suffix('.dialogue.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
    return result
def full(srcdir,subdir,outdir):
    manifest=json.loads((srcdir/'manifest.json').read_text());res=[]
    assert len(manifest)==8
    for item in manifest:
        src=srcdir/item['file'];assert hashlib.sha256(src.read_bytes()).hexdigest()==item['sha256']
        sub=subdir/item['file'];srt=sub.with_suffix('.tr.srt')
        assert sub.is_file() and srt.is_file()
        rows=read_srt(srt);assert len(rows)>=20
        # Use the already-subtitled image, and the original audio for ducking.
        result=encode(sub,outdir/item['file'],rows,0,item['durationSeconds'],False)
        result['originalId']=item['sha256'];res.append(result);print(result,flush=True)
    assert len(res)==8;return res
if __name__=='__main__':
    action=sys.argv[1]
    if action=='preview':
        out=pathlib.Path(sys.argv[3]);out.parent.mkdir(parents=True,exist_ok=True)
        result=preview(pathlib.Path(sys.argv[2]),out)
        out.with_suffix('.json').write_text(json.dumps(result,indent=2))
    elif action=='full':
        dest=pathlib.Path(sys.argv[4]);dest.mkdir(parents=True,exist_ok=True)
        res=full(pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3]),dest)
        (dest/'manifest.json').write_text(json.dumps(res,indent=2))
    else: raise ValueError('Unknown mode')
