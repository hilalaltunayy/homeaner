# Her Yer Her Yerde

Ailenin ev görevlerini paylaştığı, yapılan işin fotoğrafla kanıtlandığı ve emeğin "bal" puanıyla ödüllendirildiği aile uygulaması. Tek kod tabanı: iOS, Android ve web.

## Hızlı başlangıç

```powershell
npm install
npm run web
```

`.env` dosyası yoksa uygulama **demo modunda** açılır: örnek "Yılmaz Kovanı" ile bütün ekranlar gezilebilir, değişiklikler bellekte kalır.

Telefonda denemek için `npx expo start` çalıştırıp QR kodu Expo Go ile okut. Kamera ve RevenueCat gibi yerel modüller için ileride geliştirme derlemesi gerekecek (`npx eas-cli@latest build --profile development`).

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
   npx supabase secrets set ANTHROPIC_API_KEY=<anahtar> REVENUECAT_WEBHOOK_SECRET=<rastgele-uzun-metin>
   npx supabase functions deploy ai-gateway
   npx supabase functions deploy revenuecat-webhook
   ```
5. Süresi dolan görevler için Supabase SQL editöründe pg_cron eklentisini açıp şunu çalıştır:
   ```sql
   select cron.schedule('gorev-suresi', '*/10 * * * *', $$select public.process_overdue()$$);
   ```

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

## Temel kurallar

- Bal ve görev durumu istemciden doğrudan yazılmaz; `create_task`, `submit_proof`, `decide_assignment` gibi veritabanı fonksiyonlarından geçer.
- `ledger_entries` değiştirilemez bir defterdir; bakiye hareketlerin toplamıdır.
- Uygulama gerçek para tutmaz. Kavanoz, ebeveynin verdiği parayı izleyen bir defterdir.
- Vız (yapay zekâ) öneri yapar; bal vermek ya da almak her zaman ebeveynin kararıdır.
