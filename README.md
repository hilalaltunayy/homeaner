# Homeaner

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
| `npm run test:db` | Veritabanı testleri: şema gerçek bir Postgres motorunda (PGlite, Docker gerekmez) kurulur; aile izolasyonu, hile koruması, plan sınırları, PIN, çocuk cihazı, arşivleme |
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
4. Gizli değişkenleri gir ve fonksiyonları yayınla:
   ```powershell
   npx supabase secrets set ANTHROPIC_API_KEY=<anahtar> REVENUECAT_WEBHOOK_SECRET=<rastgele-uzun-metin> CRON_SECRET=<rastgele-uzun-metin> AI_FREE_DAILY_BUDGET_USD=0.5
   npx supabase functions deploy ai-gateway
   npx supabase functions deploy revenuecat-webhook
   npx supabase functions deploy proof-cleanup
   ```
   `AI_FREE_DAILY_BUDGET_USD`: ücretsiz ailelerin toplam günlük Vız bütçesi. Aşılırsa Vız ücretsizlere ertesi güne kadar ara verir; ödeyen aileler etkilenmez.
5. Zamanlanmış işler (Supabase SQL editöründe `pg_cron` ve `pg_net` eklentilerini açıp):
   ```sql
   -- Süresi dolan görevler ve ceza: 10 dakikada bir
   select cron.schedule('gorev-suresi', '*/10 * * * *', $$select public.process_overdue()$$);
   -- Kanıt fotoğrafı temizliği: her gece 03:00
   select cron.schedule('kanit-temizligi', '0 3 * * *', $$
     select net.http_post(
       url := 'https://<proje-ref>.supabase.co/functions/v1/proof-cleanup',
       headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>')
     )
   $$);
   ```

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
