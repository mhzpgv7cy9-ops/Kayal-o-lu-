# v99 — kayAI: Tavily + Groq
25 Aralık 2026. Menü ve ana sayfa kayAI: Türkçe, mobil uyumlu, kaynaklı futbol bilgisi. Mevcut kamuya açık uygulama fikstürü, son sonucu, puan tablosu, haber başlıkları ve beIN SPORTS kulüp tarihini kullanır; bu cevaplar “KULÜP KAYITLARI · WEB ARAMASI DEĞİL” etiketini taşır.

## Kart gerektirmeyen yapı
Vercel AI Gateway ücretsiz kredi için de kart istediği için kullanılmıyor. [Tavily Researcher](https://www.tavily.com/pricing) kart gerektirmeyen 1000 kredi/ay; Basic search bir kredi. Pay-as-you-go kapalı olmalı. [Groq Free](https://console.groq.com/docs/billing-faqs) planında bir text-only [GPT OSS 20B](https://console.groq.com/docs/model/openai/gpt-oss-20b) çağrısı. Ücretli Developer planına geçilmez. API üzerinden doğrulanabilir kaynaklar listesi ve Türkçe cevap; yalnızca kaynak allowlist içindeki gerçek Tavily URL'leri gösterilir.
Bir basic arama (auto_parameters kapalı, include_answer/raw_content/images kapalı); en çok 3 uygun kaynak alıntısı, maksimum 1000 karakter, Groq'da 650 çıkış tokenı, JSON cevap ve geçerli kaynak id'leri; iki POST, yeniden deneme veya ücretli alternatif yok. Üyelik doğrulama, Redis atomik rezervasyon: kullanıcı başına 3/gün, toplam 20/gün, 200/ay. Kullanıcı kimliği, mesajlar, siparişler, iletişim bilgileri ve anahtarlar model veya web isteğine gönderilmez. Sorunun Tavily'ye, soru ve kamuya açık alıntıların Groq'a gönderildiği görünür biçimde belirtilir. Gerçek anahtarın veya ücretsiz hesapların uygunluğu henüz doğrulanmadı; gerçek istekte bulunulmadı.

## Güvenli kurulum
1. https://app.tavily.com/ ücretsiz Researcher hesabı, pay-as-you-go kapalı; https://console.groq.com/ ücretsiz Free hesap, ödeme yöntemi yok. Ücretli plan/kart eklemeyin.
2. İki hesabın API Keys bölümlerinde ayrı kayAI anahtarları; anahtarları sohbete, Git'e, ekran görüntüsüne veya herkese açık koda yazmayın.
3. Vercel projesi Settings → Environment Variables, production için Sensitive: **KAYAI_TAVILY_KEY** ve **KAYAI_GROQ_KEY**. Kod yalnızca bu özel anahtarları kullanır.
4. İki hesabın ücretsiz planı ve kota durumları doğrulanınca: KAYAI_FREE_PLAN_CONFIRMED=1, KAYAI_FREE_VERIFIED_UNTIL=ISO UTC (en fazla 45 günlük onay; ör. 2027-02-01T00:00:00Z), KAYAI_ENABLED=1.
5. Tek bir Vercel yayını. Üye oturumu ile kamuya açık bir futbol sorusu dene, Tavily Researcher ve Groq Free kullanım ekranlarını kontrol et. Model yanıtı ve kaynakların doğrulanabilirliğini kontrol et. Formlar veya anahtar yoksa web modu kapalı kalır; kulüp kayıtları kullanılabilir.
