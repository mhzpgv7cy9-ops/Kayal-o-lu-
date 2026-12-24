# Yönetim → Görünüm (v87)

Yönetici oturumuyla ana sayfadaki 1–5 bannerı, başlıkları, açıklamalarını, hedef sayfalarını, geçiş süresini ve isteğe bağlı arka plan görsellerini düzenleyebilirsiniz. Görsel seçme/HTTPS bağlantısı, kulüp vurgu renkleri, menü sırası ve rakip armaları da yönetilebilir. Ana Sayfa ve Yönetim sabit kalır. Kayalıoğluspor'un kendi arması korunur. **Görünüm değişikliklerini yayınla** düğmesi ayarları mevcut veri tabanında kaydeder, Vercel dağıtımı oluşturmaz. Eski uygulama istemcisi görünüm alanını göndermeden diğer içerikleri kaydederse ayar korunur. Varsayılana dönme yalnızca görünümü etkiler; üyelikler, maçlar, siparişler ve diğer içerikler değişmez.

Sürüm yayınları: normalde sadece GitHub `main` dalına tek bir test edilmiş toplu commit yayın oluşturur. Diğer dalların otomatik önizleme dağıtımı kapalıdır. Eski deploy hook iş akışı otomatik push tetiklemesinden çıkarılmıştır; yalnızca manuel kurtarma için korunur. Aynı sürüm için hem native Git entegrasyonu hem de hook tetiklenmemelidir. Yerel testler geçmeden kodu main'e göndermeyin. Vercel durumunu ve canlı dosya sürümünü kontrol edin; yeşil GitHub Actions sonucu tek başına üretim yayını değildir.

[Vercel Git yapılandırması](https://vercel.com/docs/project-configuration/git-configuration) · [Vercel yayın iş akışları](https://vercel.com/docs/git/external-pipelines)
