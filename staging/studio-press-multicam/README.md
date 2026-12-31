# Sporun Manşetleri — çok kameralı ücretsiz, çevrimdışı stüdyo paketi

Derya Akın ve Kerem Yalçın kurgusal sunucu kimlikleri korunur. Yakın planlar 30 Aralık 2026 tarihinde onaylanmış özgün portre karelerinin aynısıdır; geniş plan aynı iki referanstan üretilen yeni sentetik ortak stüdyodur. Açılı görüntü dijital iki-kamera kompozitidir, gerçek üç boyutlu kamera çekimi değildir. Ağız hareketi akustik genliğe ve 21 hizalanmış yüz-landmark ara pozuna göre yapılan sentetik yaklaşık animasyondur; gerçek fonem/visem hizalaması değildir. Dinleyici tepki hareketleri kısa ve planlanmış mikro baş hareketleridir; yalnız konuşan kişinin ağzı hareket eder.

## Kullanım
Python 3, Pillow, numpy, scipy ve FFmpeg gerekir. Linux için DejaVuSans; Mac'te font yolunu mevcut TrueType yazı tipiyle değiştirin.
`python render_multicam.py --audio mevcut-ses.mp4 --plan plan.json --out yeni-onizleme.mp4`
Girdi ses gerçek onaylı gazeteci sesi veya uygun izinli orijinal konuşma sesi olmalıdır. Her yeni bölüm için plan.json içinde saniye cinsinden speaker (f/m), start, end; camera (wide/left/right/split), başlangıç ve bitiş; isteğe bağlı dinleyici nod reaksiyonu yazılır. Gerçek gazetelerin hak durumu, tarihleri ve haber doğruluğu ayrı tutulur; bu teknik provada gazete manşeti veya yeni haber uydurulmamıştır. Demo eski doğrulanmış ses kaydının AAC bitstream'ini --copy-audio seçeneği ile kayıpsız kullanır. --copy-audio yalnız 48 kHz stereo AAC girişinde kullanılmalı. Yayın için daha sakin 4–12 saniyelik çekim tutuşları, konuşmacı geçişlerinde tepki ve geniş plan, habere göre izinli gerçek görsel ekleri seçilmeli.

## Lig Masası ve başka programlar
Aynı renderer'ı farklı kurgusal sunucu çifti için çalıştırırken yalnız o programa ait kimlik referanslarını (closed/open, rig.json, wide.png) ve title, badge, names, wide_mouth, wide_head, ref_mouth değerlerini ayrı klasörde değiştirin. Kimlikler veya sesler rastgele değiştirilmemeli. Konuşmacı-planı manuel doğrulandıktan sonra render ve A/V QC uygulanmalı. Mevcut program dosyasını veya canlı yayın sırasını bu prova değiştirmez.

İçerikte müzik yok. Kayalıoğluspor TV marka görseli kullanıcının mevcut projesinden. Original generated portrait asset SHA256 original manifest ile aynı.
