// Yasal belgelerden mağaza için web sayfaları üretir: site/ klasörü (gizlilik, şartlar, KVKK, çocuk gizliliği, destek).
// App Store Connect'te "Gizlilik Politikası URL'si" ve "Destek URL'si" istenir; bu klasör herhangi bir ücretsiz
// statik barındırmaya (Cloudflare Pages, Netlify, GitHub Pages) olduğu gibi yüklenebilir.
// Kullanım: npm run gen:legal-site
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = JSON.parse(readFileSync(path.join(root, 'src/legal/content.json'), 'utf8'));

// .env içindeki (açık) değerleri oku
const env = { ...process.env };
const envFile = path.join(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in env && env[m[1]])) env[m[1]] = m[2].trim();
  }
}
const contact = {
  controller: env.EXPO_PUBLIC_LEGAL_CONTROLLER || 'Homeaner',
  email: env.EXPO_PUBLIC_SUPPORT_EMAIL || '[iletişim e-postası]',
};
const fill = (s) => s.replaceAll('{controller}', contact.controller).replaceAll('{email}', contact.email);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SLUG = { privacy: 'privacy', terms: 'terms', kvkk: 'kvkk', children: 'children', support: 'support' };
const LANGS = { tr: 'Türkçe', en: 'English', de: 'Deutsch' };
const SUPPORT = {
  tr: { title: 'Destek', sections: [
    { h: 'Bize ulaşın', p: ['Sorularınız için: {email}'] },
    { h: 'Hesabımı nasıl silerim?', p: ['Uygulamada Profil > Hesabımı sil. Bu işlem hesabınızı ve (kovanda tek ebeveynseniz) kovanınızı kalıcı olarak siler.'] },
    { h: 'Aboneliği nasıl iptal ederim?', p: ['iPhone: Ayarlar > Apple Kimliğiniz > Abonelikler > Homeaner. Silme işlemi aboneliği iptal etmez; mağazadan ayrıca iptal edin.'] },
    { h: 'Şifremi unuttum', p: ['Giriş ekranında "Şifremi unuttum"a dokunun; e-postanıza yenileme bağlantısı gelir.'] },
  ] },
  en: { title: 'Support', sections: [
    { h: 'Contact us', p: ['Questions: {email}'] },
    { h: 'How do I delete my account?', p: ['In the app: Profile > Delete my account. This permanently deletes your account and, if you are the only parent, your hive.'] },
    { h: 'How do I cancel my subscription?', p: ['iPhone: Settings > your Apple ID > Subscriptions > Homeaner. Deleting your account does not cancel a subscription; cancel it in the store too.'] },
    { h: 'I forgot my password', p: ['Tap "Forgot password" on the sign-in screen; a reset link is sent to your email.'] },
  ] },
  de: { title: 'Support', sections: [
    { h: 'Kontakt', p: ['Fragen an: {email}'] },
    { h: 'Wie lösche ich mein Konto?', p: ['In der App: Profil > Konto löschen. Das löscht Ihr Konto und, falls Sie das einzige Elternteil sind, Ihren Stock endgültig.'] },
    { h: 'Wie kündige ich mein Abo?', p: ['iPhone: Einstellungen > Ihre Apple-ID > Abonnements > Homeaner. Das Löschen des Kontos kündigt kein Abo; kündigen Sie es zusätzlich im Store.'] },
    { h: 'Ich habe mein Passwort vergessen', p: ['Tippen Sie auf dem Anmeldebildschirm auf „Passwort vergessen“; ein Link zum Zurücksetzen kommt per E-Mail.'] },
  ] },
};

const css = `body{font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;max-width:720px;margin:0 auto;padding:24px;color:#2b2430;background:#fff9ec}
h1{font-size:28px;margin:8px 0 4px}h2{font-size:18px;margin:28px 0 6px}p{margin:6px 0}a{color:#b86e00}
nav{display:flex;gap:12px;flex-wrap:wrap;margin:12px 0 24px;font-size:14px}.ver{color:#7a6f80;font-size:13px}
@media (prefers-color-scheme:dark){body{background:#1b171f;color:#f3ecf7}a{color:#ffc531}.ver{color:#a99db0}}`;

function page(lang, key, title, sections, version) {
  const links = [...['privacy', 'terms', 'kvkk', 'children'].map((d) => [d, content.docs[d][lang].title]), ['support', SUPPORT[lang].title]]
    .map(([d, tt]) => `<a href="${SLUG[d]}.html">${esc(tt)}</a>`).join('');
  const langs = Object.entries(LANGS).map(([l, n]) => (l === lang ? `<b>${n}</b>` : `<a href="../${l}/${SLUG[key]}.html">${n}</a>`)).join(' · ');
  const body = sections.map((s) => `<h2>${esc(s.h)}</h2>${s.p.map((x) => `<p>${esc(fill(x))}</p>`).join('')}`).join('');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Homeaner</title><style>${css}</style></head><body><p>${langs}</p><nav>${links}</nav><h1>${esc(title)}</h1><p class="ver">Homeaner · ${version}</p>${body}</body></html>`;
}

const out = path.join(root, 'site');
rmSync(out, { recursive: true, force: true });
for (const lang of Object.keys(LANGS)) {
  mkdirSync(path.join(out, lang), { recursive: true });
  for (const d of ['privacy', 'terms', 'kvkk', 'children']) {
    const doc = content.docs[d][lang];
    writeFileSync(path.join(out, lang, `${SLUG[d]}.html`), page(lang, d, doc.title, doc.sections, content.version));
  }
  writeFileSync(path.join(out, lang, 'support.html'), page(lang, 'support', SUPPORT[lang].title, SUPPORT[lang].sections, content.version));
}
const index = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Homeaner</title><style>${css}</style></head><body><h1>Homeaner</h1>${Object.entries(LANGS)
  .map(([l, n]) => `<h2>${n}</h2><nav>${['privacy', 'terms', 'kvkk', 'children', 'support'].map((d) => `<a href="${l}/${SLUG[d]}.html">${esc(d === 'support' ? SUPPORT[l].title : content.docs[d][l].title)}</a>`).join('')}</nav>`)
  .join('')}</body></html>`;
writeFileSync(path.join(out, 'index.html'), index);
console.log(`site/ hazır: ${Object.keys(LANGS).length} dil x 5 sayfa + index.html`);
if (contact.email.startsWith('[')) console.log('UYARI: EXPO_PUBLIC_SUPPORT_EMAIL boş; sayfalarda yer tutucu görünüyor.');
