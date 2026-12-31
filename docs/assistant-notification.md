# Münevver — yalnızca herkese açık bildirim bağlantısı

Bu bağlantı yönetici parolasını, Redis anahtarını, taraftar verisini veya yayın reji yetkisini kullanmaz. GitHub Actions kısa ömürlü imzalı OIDC belirteci oluşturur; sunucu yalnızca bu deponun sahibinin ana dalda yer alan ilgili iş akışından başlatılan ilk çalıştırması için bildirim yetkisi verir. GitHub kullanıcısı ve depo kimliği sabittir. Diğer uygulama işlemlerine yetki vermez.

## İlk doğrulama
1. Kaynak kodu inceleyin ve ana dala birleştirin. Vercel ana dalın dağıtımını tamamlamalıdır.
2. Bağlı GitHub hesabıyla yeni bir issue oluşturun. Başlık tam olarak `Kayalıoğluspor bildirim isteği`, gövde `{"dryRun":true}` olsun. Bu test bildirim göndermez.
3. GitHub Actions kaydındaki `{"ok":true,"dryRun":true}` sonucu ve gerçek Vercel hedefi doğrulanmadan bağlantıyı aktif saymayın. Yetkisiz isteğe HTTP 401 dönmelidir.

## Gerçek gönderim
Onaylanmış, **herkese açık** duyuru için aynı issue başlığını kullanıp gövdeye şu JSON'u koyun:

```json
{"title":"Duyuru","body":"Onaylanan herkese açık metin","page":"home"}
```

İzinli sayfalar: home, news, tv, matches. GitHub deposu herkese açık olduğu için issue içeriği ve iş akışı sonucu da herkese açıktır; özel veya yöneticiye ait bildirimleri buradan kesinlikle göndermeyin. Yeni issue sayısı her gönderim için idempotency anahtarıdır. Aynı isteğin tekrar çalıştırılması gönderim yapmaz; belirsiz sonucun tekrar denenmesi yerine önce bildirim geçmişi kontrol edilir. Sonuçta başarılı/başarısız push sağlayıcı istekleri ve bildirim arşiv kimliği raporlanır. Push sağlayıcı kabulü bireysel cihazda okundu veya teslim edildi anlamına gelmez. Sistem yalnızca bildirim izni olan abonelere ulaşabilir.

Acil kapatma: Vercel ortamında `KS_ASSISTANT_PUSH_DISABLED=1` ayarlayıp yeniden dağıtın veya iş akışını GitHub Actions'tan devre dışı bırakın. Yönetici panelinden normal bildirimler etkilenmez.
