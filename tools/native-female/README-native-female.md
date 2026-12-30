# Single synthetic female Turkish/English sports-news voice (local proof of concept)
This workflow never uses real-person voice cloning. The target is the same local synthetic EMA voice already used in the Kayalıoğluspor TV 15.00 bulletin. Turkish speech stays in its original full-sentence EMA waveform; the explicit foreign cues are synthesized as native English phonemes in Kokoro's female voice, then converted to the synthetic EMA timbre by MIT OpenVoice V2. No paid API, no ONNX Runtime, no sending recording or text to third parties. Only the initial dependencies/models download uses the network. Time-neutral intro. A perceived voice identity match is approximate, not guaranteed. This current proof of concept covers explicit English cues only; do not claim native support for other languages without testing.

## Reproduce on Python 3.12 / CPU
Put `convert_voice_torch.py`, `mixed_tts.py`, and a feed JSON together. Current dependencies verified Python 3.12.16, torch 2.7.1+cpu, ema-lightning 1.3.0, numpy 2.3.5, scipy 1.17.0, soundfile 0.13.1.
```bash
python3 -m venv venv
venv/bin/pip install --index-url https://download.pytorch.org/whl/cpu torch==2.7.1
venv/bin/pip install ema-lightning==1.3.0 numpy==2.3.5 scipy==1.17.0 soundfile==0.13.1
# No generic G2P: directly invoke Kokoro’s acoustic model with editor-approved phonemes.
venv/bin/pip install --no-deps --target pure-extra kokoro==0.9.4 loguru==0.7.3 transformers==4.51.3 tokenizers==0.21.4 safetensors==0.5.3 huggingface-hub==0.36.0
# Ensure normal Python support deps: requests, regex, packaging, filelock, fsspec, tqdm
venv/bin/pip install requests regex packaging filelock fsspec tqdm
mkdir -p openvoice-v2 kokoro/voices
git clone --no-checkout https://github.com/myshell-ai/OpenVoice.git openvoice-v2/code
git -C openvoice-v2/code checkout 74a1d147b17a8c3092dd5430504bd83ef6c7eb23
for f in checkpoint.pth config.json; do
  curl -fL --retry 2 "https://huggingface.co/myshell-ai/OpenVoiceV2/resolve/fd981100305a0e4291f93a9ad169c6d9f7bed54a/converter/$f" -o "openvoice-v2/$f"
done
for f in kokoro-v1_0.pth config.json voices/af_heart.pt; do
  curl -fL --retry 2 "https://huggingface.co/hexgrad/Kokoro-82M/resolve/9871713c6a29032f914cee65b617e2b6b3323770/$f" -o "kokoro/$f"
done
for f in ema.pt decoder.pt; do
  curl -fL --retry 2 "https://huggingface.co/canberkkkkkk/ema-lightning/resolve/main/$f" -o "$f"
done
```
Checksums:
```
95aec03dafbe0e1d69bca774ab597c779464729a14bc99bfcb52480090c7dfe6  ema.pt
9595819b173f411340f63d11332695121a97f8bf1f6d8b6fef0b21cf99c7ad67  decoder.pt
9652c27e92b6b2a91632590ac9962ef7ae2b712e5c5b7f4c34ec55ee2b37ab9e  openvoice-v2/checkpoint.pth
9dfff60350b8c63f2c664efd92a61b2516efb22671466960f0e5dfebd881fa47  openvoice-v2/config.json
496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4  kokoro/kokoro-v1_0.pth
5abb01e2403b072bf03d04fde160443e209d7a0dad49a423be15196b9b43c17f  kokoro/config.json
0ab5709b8ffab19bfd849cd11d98f75b60af7733253ad0d67b12382a102cb4ff  kokoro/voices/af_heart.pt
5615f85444e1ce5917dd1fd261cdc00539afcb0805a2d280de4bf64faa29e771  ref-female.wav
```
The reference is wholly synthetic, taken from the opening story of the immutable 15.00 bulletin. Store the exact `ref-female.wav` local asset if possible; avoid re-encoding. This is not a human voice.

Run offline:
```bash
OMP_NUM_THREADS=3 MKL_NUM_THREADS=3 HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1 TRANSFORMERS_OFFLINE=1 DISABLE_TELEMETRY=1 venv/bin/python convert_voice_torch.py --feed bulletin16-feed.json --outdir bulletin16-render > bulletin16-render.log 2>&1
```
Each cue must appear exactly as a standalone aligned phrase in the narration (avoid joining with Turkish suffixes). The script currently includes an explicit native phoneme dictionary; add editor-verified pronunciations for new names, preserving the natural written display. Kokoro's published vocabulary uses A=eɪ, I=aɪ, O=oʊ, W=aʊ, affricates ʧ and ʤ (not ordinary ASCII sounds). Unknown cues fail closed. For future international acronyms, specify actual letter-by-letter native pronunciation; Turkish acronyms must be spoken letter by letter in Turkish, as requested. Do not guess a current match fact. 
Licensing: EMA Apache-2.0, https://huggingface.co/canberkkkkkk/ema-lightning ; Kokoro Apache-2.0, https://huggingface.co/hexgrad/Kokoro-82M ; OpenVoice V2 MIT, https://github.com/myshell-ai/OpenVoice and https://huggingface.co/myshell-ai/OpenVoiceV2 .
