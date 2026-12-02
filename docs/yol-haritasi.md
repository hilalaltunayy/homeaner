# Homeaner yol haritası (2 Aralık 2026)

Hedef: önce App Store (TR, DE, AT, CH, US, UK, NO, SE), sonra Play Store.
Her aşama aynı düzenle biter: testler + telefonda senin denemen + commit.

## Aşama 1: Deneme ortamı ve 10 demo aile

Neden önce: Yeni özellik eklemeden önce puan, lig, hedef ve kavanoz hesaplarının gerçek veriyle doğru çalıştığını görmeliyiz.

- Canlı veritabanına sahte aile **koymuyoruz**. Koyarsak gerçek kullanıcılar ligde sahte aileleri görür.
- Ayrı, ücretsiz bir **deneme projesi** (Supabase, Frankfurt) açılır. Uygulamada "Deneme ortamı" anahtarıyla oraya geçilir.
- 10 aile kurulur: 2 ile 5 kişi arası, hepsi Aile+. 1, 2 ve 4 haftalık geçmişleri olur: fotoğraflı ve fotoğrafsız görevler, onaylar, cezalar, ödüller, hedefler, rozetler, dost kovanlar, ortak hedefler ve lig.
- Bir test her sayıyı elle hesaplanan beklenen değerle karşılaştırır: Kovan Puanı, doğrulanmış puan, lig sırası, kavanoz, seri, rozet.
- Vız kullanılmaz; yapay zekâ maliyeti 0.

## Aşama 2: Büyükleri bağlayan özellikler ve keşif

| Özellik | Ne yapar |
|---|---|
| Adil Paylaşım Karnesi | Yetişkinler arasında kim ne kadar emek veriyor. Görünmeyen işler de sayılır (randevu, alışveriş listesi). Haftalık 10 dakikalık aile toplantısı ekranı |
| Aile Hayali | Ortak hayal kavanozu (tatil, piknik). Büyükler de söz verip katkı yapar |
| Evin Sağlığı | Kombi, filtre, kireç, araç muayenesi gibi bakım takvimi ve hatırlatmalar |
| İyilik Kovanı | Geri dönüşüm, bağış, komşuya yardım hedefleri; dost kovanlarla ortak |
| Beceri Yolu | Yaşa göre beceri haritası ("kendi kahvaltısını hazırlıyor") |

**Keşif sistemi:** Her özelliğin ilk açılışta kısa bir tanıtımı ve her ekranda bir "Bu ne işe yarar?" düğmesi olur. Sosyal sekmesinde bir "Keşfet" listesi tüm özellikleri ve kullanılıp kullanılmadığını gösterir. Böylece "1 yıldır kullanıyorum ama bunu bilmiyordum" olmaz.

## Aşama 3: Zamana duyarlı temalar ve animasyon

- Tarihe göre kendiliğinden açılıp kapanan tema altyapısı. İlk tema: Yılbaşı (1 Aralık – 7 Ocak).
- Kar yağışı, ağaç süsleri; ağaca dokununca ağaç sallanır, kar dökülür, zil çalar. Vız açılışta ekranda vızıldayarak uçup yerine konar.
- Telefonu yormaması için: az sayıda parçacık; animasyonlar ekran kartında çalışır. Telefonun "hareketi azalt" ve düşük güç modlarına uyulur, ses ayardan kapatılabilir.
- Sonraki temalar (ülkeye göre): Ramazan Bayramı, Paskalya, Bahar, Yaz tatili.

## Aşama 4: Vız (yapay zekâ)

- Senden: Anthropic anahtarı ve harcama limiti (şu an 5 dolar).
- Günlük bütçe sınırı ve aile başı aylık sınır zaten yazılı. Önce sadece senin kovanında açılır.

## Aşama 5: Ödeme (RevenueCat) — kod hazır, hesap kurulumu bekliyor (bkz. yayin-rehberi.md)

- Senden:
  - Apple Developer hesabı (yıllık 99 dolar).
  - App Store Connect'te abonelik ürünleri (aylık ve yıllık Aile+).
  - RevenueCat hesabı.
- Fiyatlar ülkeye göre: TRY, EUR, USD, GBP, NOK, SEK, CHF. Apple'ın fiyat basamakları kullanılır.
- Kod tarafında olacaklar:
  - RevenueCat'in uygulama içi kütüphanesi.
  - Satın alma ekranı ve "satın alımları geri yükle" düğmesi.
  - Webhook'un yayına alınması (fonksiyon hazır, henüz yayında değil).
  - Aile+ yetkisinin sunucuda kontrolü.
- Bu aşamadan itibaren uygulama Expo Go ile değil, gerçek derlemeyle (EAS) test edilir.

## Aşama 6: Yayına hazırlık — kod hazır (hesap silme, yasal sayfalar, Sentry, EAS), mağaza formları bekliyor

**App Store zorunlulukları:**
- Uygulama içinden hesap silme.
- Gizlilik politikası ve kullanım koşulları (TR, EN, DE).
- Sign in with Apple (Google ile giriş eklenirse zorunlu).
- Yaş derecelendirmesi.
- Uygulama "Çocuklar" kategorisine **konmaz**; ebeveyn uygulaması olarak yayınlanır, çünkü o kategorinin kuralları çok daha sıkı.

**Teknik:**
- EAS derlemesi, TestFlight ve gerçek telefon bildirimleri.
- Hata takibi (Sentry).
- Gizliliğe saygılı kullanım istatistiği.
- Derin bağlantılar (davet kodu linki).

**Mağaza:**
- Üç dilde mağaza sayfası, ekran görüntüleri ve kısa video.

**Hukuk:**
- KVKK ve GDPR açısından hukukçu görüşü (çocuk verisi ve sosyal alan).
- "Homeaner" için marka başvurusu.
