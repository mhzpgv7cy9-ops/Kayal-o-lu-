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

## Ayrı reji cihazı (uzaktan grafik)
Bilgisayarda/ikinci telefonda kulüp yönetim panelinin KayalıCast reji odasını oluşturun; 32 karakterli oda kodunu yalnızca kamera operatörüne iletin. iPhone uygulamasında mevcut yönetici girişinden sonra **Uzaktan reji → Rejiye bağlan** bölümüne kodu girin. Kamera provası açıkken yaklaşık üç saniyede bir, kapalıyken on iki saniyede bir salt okunur HTTPS sorgusu yapılır. Reji; skor/kronometre, forma renkleri, ilk 11/yedekler, gol/olay, alt yazı, logo ve sponsor grafiğini gerçek MediaMixer kodlayıcısına bindirir. Kulüp sunucusu dışındaki sponsor görseli yerine sponsor adı kullanılır. Reji kamera veya mikrofonu açamaz, YouTube anahtarını okuyamaz, gönderimi başlatamaz. Bunlar kamera operatörünün yerel kontrolleridir.

Bağlantı koparsa son doğrulanmış grafik korunur, kronometre en fazla 12 saniye ilerlemeye devam eder; oda kapanırsa son grafik korunur. Yerel kontrole dönmek için operatörün açıkça **Rejiden ayrıl** düğmesine dokunması gerekir. Uygulama arka plana geçince gönderim, kamera ve reji bağlantısı kesilir. Reji odası dört saat sonra sona erer; kod/parola/YouTube anahtarı kaydedilmez. Ayrı cihazla gerçek bir liste dışı yayında tüm grafikleri, ağ kopması ve oda kapatma davranışını doğrulayın; bu kaynak henüz imzalı fiziksel iPhone üzerinde doğrulanmamıştır.

Foundation veri/oda kodu/kronometre kontrolü (Mac üzerinde):
```sh
swiftc Sources/RemoteDirector.swift Tests/RemoteDirectorCheck.swift -o /tmp/director-check
/tmp/director-check
```

## YouTube otomatik yayın oluşturma (Gizli varsayılan)
Bu sürümde manuel yayın anahtarı girişi yoktur. Google Cloud Console'da kulübün yetkilisi YouTube Data API v3'ü etkinleştirir, OAuth izin ekranını yapılandırır ve **iOS** OAuth istemcisi oluşturur (bundle ID: `tr.kayaliogluspor.tv.studio`). Xcode build settings içinde `GOOGLE_IOS_OAUTH_CLIENT_ID` ve `GOOGLE_IOS_OAUTH_REVERSED_CLIENT_ID` değerlerini bu iOS istemcisinin gerçek değerleriyle değiştirin. `Info.plist` içindeki URL scheme, ters istemci kimliği ile eşleşmelidir. Google OAuth izin ekranı/testing kullanıcıları, uygulama doğrulaması ve varsa kısıtlı kapsam onayı Google Console üzerinden tamamlanır. Client secret, erişim belirteci veya yayın anahtarı bu depoya girilmez. Yapılandırma eksikse otomatik yayın düğmesi devre dışı kalır; parola/token kopyalama yöntemi yoktur.

Uygulamada kulüp yöneticisi girişinden sonra Google hesabını bağla; sistemin Google OAuth onay ekranı açılır. ASWebAuthenticationSession + PKCE S256, rastgele state ve tek oturumluk token kullanılır. YouTube kanal adı gösterilir; doğru kanal olduğundan emin olun. Gizli / Liste dışı / Herkese açık seçeneklerinden biri seçilir, **Yayını başlat** ve ikinci onay ile kullanıcının açık kararı alınır. Her yeni ekran ilk olarak Gizli seçilidir. Reji odasının isteği hiçbir zaman görünürlüğü kendiliğinden değiştirmez. Hesap bağlama veya grafik kontrolü medya göndermez.

API önce yayın oluşturur (`privacyStatus`, `enableAutoStart` ve `enableAutoStop`), sonra bu etkinliğe özel yeniden kullanılamayan bir RTMPS akışı oluşturur ve bağlar. Son olarak yayın kimliği, kanal, görünürlük, bağlanan akış ve otomatik başla/bitir seçenekleri YouTube'dan tekrar okunup doğrulanır. Ancak bundan sonra yerel kodlayıcıya geçici RTMPS anahtarı verilir. Hatalarda yayın gönderilmez; oluşturulmuş ancak yayınlanmamış etkinlik YouTube Studio'da görülebilir, elle kontrol edilir. RTMPS durdurulunca YouTube otomatik bitişi işletir; kanalın gerçek canlı durumunu YouTube Studio'da doğrulayın. Uygulama hiçbir gizli/liste dışı yayın bağlantısını kulüp uygulamasına göndermez veya herhangi bir kulüp verisini değiştirmez.

Resmi dokümanlar: https://developers.google.com/identity/protocols/oauth2/native-app , https://developers.google.com/youtube/data/reference/rest/v3/liveBroadcasts/insert , https://developers.google.com/youtube/data/reference/rest/v3/liveStreams/insert , https://developers.google.com/youtube/data/reference/rest/v3/liveBroadcasts/bind , https://developers.google.com/youtube/data/live/guides/rtmps-ingestion . API mantık kontrolü Mac CI'da mock HTTP ile, gerçek YouTube erişimi olmadan çalıştırılır. İlk gerçek fiziksel cihaz testi Gizli yayınla ve kulübün yetkilisinin hesabında yapılmalıdır.

## Kameradan tek seferlik Gizli yayın ve kulüp duyurusu (v150)
YouTube kanalı bağlandıktan ve maç seçildikten sonra **Kamera açılınca Gizli yayın başlat** seçeneğini seçip ikinci onayı verin. Bu izin yalnızca bir sonraki kamera açılışı için bellekte kalır; kamera kapatma, oturum kapatma, maç değiştirme ve arka plana geçişte silinir. Kamera provasına dokunmak, önceden bu izin verilmediyse hiçbir video göndermez. İzinli kamera açılışında gerçek YouTube görünürlüğü `private` olarak doğrulanmadan görüntü gönderilmez. Google OAuth yapılandırması gerekli; tekrar deneme otomatik değildir.

**Kulüp duyurusu videosu** ile cihazdan kulübün kendi haklarına sahip olduğu, reklamveren tarafından sağlanmamış MP4/MOV/M4V görüntüyü (en çok 100 MB/120 sn) içeri alın. Dosya yalnızca geçici cihaz alanına kopyalanır, kulüp sunucusuna yüklenmez. Açık oynatma onayıyla video HaishinKit AssetScreenObject üzerinden gerçek MediaMixer çıkışına eklenir; ses iletilmez ve saha mikrofonu geçici olarak kapanır, bitişte önceki mikrofon durumuna dönülür. TV logosu şeffaf kalır. İstendiğinde duyuru bitirilip kameraya dönülür veya dosya kaldırılır. Gerçek iPhone provasına kadar klip performansı/ses geçişi doğrulanmış sayılmaz.

YouTube politikası gereği reklamverenin hazırladığı video reklamlar, üçüncü taraf reklam araları ve ticari pre/mid/post-roll görüntüleri YouTube kodlayıcısına eklenmez. Tam ekran sponsor sahnesi yalnızca yerel prova içindir; YouTube'a gönderirken kamera üzerinde küçük statik sponsor görseli ve SPONSOR açıklaması gösterilir. Sponsorluk varsa YouTube Studio'da ücretli tanıtım bildirimini işaretleyin. Resmi politika: https://support.google.com/youtube/answer/154235 ve https://support.google.com/youtube/answer/3364658 .

## Gol grafiği ve iki takım esamesi (v151)
Sadece Kayalıoğluspor golünde kompakt skor tabelasında sarı-kırmızı, yumuşak yönlü GOOOOOL geçişi gösterilir. İlk 5 saniyenin ardından güncellenmiş skor ve golcü bilgisi 2 saniye daha görünür; rakibin golü normal gol grafiğidir. Uzaktan rejide 7 saniyelik sunucu son tarihi kullanılır, tekrar okunması animasyonu yeniden başlatmaz (ağ gecikmesi nedeniyle ilk kareler kaçabilir). Yerel operatör golcü adını isteğe bağlı girer. OCR ile doğrulanan kadro, uzak reji üzerinden onaylı metin olarak okunur; iPhone'da ayrıca OCR yapılmaz.

İlk 11 sahnesi her iki takımın ayrı ilk 11 ve yedek sütunlarını, kulüp armalarını ve adlarını gösterir. Yeni homeLineup, homeSubstitutes, awayLineup, awaySubstitutes alanları kullanılır; eski kayıtta yalnızca kulübün kendi esamesi varsa Kayalıoğluspor'un tarafına yerleştirilir. Açıklanmayan kadro için oyuncu adı uydurulmaz. Kamera/YouTube gizlilik ve sponsor güvenlik kuralları değişmemiştir.

## Donanım kamera yakınlaştırması
Kamera açıkken gerçek AVCaptureDevice yakınlaştırması kullanılır; kodlayıcı veya önizleme kırpılmaz. Uygun arka çoklu kamera donanımı varsa ultra geniş lensin gerçek minimum görüş açısı gösterilir. 1× ana geniş açıya göre, en çok 20× veya cihazın mevcut çekim formatındaki daha düşük gerçek sınırına kadar ayarlanabilir. Cihazın büyütme eşiğinin üstünde kalite kaybı olabileceği gösterilir. 20× optik veya kayıpsız yakınlaştırma vaat edilmez; gerçek telefon ve çözünürlükte doğrulama gerekir. Kamera ve yayın gizlilik onayları değişmemiştir.
