# Okunmamış bildirim rozeti (v88)
- Gelen kulüp push bildirimleri cihazda kimlikleriyle sayılır. Aynı bildirimin tekrar gelmesi sayıyı artırmaz.
- Uygulama içindeki zil ve menü, destekleyen kurulu PWA'larda ana ekran uygulama simgesi sayıyı gösterir. Ana ekran simgesi için iOS 16.4+ ve bildirim/rozet izni gerekir.
- Bildirim geçmişi başarılı biçimde açıldığında o ana kadarki bildirimler okunmuş olur; sistem bildirimine dokunmak ilgili bildirimi okur. Sonradan gelenler korunur.
- 30 günlük saklama yalnız cihazda, bildirimin metni ve kullanıcı verisi tutulmaz. Yöneticiye özel siparişler genel taraftar sayacına dahil edilmez; mevcut yetkili telefon bildirimleri aynen devam eder.
- Yeni API çağrısı, Redis, Cron ya da ek dağıtım gerekmez.
- [WebKit Badging for Home Screen Web Apps](https://webkit.org/blog/14112/badging-for-home-screen-web-apps/)
