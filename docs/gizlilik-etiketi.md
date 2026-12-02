# App Store gizlilik etiketi, yaş derecelendirmesi ve kategori

App Store Connect > uygulama > **App Privacy** formunda bu cevapları gir. Bunlar `src/legal/content.json` içindeki gizlilik politikasıyla birebir uyumludur; birini değiştirirsen ötekini de değiştir.

## Takip (Tracking)
**Hayır.** Uygulama reklam kimliği kullanmaz, reklam SDK'sı yoktur, kullanıcıyı başka uygulamalarda izlemez. "App Tracking Transparency" penceresi gerekmez.

## Toplanan veri türleri

| Apple kategorisi | Veri | Kullanıcıya bağlı mı | Amaç |
|---|---|---|---|
| Contact Info | E-posta adresi | Evet | Uygulama işlevi (hesap, şifre yenileme) |
| Contact Info | Ad (görünen ad) | Evet | Uygulama işlevi |
| User Content | Fotoğraflar (görev kanıtı) | Evet | Uygulama işlevi |
| User Content | Diğer kullanıcı içeriği (görev başlığı, takma ad) | Evet | Uygulama işlevi |
| Identifiers | Kullanıcı kimliği, cihaz kimliği (bildirim anahtarı) | Evet | Uygulama işlevi (bildirim) |
| Purchases | Satın alma geçmişi (abonelik durumu) | Evet | Uygulama işlevi |
| Diagnostics | Çökme verisi | **Hayır** (kullanıcı bilgisi atılır) | Uygulama işlevi (hata düzeltme) |

Toplanmayanlar: konum, kişiler, tarama/arama geçmişi, finansal bilgi (kart bilgisini Apple tutar), sağlık, hassas bilgi, kullanım analitiği, reklam verisi.

Üçüncü taraflar (Apple formunda "üçüncü taraf veri toplayanlar" sorusuna dürüst cevap): Supabase (barındırma), RevenueCat (abonelik), Expo (bildirim iletimi), Sentry (hata izleme), Anthropic (yalnızca Vız açıkken, fotoğraf kontrolü için).

## Yaş derecelendirmesi
- Şiddet, cinsellik, kumar, alkol/uyuşturucu, korku, küfür: **hepsi Hayır**
- Sınırsız web erişimi: **Hayır**
- Kullanıcı tarafından üretilen içerik: takma ad lig listesinde görünür → **"Evet, sınırlı"** işaretle (bildirme düğmesi ve iletişim bilgisi filtresi var). Apple sonucu 12+ ya da 13+ olarak verebilir; kabul et.
- Kategori: **Lifestyle** (birincil), **Productivity** (ikincil). **Made for Kids: Hayır.**

## Çocuk verisi
Çocuk profilini yalnızca ebeveyn açar. Çocuğa ait e-posta/şifre yoktur. Bunu inceleme notunda ve `docs/topluluk-ilkeleri.md` içinde belirttik.

## Dışa aktarım uyumu (Export compliance)
`ITSAppUsesNonExemptEncryption = false` ayarlıdır. Yalnızca standart HTTPS kullanılır; ek şifreleme belgesi gerekmez.
