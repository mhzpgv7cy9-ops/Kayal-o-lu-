# Kayalıoğluspor PWA — 1956

Mobil uyumlu, yüklenebilir web uygulaması. Vanilla HTML/CSS/JS + Vercel Node.js Functions + Upstash Redis. Üçüncü taraf JavaScript bağımlılığı yoktur.

## Vercel üzerinde yayınlama

1. Bu klasörü aç ve **içindeki** dosyaları (gizli .gitignore ve .env.example dahil) yeni bir GitHub deposuna yükle.
2. https://vercel.com/new adresinde depoyu seç ve Framework Preset: Other ayarla. Root Directory: proje kökü. `vercel.json` build ve public çıktı konumunu tanımlar.
3. Vercel Marketplace üzerinden Upstash Redis veri tabanı oluşturup projeye bağla. Ücret/limitleri onaylamadan satın alma yapma. Redis yalnızca bu uygulama için ayrı bir veri tabanı olmalı.
4. Proje Settings → Environment Variables bölümünde aşağıdaki değerleri Production ortamına ekle (preview için ayrı veritabanı kullan):
   - UPSTASH_REDIS_REST_URL — Upstash REST URL.
   - UPSTASH_REDIS_REST_TOKEN — yazma yetkisine sahip REST token.
   - ADMIN_PASSWORD_HASH — aşağıdaki komutla üretilen parola özeti.
5. Node.js 22+ yüklü bilgisayarda proje klasöründe, güçlü ve benzersiz yönetici parolası seçerek parolanın özetini oluştur. Bash örneği:
   ```bash
   read -rs -p 'Yönetici parolası: ' KS_PASS; echo
   printf '%s' "$KS_PASS" | node scripts/hash-password.mjs
   unset KS_PASS
   ```
   Komutun çıktısını ADMIN_PASSWORD_HASH değişkenine kopyala; gerçek parolayı e-postada, sohbette, depoda veya kaynak kodda paylaşma. En az 14 karakter; tercihen parola yöneticisi ile 24+ karakter rastgele üret. Hash değerini de gizli tut.
6. Deploy/Redeploy. Yayın HTTPS üzerinden açılır. Yönetim sayfasından parolan ile giriş yap.
7. Haber, maç, ilk 11/yedek, maç olayları, puan tablosu, oyuncu, Özmacırlar, sponsor ve YouTube kayıtlarını ekle. Her kaydetme bütün ziyaretçilere yayınlanır.

## İçerik
- Kayalıoğluspor adı, 1956 yılı ve sarı-kırmızı kimlik dışında takım verisi girilmedi.
- Geçici KS/1956 simgesi gerçek kulüp arması değildir. Resmi arma ile icon-192.png ve icon-512.png dosyalarını değiştir; service worker cache sürümünü artır.
- YouTube kanal bağlantısı ve yayın/video kimliği yönetim panelinden girilir; kanal kimliği tahmin edilmedi. Video ID, YouTube izleme bağlantısındaki v= sonrasındaki 11 karakterdir. Canlı yayının gömülmesine kanalın izin vermesi gerekir. YouTube linki de bulunur.
- Canlı skor yönetim panelinden elle girilir; ziyaretçiler açık ekranda 15 saniyede bir güncelleme alır. Otomatik federasyon veri akışı yoktur.
- Puan tablosu elle girilir; puan, genel averaj ve atılan gol sıralaması uygulanır; özel ikili averaj kuralı otomatik değildir.
- Fotoğraf/logo için HTTPS görsel URL girilir; dosya yükleme altyapısı yoktur.
- Maç saati Europe/Istanbul (UTC+03:00) kabul edilir.

## Kurulum ve doğrulama
- `npm test`: model ve sahte Redis ile API testi (gerçek uzak Redis test edilmez).
- `npm run build`: JavaScript sözdizimi kontrolü.
- PWA: manifest ve 192/512 simgeleri + offline service worker. HTTPS bağlantıda Chrome yükleme menüsünü, iOS Safari Paylaş → Ana Ekrana Ekle seçeneğini kullan.
- Çevrimdışı son başarılı public veri kopyası localStorage'da kalır; yönetim ve canlı güncellemeler ağ gerektirir.
- Veritabanı yoksa uygulama okunabilir boş ekranları gösterir; yönetim değişikliği yapılamaz.
- Tek yönetici parolası, scrypt özeti, 8 saatlik sunucu taraflı Redis oturumu, HttpOnly/Secure/SameSite cookie, aynı-origin kontrolü, IP bazlı giriş denemesi sınırı, sürüm çakışması kontrolü, giriş doğrulaması ve CSP uygulanır. Bu başlangıç sürümü üçüncü taraf güvenlik denetiminden geçmemiştir. Parola değişiminde mevcut oturum anahtarlarını Redis'ten sil.
- Yayından önce yetkisiz kaydetme, gerçek Upstash, YouTube embed, telefon ana-ekran kurulumu ve gerçek tarayıcı PWA denetimini doğrula. Redis yedekleme/ihracat planı ekle.
- Bu kaynak dağıtım için hazırdır; kendi Vercel/Upstash hesaplarına kurulum ve gerçek mobil cihaz doğrulaması yapılmadan yayına alınmış kabul edilmemelidir.

### Telefonda kolay parola kurulumu
Alternatif olarak Vercel Settings → Environment Variables bölümüne yalnızca sunucuda kullanılan, Sensitive türünde `ADMIN_PASSWORD` eklenebilir. En az 16, en çok 200 karakter; rastgele güçlü ve benzersiz bir parola kullanılmalıdır. Bu tercihte `ADMIN_PASSWORD_HASH` değişkenini boş bırakın. Hash yöntemi tercih edilen seçenek olarak desteklenmeye devam eder. Parolayı sohbette veya GitHub'da paylaşmayın. Upstash entegrasyonu KV_REST_API_URL / KV_REST_API_TOKEN isimlerini eklerse bunlar da desteklenir; yalnızca yazma yetkili token kullanılmalıdır. Değişken eklenince redeploy gerekir.
