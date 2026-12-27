# KayalıCast — Google ile YouTube hesabını bağlama

Bu özellik yönetici oturumuna bağlıdır. Google üzerinden yalnızca YouTube okuma izni (https://www.googleapis.com/auth/youtube.readonly) kullanır. Kullanıcı Google hesabını veya kanalını seçer; uygulama o yetkili kanalı ve mevcut yeniden kullanılabilir RTMPS yayın anahtarlarını gösterir. Anahtar yalnızca seçilmiş, kullanıcıya ait yayın için açıkça istenirse döner; otomatik yayına geçiş, yayın oluşturma/değiştirme, Google parolası isteme veya medya gönderme yoktur.

## Bir defalık Google Cloud kurulumu

1. [Google Cloud Console](https://console.cloud.google.com/) içinde kulübün kontrol ettiği proje seçin veya oluşturun.
2. [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) etkinleştirin.
3. [Google Auth Platform](https://console.cloud.google.com/auth/overview) altında marka/iletişim ve izin ekranını kurun. Data Access bölümünde yalnızca **https://www.googleapis.com/auth/youtube.readonly** kapsamını ekleyin. Geliştirme/test modunda gerçek YouTube kanalının Google hesabını test kullanıcısı olarak ekleyin; hassas kapsamların üretim kullanımı Google'ın uygun doğrulama sürecine tabidir. Doğrulama gerekliliğini aşmaya çalışmayın.
4. [OAuth istemci kimlikleri](https://console.cloud.google.com/apis/credentials) bölümünde OAuth client ID, uygulama türü **Web application** seçin.
5. Yetkili yönlendirme URI'si **tam olarak**:
   https://kayaliogluspor.vercel.app/api/cast-youtube
   (Sonda slash veya sorgu parametresi yok.) Gerekirse yetkili JavaScript kaynağı https://kayaliogluspor.vercel.app; tarayıcıda Google JS SDK kullanılmaz.
6. Vercel proje ayarlarında Production ortamına aşağıdaki değişkenleri ekleyin. İstemci sırrını Sensitive / Secret olarak işaretleyin, sohbete veya GitHub'a yapıştırmayın.

| Değişken | Değer |
|---|---|
| GOOGLE_YOUTUBE_CLIENT_ID | Google'ın web OAuth istemci kimliği |
| GOOGLE_YOUTUBE_CLIENT_SECRET | Google'ın web OAuth istemci sırrı |
| GOOGLE_YOUTUBE_REDIRECT_URI | https://kayaliogluspor.vercel.app/api/cast-youtube |

7. Ayarlar kaydedildikten sonra yeni üretim dağıtımı gerekir. Mevcut yönetici Redis oturum altyapısı kullanılır, ayrı yeni veri deposu gerekmez. Önizleme alan adında üretim OAuth istemcisi çalışmaz.
8. Yönetim → Yayın stüdyosu → Google ile YouTube hesabına bağlan. Google hesabını ve YouTube kanalını seçin, okuma iznini verin. İzin ekranı tamamlanınca stüdyoya dönün, Bağlantıyı yenile. iOS ana ekran uygulaması Google'u ayrı Safari bağlamında açarsa çerezler ayrışabilir; bu durumda aynı Safari bağlamında kulüp yönetimine giriş yapın ve bağlantıyı tekrar başlatın. Kamera/yayın sırasında yeni OAuth işlemini açmak yerine önceden tamamlayın.
9. Kanalın mevcut yeniden kullanılabilir RTMPS anahtarlarından birini seçip kopyalayın. Kanalda canlı yayın etkin değilse veya anahtar yoksa [YouTube Studio](https://studio.youtube.com/) üzerinden mevcut canlı yayın ayarlarını kontrol edin.

## Güvenlik ve veri kullanımı

- OAuth kod değişimi sunucudadır; PKCE S256, bağımsız tek kullanımlık state ve 10 dakikalık Secure/HttpOnly/SameSite=Lax eşleme çerezi kullanılır. Callback canlı yönetici Redis oturumunu doğrular; Google dönüşünde Strict yönetici çerezinin gönderilmesi gerekmez.
- Google erişim tokeni AES-256-GCM ile sunucuda şifrelenir ve sadece aynı yönetici oturumuna bağlanır. En fazla bir saat tutulur; offline erişim/refresh token talep edilmez. Yönetici oturumu kapanırsa kullanılamaz; süre dolduğunda yeniden bağlantı gerekir.
- YouTube kanal bilgileri yalnızca yönetici panelinde görüntülenir. Yayın anahtarları veritabanına, odalara, loglara veya genel uygulama verilerine yazılmaz. Anahtar ayrı bir yetkili istekten sonra panoya kopyalanır; panoya erişim engellenirse yalnızca cihazda maskeli ve 30 saniyelik görüntüleme sunulur.
- Bağlantıyı kaldırmak yerel tokeni ve bekleyen yetki işlemine erişimi siler. Google tarafındaki erişimi tamamen kaldırmak isterseniz [Google hesabı bağlantıları](https://myaccount.google.com/permissions) ekranı kullanılabilir.
- API kanalı doğrular ve yalnızca o kanala ait mevcut yeniden kullanılabilir RTMPS yayın anahtarını döndürür. Anahtar kullanıcıya gösterilse bile bu PWA tarayıcıdan RTMPS yayın başlatamaz. Gerçek canlı yayın için çalışan kodlayıcı (OBS veya iPhone yayın motoru) gerekir.
- Google API Services User Data Policy ve YouTube API Services koşulları uygulanır; Google Cloud izin ekranı için uygulamanın güncel gizlilik açıklaması ve gerekliyse doğrulama hazırlanmalıdır. Bu özellik tek başına Google onayının alındığı anlamına gelmez.

## Resmî belgeler

- [Google Web Server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)
- [OAuth uygulama durumları ve doğrulama](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview)
- [YouTube channels.list](https://developers.google.com/youtube/data/reference/rest/v3/channels/list)
- [YouTube liveStreams.list ve readonly kapsamı](https://developers.google.com/youtube/data/reference/rest/v3/liveStreams/list)
- [YouTube RTMPS ingestion](https://developers.google.com/youtube/data/live/guides/rtmps-ingestion)
