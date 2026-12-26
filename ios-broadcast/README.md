# Kayalıoğluspor TV — iPhone yayın stüdyosu (0.1)
 
Yerel iPhone operatör uygulaması; taraftar uygulaması web/PWA olarak kalır. Bu kaynak bir imzalı App Store/TestFlight sürümü değildir. Yönetici parolası mevcut kulüp oturum açma API'si ile kullanılır; YouTube yayın anahtarı sadece işlem belleğinde kalır, depo/URL/club sunucusu/analitik sistemine gönderilmez. Kamera ve mikrofon kullanıcı düğmesine basmadan açılmaz. Uygulama arka plana geçince yayın ve kamera kapatılır. YouTube yayın anahtarı yayın oluşturulduktan sonra YouTube Studio’dan alınmalıdır; herkese açık yayından önce liste dışı prova yapın. YouTube'a gönderim ile izlenebilir yayın durumu ayrı durumlardır; Live Control Room'da kontrol edin.

## Xcode
Mac + Xcode (Swift 6 araç zinciri), iOS 16 veya üzeri. `brew install xcodegen` (ücretsiz açık kaynak). 
```sh
cd ios-broadcast
xcodegen generate
open KayalioglusporTV.xcodeproj
```
Xcode Signing & Capabilities içinde kulüp yetkilisinin uygun Apple takımını ve benzersiz App ID'yi seç. Önce iPhone'a kurup yönetici girişini, kamera/mikrofon izinlerini, prova görüntüsünü, logo, sponsor, ilk 11 ve maç durumunu kontrol et. Gerçek anahtar paylaşmadan önce YouTube Studio'da liste dışı yayın oluştur; otomatik başlatma ayarını kontrol et. Gerçek cihazda 20 dakikadan başlayıp tam 90 dakikalık kesintisiz test, sıcaklık, pil, mikrofon, skor güncellemesi, ağ kopması ve durdurma kontrolü olmadan canlı maçta kullanma. Yerel skor/kronometre, gol düzeltme, gol grafiği, kart/değişiklik olay kaydı, devre sahneleri ve mikrofon susturma tek ekran üzerinden çalışır. Yerel skorlar yalnızca yayın grafiğini değiştirir; kulüp maç merkezi kayıtları otomatik modda okunur. Kamera yatay kullanılır; 720p30/H.264 4 Mbps veya 1080p30/H.264 8 Mbps video ve AAC 128 kbps ses hedefidir. ScoreCast Pro maç için yedek kalsın. Yayın grafikleri MediaMixer offscreen görüntüsüne doğrudan bindirilir.

Ücretsiz BSD-3-Clause HaishinKit 2.3.2 ve RTMPHaishinKit paketleri kullanılır; lisans kaynakları Resources içindedir. Yayın sunucusu/ücretli servis yok; RTMPS doğrudan YouTube'a. Apple imzalama/dağıtım ayrı aşamadır. 
