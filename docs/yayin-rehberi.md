# Homeaner yayın rehberi (App Store)

Bu rehber sırayla yapılacakları ve kimin yapacağını söyler. Kodla ilgili her şey hazır; kalan her şey **hesap açmak, anahtar girmek ve mağaza formlarını doldurmaktır**.
Her adımın yanında kutucuk var: bitirince `[x]` yap. İlerlemeyi görmek için: `npm run check:launch`.

> **Gizli anahtar kuralı:** Hiçbir gizli anahtarı (Anthropic, RevenueCat webhook, Apple `.p8`, Sentry auth token) sohbete yapıştırma, `.env` dosyasına da yazma.
> Onlar yalnızca Supabase, RevenueCat ve EAS panellerine girilir. `.env`'ye sadece **açık** değerler girilir (aşağıda hangileri olduğu yazıyor).

> **Hukuk notu:** `src/legal/content.json` içindeki metinler uygulamanın gerçek veri akışına göre yazılmış taslaklardır; avukat incelemesi değildir.
> Veri sorumlusu bilgisini (adın ya da şirketin) ve destek e-postanı mutlaka gir; çocuk verisi tuttuğun için ileride bir uzmana göstermeni yine de öneririm.

---

## Senin yapacakların, sırayla

### 1. Açık değerler (`.env`)
- [x] `EXPO_PUBLIC_LEGAL_CONTROLLER` ve `EXPO_PUBLIC_SUPPORT_EMAIL` yazıldı

### 2. Yasal sayfalar
- [x] Vercel'de yayında: https://homeaner-site.vercel.app (proje: `homeaner-site`, ücretsiz plan). Güncellemek için: `npm run gen:legal-site`, sonra `site/` klasörünü vercel.com/new üzerinden **Deploy to an existing project** ile yükle
- [ ] Kendi adresi: Vercel'e eklendi; Güzel Hosting DNS'inde `homeaner` için **CNAME → 20bfeabad49b942c.vercel-dns-017.com** kaydı bekleniyor
- [ ] App Store'a girilecek adresler: `https://homeaner.hilalaltunay.com/tr/privacy.html` (gizlilik) ve `https://homeaner.hilalaltunay.com/tr/support.html` (destek)

### 3. Hesaplar
- [ ] **Apple Developer Program** (yılda 99 USD): developer.apple.com/programs → Enroll. Bireysel hesapta mağazada **kendi adın**, şirket hesabında şirket adın görünür. Onay 1–3 gün sürebilir; 4 uygulamanın hepsi bu tek hesapla yayınlanır.
- [ ] **Expo hesabı** (ücretsiz): expo.dev
- [ ] **Sentry** (ücretsiz plan 5.000 olay/ay): sentry.io → yeni proje, platform "React Native" → **DSN**'i kopyala
- [x] **RevenueCat**: "Homeaner" projesi açıldı (30 Aralık 2026). Şimdilik deneme mağazası ürünleri bağlı; App Store ürünleri Apple hesabından sonra eklenecek

### 4. App Store Connect (Apple hesabı onaylanınca)
- [ ] Sözleşmeler: **Business > Agreements** altında "Paid Apps" sözleşmesini kabul et; banka ve vergi bilgilerini gir (abonelik geliri için zorunlu)
- [ ] **Apps > +** yeni uygulama: ad `Homeaner`, birincil dil Türkçe, paket kimliği `com.homeaner.app`, SKU `homeaner-ios`
  - Ad başkası tarafından alınmışsa `Homeaner: Aile Görevleri` gibi bir ad kullan
- [ ] **Abonelik grubu** oluştur: `Aile+`. İki ürün:

  | Ürün kimliği | Süre | Önerilen fiyat (Apple'ın en yakın basamağını seç) |
  |---|---|---|
  | `homeaner_aile_plus_monthly` | 1 ay | 3,99 EUR · 3,99 USD · 79,99 TRY · 3,49 GBP · 45 NOK · 45 SEK · 3,90 CHF |
  | `homeaner_aile_plus_yearly` | 1 yıl | 29,99 EUR · 29,99 USD · 599,99 TRY · 26,99 GBP · 329 NOK · 329 SEK · 29 CHF |

  Fiyatlar öneridir; kararı sen ver. Apple fiyatı ülke para birimine kendisi çevirir.
- [ ] Her ürüne üç dilde ad ve açıklama gir: `docs/magaza-metni.md` içinde hazır
- [ ] Her ürüne "İnceleme için ekran görüntüsü" yükle: uygulamada Profil > Aile+ ekranının görüntüsü
- [ ] **App Privacy**: `docs/gizlilik-etiketi.md` içindeki cevapları gir
- [ ] **Yaş derecelendirmesi** ve **kategori**: aynı dosyada
- [ ] **Çocuklar kategorisi seçme** (Made for Kids = Hayır): ebeveyn uygulaması olarak yayınlanır
- [ ] Mağaza metnini ve anahtar kelimeleri yapıştır: `docs/magaza-metni.md`
- [ ] Ekran görüntüleri: 6.9" iPhone için 1320x2868 (en az 3, en çok 10). Yol: `docs/magaza-metni.md` > Ekran görüntüsü listesi

### 5. RevenueCat
- [ ] Projeye iOS uygulaması ekle: paket kimliği `com.homeaner.app`
- [ ] App Store Connect > Users and Access > Integrations > **In-App Purchase** anahtarı oluştur; `.p8` dosyasını **doğrudan RevenueCat'e yükle** (RevenueCat panelinde "App Store Connect API" bölümü)
- [ ] **Products**: iki ürün kimliğini ekle (yukarıdaki tablo)
- [x] **Entitlements**: adı tam olarak `aile_plus` olan yetki oluştur, iki ürünü bağla
- [x] **Offerings**: `default` teklifi oluştur, **current** yap; paketler: Aylık (`$rc_monthly`) ve Yıllık (`$rc_annual`)
- [ ] **API keys** sayfasından iOS **Public SDK key**'i (`appl_...`) kopyala → `.env`'ye `EXPO_PUBLIC_REVENUECAT_IOS_KEY=` olarak yaz (bu anahtar açıktır, gizli değil)
- [ ] **Integrations > Webhooks > New**:
  - URL: `https://faexcvylwvmbwobjcezj.supabase.co/functions/v1/revenuecat-webhook`
  - Authorization header: `Bearer ` + kendi uydurduğun uzun rastgele bir metin (örn. parola yöneticisinde 40 karakter üret)
- [ ] Aynı rastgele metni Supabase'e gizli değişken olarak gir (yalnızca Supabase paneline): **Dashboard > Edge Functions > Secrets > Add** → ad `REVENUECAT_WEBHOOK_SECRET`, değer aynı metin
- [ ] Sandbox test hesabı: App Store Connect > Users and Access > **Sandbox testers** (bir e-posta ile sahte alıcı)

### 6. Vız (yapay zekâ) anahtarı: nasıl eklenir
Vız fotoğraf kontrolü ve sohbet `ai-gateway` fonksiyonundan geçer. Anahtar yalnızca sunucuda durur; uygulamada hiçbir anahtar yoktur.
- [x] console.anthropic.com > **API Keys** > yeni anahtar (adı `homeaner-viz`). Anahtarı kimseyle paylaşma
- [x] Aynı sitede **Limits** bölümünden aylık harcama limiti koy (öneri: 5 USD ile başla)
- [x] Supabase > **Edge Functions > Secrets > Add**: ad `ANTHROPIC_API_KEY`, değer az önceki anahtar
- [ ] İstersen: `AI_FREE_DAILY_BUDGET_USD` (ücretsiz ailelerin toplam günlük bütçesi, varsayılan 0.5) ve `AI_MODEL` (varsayılan `claude-haiku-5-5`)
- [x] `.env`'de `EXPO_PUBLIC_VIZ_ENABLED=1` (açık)
- [ ] Deneme: bir görev için fotoğraf gönder; ebeveyn ekranında Vız notu görünmeli. Harcamayı `ai_usage` tablosundan (Supabase > Table editor) izle

### 7. Supabase'i canlıya hazırla
- [x] Karar (30 Aralık 2026): **ücretsiz planla devam**; uygulama büyüyünce Pro plana geçilecek. Bilinmesi gereken: ücretsiz planda uzun süre kullanılmayan proje duraklar (panelden "Restore" ile açılır) ve otomatik yedek yoktur
- [ ] **Authentication > Sign In / Providers > Email**: "Leaked password protection"ı aç (Pro gerekir)
- [ ] **Authentication > URL Configuration**: Site URL = yasal sayfaların adresi (şu an `http://localhost:3000`; yayından önce değişmeli)
- [x] Redirect URLs: `homeaner://sifre-yenile` ve `http://localhost:8081/sifre-yenile` eklendi (30 Aralık 2026)
- [ ] **E-posta servisi (SMTP):** Resend hesabı aç, `hilalaltunay.com` alan adını doğrula, bilgileri Supabase > Authentication > Emails > SMTP Settings'e gir. Bağlanmadan yalnızca Supabase ekibindeki adreslere e-posta gider ve şablonlar düzenlenemez
- [ ] **Üç dilli e-postalar:** SMTP bağlanınca `supabase/templates` içindeki konu ve metinleri yapıştır (Confirm sign up, Reset password, Change email address). Kullanıcının uygulamadaki dilinde gider; dil bilinmiyorsa İngilizce
- [ ] Yedek: ücretsiz planda otomatik yedek yok; yayından sonra düzenli elle yedek al ya da Pro plana geç
- [ ] Haftada bir: `social_reports` tablosuna (bildirilen takma adlar) bak. Uygunsuz takma ad varsa: SQL Editor'de `update families set league_alias = null, visibility = 'private' where id = '<aile id>';`

### 8. İlk derleme ve TestFlight
Terminalde, proje klasöründe:

```powershell
npx eas-cli login
npx eas-cli init
```
- [ ] `init` sonrası `app.json` içine `extra.eas.projectId` yazılır (bildirimler için zorunlu). `npm run check:launch` bunu kontrol eder
- [ ] EAS ortam değişkenleri: açık değerleri EAS'a gir (derleme `.env`'yi görmez):
  ```powershell
  npx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_URL --value "<.env'deki değer>" --environment production --visibility plaintext
  ```
  Aynısını şunlar için yap: `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_LEGAL_CONTROLLER`, `EXPO_PUBLIC_SUPPORT_EMAIL`, `EXPO_PUBLIC_VIZ_ENABLED`
- [ ] Sentry kaynak haritası için (isteğe bağlı ama önerilir): `SENTRY_AUTH_TOKEN` (gizli!), `SENTRY_ORG`, `SENTRY_PROJECT` değerlerini EAS'a `--visibility secret` ile gir
- [ ] Derle: `npx eas-cli build --platform ios --profile production` (Apple hesabınla giriş ister; sertifika ve bildirim anahtarını EAS kendisi üretir)
- [ ] Gönder: `npx eas-cli submit --platform ios` → build TestFlight'a düşer
- [ ] TestFlight'ta kendi telefonunda **test listesini** yap (aşağıda)

### 9. İncelemeye gönder
- [ ] App Store Connect > uygulama sürümü > derlemeyi seç
- [ ] **App Review Information**: `docs/magaza-metni.md` > İnceleme notları metnini yapıştır; demo hesap e-postası ve şifresini forma yaz (yalnızca forma; bu rehbere değil)
- [ ] Abonelik ürünlerini sürümle birlikte incelemeye ekle
- [ ] "Submit for Review". İlk inceleme genelde 1–2 gün sürer. Reddedilirse mesajı oku; bu rehbere eklenecek en yaygın nedenler aşağıda

---

## TestFlight test listesi (kendi telefonunda)
- [ ] Kayıt: onay kutusu işaretlenmeden "Kayıt ol" kapalı; gizlilik/şartlar/KVKK bağlantıları açılıyor
- [ ] E-posta onayı ve giriş; "Şifremi unuttum" e-postası gelip uygulamayı açıyor, yeni şifre kaydediliyor
- [ ] Kovan kur, çocuk ekle, görev ver, fotoğrafla gönder, ebeveyn onayla; bal kavanoza düşüyor
- [ ] Çocuk cihazı: kodla bağlan (QR ve elle)
- [ ] Bildirim: görev verilince çocuğun telefonuna push geliyor
- [ ] Aile+: Profil > Aile+ > fiyatlar kendi para biriminde; **sandbox hesabıyla** satın al; birkaç saniye içinde "Aile+ aktif"; "Satın alımları geri yükle"
- [ ] Vız: anahtar girildiyse fotoğraf kontrolü sonucu geliyor
- [ ] Sosyal: aç, takma ad ver, lig; bir takma adı "Bildir"
- [ ] **Hesabımı sil** (deneme hesabıyla!): kovan ve veriler gidiyor, tekrar giriş yapılamıyor
- [ ] Dil: Türkçe, İngilizce, Almanca; açık ve koyu tema

## Reddedilme sebepleri ve çözümleri
| Sebep | Çözüm |
|---|---|
| 5.1.1(v) hesap silme yok | Var: Profil > Hesabımı sil. İnceleme notunda yolunu yaz |
| 3.1.2 abonelik bilgisi eksik | Paywall'da fiyat, süre, otomatik yenileme, gizlilik ve şartlar bağlantısı var; mağaza açıklamasına da şartlar bağlantısını ekle |
| 1.2 kullanıcı içeriği | Takma ad "Bildir" düğmesi, takma adda iletişim bilgisi (telefon, e-posta, adres) engelleniyor, dost kodu dışında yabancıyla iletişim yok; iletişim adresi yayınlı |
| 5.1.2 veri paylaşımı | Gizlilik etiketi ve politika uyumlu olmalı (`docs/gizlilik-etiketi.md`) |
| 2.1 çalışmayan demo | İnceleme notundaki demo hesap çalışmalı; kovanı dolu bırak |
| 4.8 Apple ile giriş | Yalnızca Google/Facebook gibi üçüncü taraf girişi eklenirse gerekir; şu an e-posta girişi var |

## Dört uygulamayı birlikte yayınlarken
- Apple Developer hesabı **tek**; her uygulama için ayrı: paket kimliği, App Store Connect kaydı, RevenueCat projesi, Sentry projesi, Supabase projesi, gizlilik sayfası
- Bu depo bir şablon gibi kullanılabilir: `src/legal`, `scripts/gen-legal-site.mjs`, `scripts/check-launch.mjs`, `eas.json` başka uygulamaya kopyalanır
- Aynı hafta 4 inceleme göndermek serbest; biri reddedilirse diğerlerini etkilemez

## Android (sonra)
Play Console hesabı (tek sefer 25 USD), Firebase projesi (bildirimler için `google-services.json`), RevenueCat'te Android uygulaması ve `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Kodda hazırdır; bu rehbere ayrı bir bölüm eklenecek.
