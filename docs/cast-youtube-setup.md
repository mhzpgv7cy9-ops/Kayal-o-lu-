# KayalıCast — OBS olmadan YouTube yayını
Kanal: Kayalıoğluspor TV, `UC5hDAWoPiNP-qc9fmiwo7CA`.

Yönetici oturumuna bağlı yeni doğrudan tarayıcı çıkışı, program canvas'ını 720p/30fps VP8 + Opus WebM DASH parçalarına kodlar. Seçili izinli kameranın sesi aktarılır; replay sırasında ses yoktur. Yalnızca açık komutla yeni bir yayın başlatılır ve varsayılan görünürlük gizlidir. Yayın anahtarı veya Google belirteci istemciye verilmez. OBS isteğe bağlı alternatif kalır.

## Bir defalık kurulum (kulüp yönetimi)
1. [Google Cloud Console](https://console.cloud.google.com/) içinde kulübün kontrol ettiği proje seçin veya oluşturun.
2. [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) etkinleştirin.
3. [Google Auth Platform](https://console.cloud.google.com/auth/overview) marka, destek iletişimi, audience ve Data Access bölümünde `https://www.googleapis.com/auth/youtube.force-ssl` kapsamını seçin. Test aşamasında gerçek kanalın Google hesabını test kullanıcısı olarak ekleyin. Hassas kapsamın üretim kullanımı Google'ın uygun doğrulama sürecine tabidir. Ana sayfa `https://kayaliogluspor.vercel.app/`, YouTube entegrasyonuna özel gizlilik bildirimi `https://kayaliogluspor.vercel.app/youtube-privacy.html` (kulüp iletişim ve veri sorumlusu bilgileri ayrıca doğrulanmalıdır).
4. [OAuth istemci kimlikleri](https://console.cloud.google.com/apis/credentials) → Web application. Yetkili yönlendirme URI'si TAM OLARAK `https://kayaliogluspor.vercel.app/api/cast-youtube` (son slash yok). Yetkili JavaScript kaynağı gerekirse `https://kayaliogluspor.vercel.app`.
5. Vercel → Project → Settings → Environment Variables → Production:
   - `GOOGLE_YOUTUBE_CLIENT_ID`: Google Web OAuth istemci kimliği
   - `GOOGLE_YOUTUBE_CLIENT_SECRET`: istemci sırrı, Sensitive olarak
   - `GOOGLE_YOUTUBE_REDIRECT_URI`: yukarıdaki tam URL.
   Parola, anahtar veya istemci sırrını sohbet/GitHub'a göndermeyin. Yeni üretim dağıtımı gerekir.
6. Yönetim → Yayın Stüdyosu → YouTube → Google ile YouTube hesabına bağlan. Kanal sahibi hesabı seçin ve yayını açıp yönetme iznini verin. Google'ın çevrimdışı erişimi gerekir (90 dakikalık maçta erişim tokeni yenilenebilir).
7. Güncel masaüstü Chrome'da kamerayı açın veya reji odasına ek kameraları bağlayın. YouTube bölümünde Kayalıoğluspor TV, yayın başlığı ve **Gizli** seçin, yayın başlatın. YouTube canlı durumuna geçmeden CANLI gösterilmez. Önce gerçek gizli prova yapın, ses ve görüntüyü ikinci cihazdan doğrulayın. Yayın süresince reji sekmesini önde tutun. Durdur düğmesinden gerçek kapanışı doğrulayın. iPhone 7 ek kamera olarak `/camera.html` ile çalışır; yayın kodlama motoru olarak desteklenmez.
8. Tarayıcı kapanırsa aynı yönetici oturumuyla YouTube bölümüne dönün; açık kalan yayın varsa durdurma seçeneği gelir.

## Altyapı ve sınırlar
- Google DASH resmi HTTPS ingestion; 2 saniyelik parça, 2.9 MB üst sınır, sık MPD/init yenileme. Vercel fonksiyonlarının 4.5 MB gövde sınırına göre base64 JSON. Uzun süre çalışan video sunucusu kullanılmaz.
- 2 Mbps video + 96 kbps ses teorik olarak 90 dakikada yaklaşık 1.4 GB medya oluşturabilir. Base64 ve HTTPS aktarımı ek veri kullanır; Vercel/Redis/YouTube kota ve plan limitleri sürer. Ücretli servis eklenmedi; kota garantisi yoktur.
- OAuth PKCE, state ve yönetici oturumu doğrulaması; AES-GCM şifreli, en çok 6 saatlik geçici erişim/yenileme belirteçleri ve yayın adresi. Yayını başlatma ve durdurma, kanal kimliği, stream bind ve görünürlük doğrulamalarına bağlı. YouTube verileri ve yetki iptal yolları gizlilik bildiriminde izah edilmiştir.
- Yerel prova üçüncü taraf reklam videosu doğrudan yayın sırasında engellenir. Yayınla birlikte gidecek olan küçük sponsor logosu ve grafikler, YouTube şartları kapsamındadır.
- Tarayıcı ve sahte YouTube servisi ile video+ses kodlama/başlat/durdur test edildi; gerçek Google OAuth ve YouTube alıcı doğrulaması, fiziksel kameralar ve maç uzunluğunda yük testi henüz yapılmadı.

## Resmî kaynaklar
- https://developers.google.com/youtube/data/live/guides/encoding-with-dash
- https://developers.google.com/youtube/v3/live/docs/liveBroadcasts/transition
- https://developers.google.com/identity/protocols/oauth2/web-server
- https://developers.google.com/youtube/terms/developer-policies
- https://vercel.com/docs/functions/limitations
