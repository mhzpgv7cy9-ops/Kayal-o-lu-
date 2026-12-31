# Güncellenmiş Derya Akın ve Kerem Yalçın ses profilleri
Yapay kurgusal gazeteciler. Yeni doğal Türkçe motor: Yazgı-TTS-1, Apache 2.0, https://huggingface.co/erkamk/yazgi-tts-1, değişmez revizyon 744c2a5101cc53c482fcc9a6202287b359d55017. Derya female-02; Kerem male-03. Sabit bağımsız konuşma modelleri; cinsiyet değiştirmek için perde düşürme, yapay erkekleştirme ve yabancı sözcükte ses değiştirme yok. Sözlükte Barcelona=Barselona, NBA=en bi ey, TFF=te fe fe. Her kişinin sesi kendi cümlesinde ve yabancı terimde aynı kalır. Aynı modelde yalnızca sözlük ve yazılı metin düzenlemesi yapılır. Noktalama harfleri seslendirme metnine eklenmez. 
## Kurulum (Linux CPU; başkalarında paket uyumu ayrı kontrol)
Python 3.12, FFmpeg. Boş disk alanı ~2.5 GB önerilir.
```
python -m venv yazgi-env
yazgi-env/bin/pip install 'torch==2.16.0+cpu' --index-url https://download.pytorch.org/whl/cpu
yazgi-env/bin/pip install 'yazgi-tts[hub] @ https://huggingface.co/erkamk/yazgi-tts-1/resolve/744c2a5101cc53c482fcc9a6202287b359d55017/dist/yazgi_tts-0.1.0-py3-none-any.whl'
mkdir -p model/voices
REV=744c2a5101cc53c482fcc9a6202287b359d55017
for F in config.json model.pt codec.pt LICENSE NOTICE ATTRIBUTION.md voices/female-02.npz voices/male-03.npz; do curl -fsSL "https://huggingface.co/erkamk/yazgi-tts-1/resolve/$REV/$F" -o "model/$F"; done
sha256sum -c model.sha256
OMP_NUM_THREADS=4 MKL_NUM_THREADS=4 yazgi-env/bin/python synth_dialogue.py
python assemble_voice.py
python render_multicam.py --audio dialogue-master.m4a --plan voice-plan.json --copy-audio --out programme.mp4
```
Her bir yeni turn için voice_dialogue.json içinde konuşmacı f/m, model voice ve özgün metin tanımlanır. Önceki turn WAV dosyalarını farklı klasörde tut; yeni metinle eski WAV'ı otomatik tekrar kullanma. Bu kısa dört tur için çekim planı oluşturulur; uzun programda çekim planı ve cümle aralıkları editoryal olarak güncellenmeli. Her tur ses seviyesi eşlenir, aralara 180–250 ms doğal boşluk ve 10 ms klik önleme rampası eklenir. Son stereo master yaklaşık −16 LUFS ve en fazla −2 dBTP, 48 kHz AAC. Yeni sesle hareketler yeniden üretilir. Bitişte tam A/V decode, görsel kontrol, süre ve ses yüksekliği doğrulanır.
Müzik yok. Özgün Derya/Kerem portreleri ve geniş stüdyo kullanıcının projeye ait üretilmiş görselleridir. Ses modeli sentetiktir, doğal insan konuşmasını garanti etmez; üretim çıktısı deneme onayına tabidir. Model ve kod Apache 2.0; kaynak veri atıfları için model/NOTICE ve model/ATTRIBUTION.md. Model weights dosyaları bu ZIP'te yok, yukarıdaki ücretsiz kaynak ve sha kontrolü ile alınır.
