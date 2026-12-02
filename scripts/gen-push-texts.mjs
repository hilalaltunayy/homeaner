// Telefon bildirimi metinlerini uygulamanın çeviri dosyasından (src/i18n/strings.ts) üretir.
// Böylece sunucudaki bildirim metni ile uygulamadaki metin hiçbir zaman ayrışmaz.
// Kullanım: npm run gen:push-texts   (birim testi, dosya güncel değilse hata verir)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function buildPushTexts() {
  const { dictionaries } = await import(pathToFileURL(path.join(root, 'src/i18n/strings.ts')).href);
  const out = {};
  for (const [lang, dict] of Object.entries(dictionaries)) {
    out[lang] = Object.fromEntries(Object.entries(dict).filter(([k]) => /^(n|badge|cheer|event|skill)_/.test(k)));
  }
  return (
    '// BU DOSYA OTOMATİK ÜRETİLİR. Elle değiştirme: npm run gen:push-texts\n' +
    '// Kaynak: src/i18n/strings.ts (n_*, badge_*, cheer_* ve event_* anahtarları)\n' +
    `export const PUSH_TEXTS: Record<string, Record<string, string>> = ${JSON.stringify(out, null, 2)};\n`
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.join(root, 'supabase/functions/_shared/push-texts.ts');
  writeFileSync(file, await buildPushTexts());
  console.log('yazıldı:', path.relative(root, file));
}
