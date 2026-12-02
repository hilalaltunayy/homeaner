// Yayına hazır mıyız? Eksikleri listeler. Gizli bir değer okumaz/yazmaz; yalnızca "dolu mu" bakar.
// Kullanım: npm run check:launch
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env };
const envFile = path.join(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].trim();
  }
}
const app = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const rows = []; // [durum, başlık, not]
const add = (ok, title, hint, level = 'blocker') => rows.push([ok ? 'ok' : level, title, ok ? '' : hint]);

// 1) Kodun kendisi
add(Boolean(app.ios?.bundleIdentifier), 'iOS paket kimliği', 'app.json > ios.bundleIdentifier');
add(existsSync(path.join(root, 'eas.json')), 'eas.json (derleme ayarı)', 'eas.json yok');
add(Boolean(app.extra?.eas?.projectId), 'EAS proje kimliği', '`npx eas-cli init` çalıştır (Expo hesabınla); app.json\'a projectId yazar. Bildirimler de buna bağlı.');
add(app.ios?.infoPlist?.ITSAppUsesNonExemptEncryption === false, 'Şifreleme beyanı', 'ITSAppUsesNonExemptEncryption=false olmalı');
add(Boolean(app.ios?.privacyManifests), 'Apple gizlilik manifesti', 'ios.privacyManifests eksik');
add(existsSync(path.join(root, 'src/legal/content.json')), 'Yasal metinler', 'src/legal/content.json yok');

// 2) Senin gireceğin açık değerler (.env)
add(Boolean(env.EXPO_PUBLIC_SUPABASE_URL && env.EXPO_PUBLIC_SUPABASE_ANON_KEY), 'Supabase bağlantısı (.env)', 'EXPO_PUBLIC_SUPABASE_URL ve _ANON_KEY');
add(Boolean(env.EXPO_PUBLIC_LEGAL_CONTROLLER), 'Veri sorumlusu adı (yasal sayfalar)', 'EXPO_PUBLIC_LEGAL_CONTROLLER = adın ya da şirket adın');
add(Boolean(env.EXPO_PUBLIC_SUPPORT_EMAIL), 'Destek e-postası (yasal sayfalar)', 'EXPO_PUBLIC_SUPPORT_EMAIL');
add(Boolean(env.EXPO_PUBLIC_REVENUECAT_IOS_KEY), 'RevenueCat iOS genel anahtarı', 'EXPO_PUBLIC_REVENUECAT_IOS_KEY (appl_...)');
add(Boolean(env.EXPO_PUBLIC_SENTRY_DSN), 'Sentry DSN (hata izleme)', 'EXPO_PUBLIC_SENTRY_DSN', 'warn');
add(env.EXPO_PUBLIC_VIZ_ENABLED === '1', 'Vız açık mı', 'Anthropic anahtarı Supabase\'e girilince EXPO_PUBLIC_VIZ_ENABLED=1', 'warn');
add(existsSync(path.join(root, 'site/index.html')), 'Gizlilik/şartlar web sayfaları üretildi', '`npm run gen:legal-site`', 'warn');

// 3) Simge: App Store 1024x1024 ve saydamsız (alfa kanalsız) ister
const icon = path.join(root, app.icon ?? 'assets/images/icon.png');
if (existsSync(icon)) {
  const b = readFileSync(icon);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), colorType = b[25];
  add(w === 1024 && h === 1024, `Uygulama simgesi 1024x1024 (şu an ${w}x${h})`, 'Simgeyi 1024x1024 yap');
  add(colorType !== 6 && colorType !== 4, 'Uygulama simgesi saydam değil', 'PNG alfa kanalı var; App Store reddeder. Alfasız dışa aktar.');
} else add(false, 'Uygulama simgesi', 'dosya yok');

// 4) Canlı sunucu: fonksiyonlar yayında mı (yalnızca erişilebilirlik)
const base = env.EXPO_PUBLIC_SUPABASE_URL;
if (base) {
  for (const fn of ['delete-account', 'revenuecat-webhook', 'ai-gateway', 'send-push']) {
    try {
      const r = await fetch(`${base}/functions/v1/${fn}`, { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } });
      add(r.status !== 404, `Sunucu fonksiyonu yayında: ${fn}`, `${fn} bulunamadı (404)`);
    } catch {
      add(false, `Sunucu fonksiyonu erişilebilir: ${fn}`, 'ağ hatası', 'warn');
    }
  }
}

const icons = { ok: '✓', blocker: '✗', warn: '!' };
for (const [s, title, hint] of rows) console.log(`${icons[s]} ${title}${hint ? `\n    → ${hint}` : ''}`);
const blockers = rows.filter((r) => r[0] === 'blocker').length;
const warns = rows.filter((r) => r[0] === 'warn').length;
console.log(`\n${rows.length - blockers - warns}/${rows.length} hazır · ${blockers} engel · ${warns} uyarı`);
process.exit(blockers ? 1 : 0);
