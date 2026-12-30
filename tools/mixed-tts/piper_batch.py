"""Dedicated English Piper subprocess. Reads list[str] from stdin; writes JSON PCM16."""
import sys,json,base64,hashlib
from pathlib import Path
from piper.voice import PiperVoice
from piper.config import SynthesisConfig
BASE=Path(__file__).parent.resolve()
assert hashlib.sha256((BASE/'en_US-norman-medium.onnx').read_bytes()).hexdigest()=='b9739443232a80a59c7d18810dd856899bf16a7964725f5ab81ea49b1351cb71'
assert hashlib.sha256((BASE/'en_US-norman-medium.onnx.json').read_bytes()).hexdigest()=='6c2db7f558a4a8deb9fe822583c1c5105f6c4e834dd0f9de8ad17a888ee9fe1d'
assert hashlib.sha256((BASE/'MODEL_CARD').read_bytes()).hexdigest()=='60eaf4d10009d1bd4a1aa555d337dae00f60421d72fee415b9139a021e7cb5d0'
voice=PiperVoice.load(BASE/'en_US-norman-medium.onnx');cfg=SynthesisConfig(length_scale=.95,noise_scale=.5,noise_w_scale=.333,normalize_audio=False)
ret=[]
for text in json.load(sys.stdin):
    chunks=list(voice.synthesize(text,syn_config=cfg))
    if not chunks:raise RuntimeError(f'Piper returned no speech: {text!r}')
    raw=b''.join(c.audio_int16_bytes for c in chunks)
    ret.append({'sample_rate':chunks[0].sample_rate,'pcm':base64.b64encode(raw).decode('ascii'),'phonemes':voice.phonemize(text)})
json.dump(ret,sys.stdout,ensure_ascii=False)
