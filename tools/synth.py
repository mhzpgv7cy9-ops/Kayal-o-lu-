import hashlib,json,os
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS","2")
import torch
from ema_lightning import EMA
from ema_lightning.model import load_acoustic
from ema_lightning.decoder import load_decoder
from ema_lightning.frontend import Frontend
torch.set_num_threads(2)
expected={'ema.pt':'95aec03dafbe0e1d69bca774ab597c779464729a14bc99bfcb52480090c7dfe6','decoder.pt':'9595819b173f411340f63d11332695121a97f8bf1f6d8b6fef0b21cf99c7ad67'}
for path,sha in expected.items():
 assert hashlib.sha256(Path(path).read_bytes()).hexdigest()==sha
device=torch.device('cpu')
model=load_acoustic('ema.pt',device);decoder=load_decoder('decoder.pt',device)
tts=EMA._from_parts(model,decoder,Frontend(model.vocab),device);tts._batch_size=1
for i,h in enumerate(json.loads(Path('feed.json').read_text())['headlines']):
 body=h['body'];tmp=Path(f'news-{i}.new.wav');out=Path(f'news-{i}.wav')
 speech=tts.say(body,speed=.94,seed=18+i,path=str(tmp))
 assert 1<speech.duration<50
 tmp.replace(out);print(i,round(speech.duration,2),flush=True)
