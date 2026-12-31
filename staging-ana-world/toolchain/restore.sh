#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
python -m venv venv
venv/bin/python -m pip install --disable-pip-version-check 'torch==2.7.1+cpu' --index-url https://download.pytorch.org/whl/cpu
venv/bin/python -m pip install --disable-pip-version-check 'ema-lightning==1.3.0'
for f in ema.pt decoder.pt; do
 curl -fsSL --retry 2 --max-time 180 "https://huggingface.co/canberkkkkkk/ema-lightning/resolve/main/$f" -o "$f"
done
cat >weights.sha256 <<'HASH'
95aec03dafbe0e1d69bca774ab597c779464729a14bc99bfcb52480090c7dfe6  ema.pt
9595819b173f411340f63d11332695121a97f8bf1f6d8b6fef0b21cf99c7ad67  decoder.pt
HASH
sha256sum -c weights.sha256
printf '%s\n' 'Kayalıoğluspor teve belgesel kuşağına hoş geldiniz. Antarktika yolculuğuna başlıyoruz.' > smoke.txt
EMA_THREADS=2 venv/bin/python render.py --texts smoke.txt --out smoke
ffprobe -v error -show_entries format=duration:stream=sample_rate,channels -of json smoke/smoke.wav
