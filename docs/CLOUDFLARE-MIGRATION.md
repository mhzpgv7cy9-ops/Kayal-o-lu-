# Kayalıoğluspor kulüp uygulaması: Vercel’den bağımsız geçiş
30 Aralık 2026 — geri alınabilir Cloudflare Workers + Static Assets hazırlığı

## Kapsam
- Kulüp uygulaması ve 11 API işleyicisi; veritabanı anahtarları, oturum yetkileri, scrypt parola karmaları, taraftar üyeliği, geri bildirimler, mağaza, dekontlar, kadro, yayın kontrol sinyalleri ve bildirim kayıtları aynı kalır.
- Yeni web barındırıcısı **kamera görüntüsünün canlı YouTube'a aktarımına aracılık etmez**. Yeni alan adındaki `dashProbe`, `dashPrepare`, `dashUpload`, `dashStart` reddedilir. Yerel KayalıCast yayın motoru ayrı çalışır. Eski Vercel uygulamasının aktif yayınını, OAuth kaydını ya da veri aktarımını durdurmaz.
- Eski kulübe ait güvenli medya bağlantıları yeni alan adına okunurken projelenir; veri kaydı topluca yeniden yazılmaz. Dergide sayfa sırası/tekrarları korunur. Eski Vercel adresi başka bir sağlayıcıya taşınamaz.
- Yeni alan adında PWA'yı yeniden ana ekrana eklemek, bildirim iznini tekrar vermek ve taraftar/yönetici oturumunu tekrar açmak gerekir. Eski alan adı cookie ve Service Worker kayıtları taşınamaz. Yeni Google OAuth yönlendirme adresi kaydı gerekir; eski kayıt geçiş tamamlanana kadar kalmalıdır.

## Ücretsiz sınırlar
Cloudflare Workers Free: statik varlık istekleri ücretsiz ve sınırsız; dinamik istekler hesap başına 100.000/gün (UTC gece yarısı yenilenir), çağrı başına 10ms CPU ve 50 harici alt istek. En çok 25 MiB/tek statik dosya. Ürün arşivi, görseller ve uygulama dosyaları doğrudan statik katmandan gider; yalnızca API ve belirli MP4 byte-range ihtiyaçları Worker'a yönlendirilir.
- KayalıCast 24 saat akışını Worker, Vercel ya da diğer ücretsiz web işlevinden geçirmeyin.
- Upstash Redis Free ayrıca 500.000 komut/ay, yaklaşık 250/256 MB veri ve 10 GB aylık bant genişliğiyle sınırlıdır. Bu plan, Cloudflare statik varlıklarından bağımsızdır. Gerçek hesabın kullanımını doğrulayın. Ödeme yöntemi eklemeyin; bu, ücretsiz Upstash kaynaklarını ücretliye dönüştürebilir.
- Uzun süreli, yüksek sıklıkta reji yoklaması da dinamik kota tüketir; yerel canlı yayın kontrolünden ayırın.
- Ücretsiz Worker CPU sınırı özellikle mevcut ağır admin/taraftar scrypt, büyük Redis JSON medya işlemleri ve çok sayıda Web Push gönderisinde gerçek üretim testini gerektirir; yerel emülatör CPU kotasını kanıtlamaz. Parola güvenliğini azaltmayın. Bu süreçler başarısızsa doğrudan eski siteyi kapatmayın; özel bir çalışma ortamı/yerel Node sunucusu gibi alternatif doğrulanmalıdır.

Kaynaklar:
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- https://developers.cloudflare.com/workers/runtime-apis/nodejs/
- https://upstash.com/pricing/redis
- https://upstash.com/docs/redis/overall/billing
- https://upstash.com/docs/redis/howto/vercelintegration

## Aşama 1 — Yerel doğrulama (hesap gerektirmez)
```
npm ci --no-audit --no-fund
npm run build
node --test tests/cloudflare-migration.test.js tests/club-node-server.test.js
node --test --test-concurrency=2 tests/*.test.js
WRANGLER_SEND_METRICS=false npx wrangler deploy --dry-run --outdir /tmp/ks-cloudflare-preview
WRANGLER_SEND_METRICS=false KS_WORKER_BUNDLE_DIR=/tmp/ks-cloudflare-preview node scripts/cloudflare-local-smoke.mjs
```
Son iki komut yalnızca yerel derleme ve emülasyon içindir; hesap oluşturmaz, yayın yapmaz. Testler gerçek üretim verilerini veya parolaları kullanmaz.

## Önerilen ücretsiz geçiş şekli (Node arka uç + Cloudflare statik)
Yerel ölçümde mevcut scrypt doğrulaması 110–237 ms CPU kullandı. Cloudflare ücretsiz doğrudan Worker'ın 10 ms sınırına sığması beklenmemeli; parola güvenliği azaltılmaz. Dolayısıyla doğrudan Worker yalnızca değerlendirme, tam Node arka uç önerilir. 206 video araması için yerel Worker Static Assets emülatörü tam dosya döndürdü; üretimde arama doğrulanmadan yayınlanmamalıdır. Node gerçek HTTP testi tam 206 döndürdü.

- Render Free: 750 saat/ay, tek 512 MB / 0,1 CPU örnek, 15 dakika boşta uyku, yaklaşık bir dakika uyandırma; Hobby 5 GB dış trafik. Kart olmadan ücretsiz web hizmeti mümkün, fakat 7/24 erişim garantisi verilmez. Veritabanı diske yazılmadığından uyku veriyi bozmaz. Ücretli servise yükseltme ve ödeme yöntemi ekleme yok. KayalıCast ham yayın verisi buraya da girmemeli.
- Koyeb Free: 512 MB / 0,1 vCPU, 1 saat boşta uyku, aylık 100 GB dış trafik bildiriliyor; Starter kullanım‑başına‑ödeme planında aşım $0.04/GB. Kullanıcı kesin ücretsiz istediğinden doğrulanmış harcama engeli olmadan seçilmemelidir. Ücretsiz örnek üretim garantisi vermez.
- Oracle Always Free: kart/telefon doğrulaması çoğu kullanıcı için gerekiyor; yedi günlük atıl örnek geri alınabilir, kapasite garantisi yok. Supabase Edge Functions: 2 saniye **worker başına biriken CPU**, 256 MB, 150 saniye yaşam, 500.000 çağrı/ay ve 5+5 GB önbellekli/önbelleksiz egress; Deno bağımlılıkları ve gerçek çalışma henüz doğrulanmadı. Node yedeğine göre daha kapsamlı uyarlama gerekir.
- Kullanıcının açık kalabilen ayrı bilgisayarı ve yönettiği mevcut alan adıyla adlandırılmış Cloudflare Tunnel: aylık barındırma ücreti olmadan tam Node; ev bağlantısı, elektrik, cihaz ve güvenli bakım sorumluluğu bulunur. Mevcut canlı yayın makinesine kurulum ancak performans ve sahip onayı ile yapılır. Geçici Quick Tunnel üretim adresi değildir.

### Render + Cloudflare aynı origin (üretim öncesinde ayrı deneme)
1. Render'a ücretsiz hesapla giriş, `New Web Service`, bu **izole dalı** bağla. Ücretsiz örnek, build `npm ci --no-audit --no-fund && npm run build`, start `node scripts/club-node-server.mjs`, sağlık kontrolü `/healthz`, otomatik deploy kapalı. `CLUB_BIND_HOST=0.0.0.0`, `CLUB_PUBLIC_ORIGIN=https://<yeni kulüp Worker adresi>`, `CLUB_BROWSER_DASH_DISABLED=1`, `MIGRATION_WRITES_ENABLED=0`, `CLUB_NODE_PROXY_TOKEN` olarak bir kere güvenli üretilen 32 bayt rastgele hex (64 karakter) gizli değer. Mevcut Redis ve diğer gizli değişkenler aşağıdaki gibi yalnızca sahip tarafından güvenli ayarlarda girilir. `CLUB_NODE_UPSTREAM` arka uçta **ayarlanmaz**. Arka uca doğrudan tarayıcı erişimi 403; yalnız `/healthz` herkese açık ve verisizdir.
2. Cloudflare Worker'ın gizli değişkeninde aynı `CLUB_NODE_PROXY_TOKEN` ve `CLUB_NODE_UPSTREAM=https://<doğrulanmış Render adresi>` ayarlanır. `CLUB_PUBLIC_ORIGIN` aynı, `MIGRATION_WRITES_ENABLED=0` olarak bırakılır. Worker yalnız doğrulanmış HTTPS API arka ucuna gider, gelen istemcinin sahte proxy anahtarını/IP'sini siler, cookie ve origin'i korur; statik varlıklar doğrudan Cloudflare'dan gelir. Redis sırrı bu proxy Worker'a verilmek zorunda değildir.
3. Önizleme kamu içeriği başarılıysa ve mevcut Redis bağımsız erişimi doğrulandıysa arka uç ve Worker'daki yazma bayrağı kontrollü açılır. Aşağıdaki gerçek kabul kapıları tamamlanır. Render uyku başlangıcında kullanıcı gecikmesi ve ücretsiz kotanın aşılma ihtimali devam eder. Render veya CF üzerinde otomatik ücretli yükseltme açılmaz, canlı video relay'i açılmaz. Yeni adres gerçek cihazda test edilmeden Vercel kapatılmaz.
4. Yerel Node + adlandırılmış Tunnel alternatifinde, Node yalnız loopback ve `CLUB_TRUST_LOCAL_TUNNEL=1` kullanır; Cloudflare Tunnel yalnız bu portu yayımlar. Proxy mode kullanılmıyorsa token boş olabilir fakat HTTPS, Cloudflare güvenlik kuralları ve doğru alan adı zorunludur. Makine boşta uyumayacak şekilde hazırlanır; özel adres veya gerçek gizli değerler GitHub/sohbete konmaz.

Ek resmî kaynaklar: https://render.com/docs/free · https://render.com/pricing · https://www.koyeb.com/docs/faqs/pricing · https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm · https://supabase.com/docs/guides/functions/limits · https://supabase.com/docs/guides/functions/pricing · https://developers.cloudflare.com/tunnel/concepts/

## Aşama 2 — Yeni hesap ve önizleme (kulüp sahibi)
1. Mevcut veya yeni, ücretsiz bir Cloudflare hesabına güvenli şekilde giriş yapın: https://dash.cloudflare.com . Workers Free planını seçin; ödeme yöntemi eklemeyin. Kendi ücretsiz Workers.dev alt alan adınızı belirleyin ya da mevcut, yönetmeye yetkili olduğunuz özel alan adını daha sonra kullanın.
2. İzole geçiş dalını ayrı bir Worker projesine bağlayın (proje adı `kayaliogluspor-club`, Wrangler yapılandırması kökte). Vercel ana dalına veya Git entegrasyonuna dokunmayın. Derlemede `npm ci && npm run build`, yerel Wrangler yapılandırması kullanılmalıdır.
3. Cloudflare Workers > Settings > Variables and Secrets bölümü:
   - `CLUB_PUBLIC_ORIGIN`: tam HTTPS kök adresi (şemasız, patikasız, sonunda / olmadan da olabilir), örn. yeni Worker’ın doğrulanmış adresi.
   - `MIGRATION_WRITES_ENABLED=0`: varsayılan ve zorunlu önizleme. Bu modda POST, cron, OAuth ve bildirim anahtarı oluşturma kapalıdır; halka açık içerik doğrulamasına izin verir.
   - `CLUB_BROWSER_DASH_DISABLED=1`: yerel yayın motoru dışında tarayıcıdan yeni canlı akış oluşturma kapalıdır.
   - Upstash mevcut veritabanı sahibi ve hesabı doğrulanırsa ilk aşamada yalnızca mevcut Redis'in **read-only REST token**'ı kullanın. Tokeni asla sohbete/GitHub'a yazmayın; Cloudflare Secret alanlarına girin. `UPSTASH_REDIS_REST_URL` ile `UPSTASH_REDIS_REST_TOKEN` (veya eski `KV_REST_API_URL`, `KV_REST_API_TOKEN` çifti).
   - Gerçek kullanıcı verisini ayrı bir üçüncü tarafa çoğaltmayın. Vercel Marketplace'in Upstash kaynaklarına erişimi/aidiyetini ve bağımsız Upstash hesabını **önce doğrulayın**; kaynak silme/devre dışı bırakma yapılmamalı. Gerekliyse sahibinin yetkili, şifreli ve özel yedeği alınır.
4. Yeni önizlemeyi açın: Ana sayfa, haberler, kadro, mağaza, puan durumu, dergi, arşiv görüntüsü/sesi, statik dosyalar, manşet ve manifest. Her URL'nin yeni hosttan geldiğini kontrol edin. Eski site, aktif yayın ve veritabanı değiştirilmez.

## Aşama 3 — Yetkili işlevler (kontrollü gerçek test)
Sahip onayından sonra yeni host için doğru, gizli Redis yazma tokeni ve mevcut (değiştirilmemiş) `ADMIN_PASSWORD_HASH` değeri güvenli alana eklenir. Yalnızca eski yapılandırma gerçekten kullanıyorsa `ADMIN_PASSWORD` alternativi; parolayı asla sohbete koymayın. Gerçek testte `MIGRATION_WRITES_ENABLED=1` yapılır (Cloudflare var yapılandırmasından; Wrangler deploy varsa açıkça 1 olarak ayarlanmalıdır). Aşağıdakiler mevcutsa ve kullanılacaksa ayrı sırlarla korunur:
- `GOOGLE_YOUTUBE_CLIENT_ID`, `GOOGLE_YOUTUBE_CLIENT_SECRET`, `GOOGLE_YOUTUBE_REDIRECT_URI` = yeni kök + `/api/cast-youtube`; Google Cloud OAuth istemcisine yeni tam callback eklenir, eski callback silinmez.
- `CAST_TURN_ENABLED`, `CAST_TURN_KEY_ID`, `CAST_TURN_KEY_SECRET` (ücretsiz/izinli yapılandırma varsa).
- `KAYAI_ENABLED`, `KAYAI_FREE_PLAN_CONFIRMED`, `KAYAI_FREE_VERIFIED_UNTIL`, `KAYAI_GROQ_KEY`, `KAYAI_TAVILY_KEY` (yalnızca mevcut doğrulanmış ücretsiz planlar; etkinleştirmeyi varsaymayın).
- `CRON_SECRET` (mevcut otomasyon varsa; bu proje kendiliğinden yeni cron planlamaz).

### Gerçek kabul kapısı (başarısız olursa dur)
- Gizli yönetici girişi, yanlış parola denemesi, oturum cookie ve çıkış; gerçek taraftar mevcut hesap girişi/çıkışı. CPU hatası 1102/429 olmamalı.
- Görsel/ses/dergi sayfaları, yetkili ve kısa test yüklemesi, veri sürüm numarası koruma; isteği başka hosttan gönderme 403.
- Yeni PWA kurulum/yeniden bildirim izni; sırf test için herkese push veya gerçek sipariş göndermeyin. İzinli tek test cihazıyla VAPID push doğrulayın. Eski abone kayıtları korunur fakat eski alan adının kurulmuş PWA'sı ayrı origin olduğundan yeni izin gereklidir.
- Google hesabı ve doğru kulüp kanalı; mevcut yayın anahtarı okunur, ancak yeni web sunucusu video iletmez.
- Büyük JSON/ses ve çoklu push kapasitesi, Cloudflare logları ve Redis kota kullanımı; 10 ms CPU sınırını aşan işlemlerde üretimi değiştirmeden uygun alternatif.
- Cloudflare ve Upstash ücretsiz planları ile gerçek ölçüm; kota alarmı, ücretli plan/ödeme yöntemi yok.
- Yeni adres, mevcut gerçek kulüp kullanıcıları için hazır ise eski site ana sayfasındaki yönlendirme/duyuru planı kullanıcı onayıyla yapılır. Özel alan adını kullanacaksanız DNS değişikliği ayrıca doğrulanır. Vercel’in ücretsiz alan adı yeni sunucuya atanamaz. Eski siteyi yeni adresin iPhone ve Android üzerinde çalıştığından emin olmadan kapatmayın.
- Geri dönüş: yeni hostun yazmalarını kapat, eski adresin kendi yapılandırmasını koru; paylaşılan veri anahtarları ve veritabanı silinmez. Eski kota aşımı devam ediyorsa eldeki durumu doğru bildir; başka hesaplarla kota sınırlarını aşmaya çalışma.
