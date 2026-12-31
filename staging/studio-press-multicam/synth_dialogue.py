import torch,numpy as np,soundfile as sf, json, pathlib, hashlib, sys
from yazgi_tts import YazgiTTS,RATE
torch.set_num_threads(4)
p=pathlib.Path(__file__).resolve().parent
voice=YazgiTTS(root=p/'model',device='cpu',pronunciations={"Barcelona":"Barselona","NBA":"en bi ey","TFF":"te fe fe"})
data=json.loads((p/'voice_dialogue.json').read_text())
for i,turn in enumerate(data):
 out=p/f'turn-{i:02d}.wav'
 if out.exists():continue
 a=np.asarray(voice.say(turn['text'],voice=turn['voice'],seed=187+i,temperature=.68,pred_temperature=.25),np.float32)
 # Silence near the waveform boundaries removed; measured turn pauses applied during assembly.
 assert a.size and np.all(np.isfinite(a))
 a=a.reshape(-1)
 nz=np.where(np.abs(a)>0.006)[0]
 if len(nz):
  a=a[max(0,nz[0]-int(.06*RATE)):min(len(a),nz[-1]+int(.09*RATE))]
 sf.write(out,a,RATE,subtype='PCM_16')
 print(json.dumps({'turn':i,'voice':turn['voice'],'seconds':round(len(a)/RATE,3),'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'text':turn['text']},ensure_ascii=False),flush=True)
