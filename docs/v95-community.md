# v95 — Dijital tribün, maç günü ve kulüp hafızası

## Taraftar ekranı
- Dijital tribün: mevcut taraftar hesabıyla giriş, maç seçimi, QR hatıra pasaportu, ücretsiz skor tahmin ligi, anonim liderlik tablosu, maç öncesi/canlı nabız oylaması, maç anlatımı ve onaylı yorumlar. Bahis, ücret veya ödül vaadi yoktur.
- Maç günü QR: yetkili yönetici **Yönetim → Dijital tribün** sekmesinde maç günü gerçek kayıtlı karşılaşmayı seçer, 20 dakikaya kadar geçerli kodu açar. Taraftar telefon kamerasıyla QR'ı okutur veya sekiz karakterli kodu el ile girer. Her hesap maç başına tek damga alır. Damga bir hatıradır, doğrulanmış fiziksel katılım veya bilet değildir. QR, üye bilgisi içermez. Bir kodu yeniden üretmek önceki kodu geçersiz kılar; admin gerçek maç günü dışında kod üretemez.
- Taraftar sıralaması isteğe bağlıdır. Sistem tarafından oluşturulan takma ad, toplam puan ve sonuç sayıları yayınlanır; gerçek ad, e-posta, telefon ve üye numarası yayınlanmaz. Tam skor 3, doğru sonuç 1, yanlış 0 puandır. Tahminler başlama saatinde kapanır. Kulüp yönetiminde doğrulanmış sonuçlar puanlanır. Oylama başına bir hesap bir oy.
- Yorumlar ve anılar yalnızca hesap sahibi tarafından açık yayın onayı verildiğinde incelemeye alınır. Admin onaylamadıkça kamuya görünmez; admin onaylanan içeriği de kaldırabilir. Kişisel iletişim bilgisi, URL, HTML ve uygunsuz içerikler kabul edilmemelidir; moderatör onayı ayrıca gerekir. Hesap silme ilgili yeni topluluk kayıtlarını ve mevcut tahmin/oy kayıtlarını kaldırır.
- Kulüp hafızası: kaynaklı tarih çizelgesi ve fotoğraf arşivi, güncel kadroya erişim, taraftar anıları. Doğrulanmamış tarih veya oyuncu portresi eklenmedi. Taraftar anlatıları tarihsel belgelerden ayrı ve moderasyonludur.

## Akıllı maç günü
Ana sayfa ve Maç Merkezi'nde sıradaki veya gerçekten devam eden karşılaşma, TSİ geri sayımı, fikstür kaynağı, teyitli saha ve yol tarifi, açıklanan ilk 11 ve TV kanalının canlı yayın sayfası.
MGM'nin 5 günlük ilçe tahmini bağlantısı sunulur. Otomatik kaynak erişimi doğrulanamadığından tahmin uydurulmaz. Yönetim → Maç merkezi → düzenle → MGM hava tahmini: resmi ilçe sayfasını kontrol et, Türkiye saatinde aralığı ve ölçüleri gir, 'MGM’den kontrol ettim / tahmini hazırla', sonra maçı kaydet. Yalnız doğru ilçe, maç saati, 3 saate kadar aralık, en fazla 24 saatlik kaynak kontrolü ve MGM yayın ufku koşullarına uyan değerler gösterilir. Geçersiz veya uzak tarih için yalnız MGM bağlantısı görünür.

## Dağıtım ve test
v94'ün planlanan 22.45 tek üretim yayını değiştirilmez. v95 onun devamı olarak hazırlanır. Üretim verisi, gerçek üyelik, yorum, oy, tahmin, damga veya push kullanılarak test yapılmaz. Mock Redis ve DOM testleri ile API ve kullanıcı akışları sınanır. PWA iPhone kamera ile gerçek QR okuma ve gerçek bildirim cihaz üzerinde ancak sonradan doğrulanır. Vercel kota riski nedeniyle tek planlı dağıtım, paralel deploy yok.
