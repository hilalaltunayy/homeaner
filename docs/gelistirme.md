# Geliştirici rehberi

[← Ana sayfa](../README.md)

Ailenin ev görevlerini paylaştığı, yapılan işin fotoğrafla kanıtlandığı ve emeğin "bal" puanıyla ödüllendirildiği aile uygulaması. Tek kod tabanı: iOS, Android ve web.

## Hızlı başlangıç

```powershell
npm install
npm run web
```

`.env` dosyası yoksa uygulama **demo modunda** açılır: örnek "Yılmaz Kovanı" ile bütün ekranlar gezilebilir, değişiklikler bellekte kalır.

Telefonda denemek için `npx expo start` çalıştırıp QR kodu Expo Go ile okut. Kamera ve RevenueCat gibi yerel modüller için ileride geliştirme derlemesi gerekecek (`npx eas-cli@latest build --profile development`).

## Testler

| Komut | Ne yapar |
|---|---|
| `npm run typecheck` | TypeScript tip kontrolü |
| `npm run test:unit` | Birim testleri (Vitest): çeviriler üç dilde eksiksiz mi, hata kodlarının karşılığı var mı, kaydırma kararı, cihaz kodu, Vız ağız şekilleri |
| `npm run test:db` | Veritabanı testleri: şema gerçek bir Postgres motorunda (PGlite, Docker gerekmez) kurulur; aile izolasyonu, hile koruması, plan sınırları, PIN, çocuk cihazı, arşivleme, bildirimler, tekrarlayan görev, hatırlatma, ödül isteği ve onayı, hedef, seri, rozetler, sosyal ağ ve sahte onay kuralları |
| `npm run test:e2e` | Uçtan uca testler (Playwright): uygulama kurulu Chrome'da telefon ve masaüstü boyutunda açılır, insan gibi tıklanır. Demo modunda çalışır, gerçek veritabanına dokunmaz |
| `npm test` | Tip kontrolü + birim + veritabanı testleri |
| `npm run check:supabase` | Canlı Supabase bağlantısı ve güvenlik kontrolü |

Bir şey değiştirdiğinde ilgili testleri çalıştır; hepsi geçmeden Supabase'e gönderme.

## Çocuklar

- **Çocuk ekleme:** Kovan sekmesi → Çocuk ekle. E-posta gerekmez.
- **Çocuk modu:** Ebeveyn telefonunu çocuğa verirken üyenin sayfasından açılır. Çıkmak için ebeveyn PIN'i gerekir (5 yanlışta 5 dakika kilit). Uygulama kapanıp açılsa da kilit kalır.
- **Çocuğun kendi cihazı:** Ebeveyn üyenin sayfasında 15 dakikalık 6 haneli kod üretir (QR olarak da gösterilir). Çocuk cihazında giriş ekranı → Çocuk cihazı → kodu yaz ya da okut. Arkada `child-device` sunucu fonksiyonu çocuk için şifresi kimsenin bilmediği bir cihaz hesabı açar.

## Supabase'i bağlamak

1. [supabase.com](https://supabase.com) üzerinde yeni proje aç.
2. `.env.example` dosyasını `.env` olarak kopyala, proje URL'sini ve anon anahtarını gir.
3. Şemayı yükle:
   ```powershell
   npx supabase login
   npx supabase link --project-ref <proje-ref>
   npx supabase db push
   ```
4. Zamanlanmış işlerin anahtarını Vault'a koy (SQL editöründe bir kez; anahtar koda ve GitHub'a girmez):
   ```sql
   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret');
   select vault.create_secret('https://<proje-ref>.supabase.co', 'project_url');
   ```
   Göçler `pg_cron` / `pg_net` ile şu işleri kendisi kurar: süresi dolan görevler + hatırlatma + tekrar (10 dakikada bir),
   telefon bildirimi (her dakika, sadece bekleyen varsa), kanıt fotoğrafı temizliği (her gece 03:30 UTC).
5. Fonksiyonları yayınla (Vız 5. adımda açılacak; o zaman `ANTHROPIC_API_KEY` gizli değişken olarak girilir):
   ```powershell
   npx supabase functions deploy child-device send-push proof-cleanup
   npx supabase secrets set ANTHROPIC_API_KEY=<anahtar> REVENUECAT_WEBHOOK_SECRET=<rastgele-uzun-metin> AI_FREE_DAILY_BUDGET_USD=0.5
   npx supabase functions deploy ai-gateway revenuecat-webhook
   ```
   `AI_FREE_DAILY_BUDGET_USD`: ücretsiz ailelerin toplam günlük Vız bütçesi. Aşılırsa Vız ücretsizlere ertesi güne kadar ara verir; ödeyen aileler etkilenmez.
   Uygulamada Vız'ı açmak için `.env` içine `EXPO_PUBLIC_VIZ_ENABLED=1` eklenir.

## Bildirimler, hatırlatma ve tekrarlayan görevler

- **Bildirim kutusu:** Ana sayfadaki zil. Görev atanınca, ortaya atılınca, üstlenilince, kanıt gelince, onay / tekrar dene / ceza olunca ve yeni biri kovana katılınca ilgili kişilere düşer. İşlemi yapan kişiye kendi bildirimi gelmez.
- **Telefon bildirimi:** Aynı bildirimler alıcının dilinde (TR / EN / DE) Expo Push ile gider (`send-push`). Metinler `src/i18n/strings.ts` içindeki `n_*` anahtarlarından `npm run gen:push-texts` ile üretilir. Telefona gitmesi için uygulamanın EAS projesiyle derlenmiş olması gerekir (6. adım); web'de ve Expo Go'da atlanır.
- **Hatırlatma:** Son saate 1 saatten az kala görevi alan kişiye bir kez.
- **Tekrarlayan görev (Aile+):** Her gün / hafta içi / seçilen günler + saat. Bir sefer kapanınca (onay, ceza, af, kimse almadı) bir sonraki kovanın saat diliminde otomatik gelir. Görev sayfasından durdurulur.
- **Canlı güncelleme:** Bir kişi görev ekleyince / onaylayınca diğerlerinin ekranı kendiliğinden yenilenir (Supabase Realtime).

## Kavanoz, ödüller, hedefler ve rozetler

- **Kavanoz:** Her çocuğun balı, karşılığı, onay bekleyen isteklere ayrılan bal, bu haftaki görev sayısı ve serisi. Bal sadece defterdir; uygulama gerçek para tutmaz.
- **Ödül mağazası:** Ebeveyn ödül ekler, düzenler, kaldırır (hazır fikirlerle). Çocuk balı yetiyorsa "İste" der; bal hemen ayrılır (aynı balla iki ödül istenemez), ebeveyn onaylayınca kavanozdan düşer. Reddedilen ya da geri çekilen istekte bal düşmez.
- **Ekstra bal / düzeltme:** Ebeveyn bir çocuğa bal verebilir ya da düzeltme yapabilir; düzeltme bakiyeyi eksiye düşüremez.
- **Birikim hedefi:** Kişi başına bir hedef. Bal hedefe ulaşınca hem çocuğa hem ebeveynlere bildirim gider.
- **Seri:** Art arda en az bir görev yapılan günler (görevin yapıldığı gün, kovanın saat diliminde). Bugün henüz görev yoksa seri dünden devam eder.
- **Rozetler:** 11 rozet (ilk görev, 10/50/100 görev, 3/7/30 gün seri, 100/500 bal birikim, ilk ödül, hedef). Kurallar veritabanında (`private.check_progress`) ve uygulamada (`src/lib/badges.ts`) aynıdır; birim testi ikisinin ayrışmasını engeller.

## Sosyal: Kovan Puanı, dost kovanlar, lig

Amaç ve kurallar: [docs/topluluk-ilkeleri.md](topluluk-ilkeleri.md).

- **Kovan Puanı (0–100):** 50 biten görevler + 30 herkesin katılımı + 20 düzenlilik. Bal miktarından bağımsız. Aileye her zaman görünür.
- **Doğrulanmış puan:** Başka ailelerin gördüğü puan; sahte onaya karşı kuralları geçen görevler.
- **Mevsimlik etkinlikler:** `social_events` tablosu. Yeni etkinlik için satır ekle, `event_<id>` metnini üç dilde yaz ve `src/lib/social.ts` listesini güncelle.
- **Birlikte hedefler:** Hazır tema, görev sayısı ve süre; tek aile ya da dostlarla.
- **Dost kovanlar, tebrik, ilk 10 ligi:** Ebeveyn Kovan Sözü'nü kabul edince açılır. Lig önbelleği 15 dakikada bir yenilenir (`sosyal-skor`).
- **Paylaşım kartı:** Kişi adı içermez; şimdilik metin paylaşılır (görsel dışa aktarma telefon derlemesiyle).

## Deneme (demo) aileleri

Canlı veritabanında, gerçek kullanıcılardan yalıtılmış 10 demo kovan vardır (`families.sandbox = true`):
ayrı lig, ayrı dost kodu alanı, ayrı takma ad alanı. Giriş bilgileri yalnızca yerel `demo-hesaplar.local.md` dosyasındadır (GitHub'a gitmez).

| Komut (Supabase SQL) | Ne yapar |
|---|---|
| `select seed_sandbox('<şifre>');` | 10 aileyi 1–4 haftalık geçmişle üretir |
| `select check_sandbox();` | Kovan Puanı, doğrulama, kavanoz, seri, rozet, etkinlik, birlikte hedef ve ligi bağımsız yeniden hesaplar; `failures` boş olmalı |
| `select purge_sandbox();` | Tüm demo aileleri ve hesapları siler (**yayından önce çalıştırılmalı**) |

Demo görevlerin fotoğraf dosyası yoktur; uygulama "Demo fotoğraf" yer tutucusu gösterir.

## Plan sınırları

| | Ücretsiz | Deneme (7 gün, yıllık plan) | Aile+ |
|---|---|---|---|
| Kovan üyesi | 2 | sınırsız | sınırsız |
| Aynı anda açık görev | 8 | sınırsız | sınırsız |
| Vız fotoğraf kontrolü / ay | 3 | 20 | 200 |
| Vız mesajı / ay | 10 | 50 | 300 |

Sınırlar iki yerde tutulur ve birlikte değiştirilmelidir: veritabanı (`free_member_limit`, `free_open_task_limit`) ve `supabase/functions/ai-gateway/index.ts` (`LIMITS`).

## Logo ve ikonlar

Logo kaynağı `assets/brand/viz-mark.svg`. Mağaza ikonları (App Store 1024, Android adaptif ön/arka plan ve monokrom, favicon, açılış ekranı) bundan üretilir:

```powershell
npm i -D sharp
node scripts/brand-assets.mjs
```

Ev işi ikonları `src/components/icons.tsx` içinde (40 ikon, aynı çizim kuralları). Vız karakteri `src/components/viz.tsx`.

## Diller

Arayüz Türkçe, İngilizce ve Almanca (`src/i18n/strings.ts`). Yeni metin önce `tr` sözlüğüne eklenir; `en` ve `de` eksikse TypeScript hata verir.

## Klasör yapısı

| Yol | İçerik |
|---|---|
| `src/app/` | Ekranlar (Expo Router). `(tabs)/` beş ana sekme; `gorev/` görev detayı ve yeni görev; `viz.tsx` asistan |
| `src/components/` | Ortak arayüz parçaları (`ui.tsx`), görev satırı, üst bar |
| `src/constants/theme.ts` | Renkler, yazı tipleri, boşluklar |
| `src/lib/repo.ts` | Veri katmanı: Supabase veya demo, ekranlar farkı bilmez |
| `src/providers/session.tsx` | Oturum, kovan, çocuk modu |
| `supabase/migrations/` | Tablolar, RLS kuralları, iş akışı fonksiyonları |
| `supabase/functions/ai-gateway` | Vız: fotoğraf kontrolü ve sohbet, kota ve maliyet takibi |
| `supabase/functions/revenuecat-webhook` | Abonelik değişikliklerini kovana yazar |
| `supabase/functions/proof-cleanup` | Saklama süresi dolan kanıt fotoğraflarını siler |
| `src/app/onay.tsx`, `src/app/ortada.tsx` | Kaydırarak karar: ebeveyn onay kuyruğu ve ortadaki görevleri üstlenme |

## Temel kurallar

- Bal ve görev durumu istemciden doğrudan yazılmaz; `create_task`, `submit_proof`, `decide_assignment` gibi veritabanı fonksiyonlarından geçer.
- `ledger_entries` değiştirilemez bir defterdir; bakiye hareketlerin toplamıdır.
- Uygulama gerçek para tutmaz. Kavanoz, ebeveynin verdiği parayı izleyen bir defterdir.
- Vız (yapay zekâ) öneri yapar; bal vermek ya da almak her zaman ebeveynin kararıdır.

## Yayın (App Store)

Her şeyin sırayla yapılacakları ve kimin yapacağı: [docs/yayin-rehberi.md](yayin-rehberi.md). İlerlemeyi görmek için `npm run check:launch`.

- **Yasal belgeler:** metinler `src/legal/content.json` (gizlilik, şartlar, KVKK, çocuk gizliliği; TR/EN/DE). Uygulama içinde `/yasal/<belge>`, mağaza için `npm run gen:legal-site` ile `site/` klasörü üretilir.
- **Hesabı silme:** Profil > Hesabımı sil → `delete-account` fonksiyonu → `delete_account_data` (tek ebeveynse kovan da silinir; başka ebeveyn varsa kovan sürer, ayrılan "Eski üye" olur).
- **Ödeme:** RevenueCat (`src/lib/purchases.ts`, `src/app/aile-plus.tsx`). Abonelik durumunun kaynağı sunucudur: RevenueCat → `revenuecat-webhook` → `entitlements`. appUserID = kovan kimliği.
- **Bildirme:** ligdeki takma ad "Bildir" ile `social_reports` tablosuna yazılır; yalnızca yönetici okur.
- **Hata izleme:** `EXPO_PUBLIC_SENTRY_DSN` varsa açılır; kişisel veri göndermez (`src/lib/monitoring.ts`).
- **Web sitesi:** `npm run gen:legal-site` yasal sayfaları `site/` klasörüne üretir; Vercel'deki `homeaner-site` projesinde yayınlanır (bkz. [yayin-rehberi.md](yayin-rehberi.md)). `npm run publish:site` GitHub Pages yedeğidir.
- **Hesap e-postaları:** metinler `scripts/gen-email-templates.mjs` (TR/EN/DE). Uygulama, kullanıcının dilini hesaba (`user_metadata.lang`) yazar; şablon o dilde gider, dil yoksa İngilizce.
- **README görselleri:** `npm run gen:readme-art` (`docs/readme/*.svg`).
- **Derleme:** `eas.json` (development, preview, production). Sentry kaynak haritası eklentisi yalnızca `SENTRY_AUTH_TOKEN` verilince eklenir (`app.config.js`).
