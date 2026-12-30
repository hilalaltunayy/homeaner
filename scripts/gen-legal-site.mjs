// Yasal belgelerden mağaza için web sayfaları üretir: site/ klasörü (gizlilik, şartlar, KVKK, çocuk gizliliği, destek).
// App Store Connect'te "Gizlilik Politikası URL'si" ve "Destek URL'si" istenir; bu klasör herhangi bir ücretsiz
// statik barındırmaya (Cloudflare Pages, Netlify, GitHub Pages) olduğu gibi yüklenebilir.
// Kullanım: npm run gen:legal-site
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

const css = `*{box-sizing:border-box}body{font:16px/1.65 system-ui,-apple-system,Segoe UI,sans-serif;margin:0;color:#2a2430;background:#fff9ec}
main{max-width:760px;margin:0 auto;padding:20px 20px 64px}.hero{display:block;width:100%;height:auto;border-radius:20px;margin-bottom:8px}
h1{font-size:30px;line-height:1.2;margin:20px 0 4px}h2{font-size:18px;margin:0 0 6px}p{margin:6px 0}a{color:#8a5a00}
section{background:#fff;border:1px solid #eadfc8;border-radius:16px;padding:18px 20px;margin-top:14px}
nav{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}nav a{background:#ffefc4;color:#2a2430;text-decoration:none;padding:8px 14px;border-radius:999px;font-size:14px;font-weight:600}nav a[aria-current]{background:#ffc531}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;font-size:14px}.top a.home{font-weight:800;font-size:18px;color:#2a2430;text-decoration:none}.ver{color:#6e6476;font-size:13px}
@media (prefers-color-scheme:dark){body{background:#1b171f;color:#f3ecf7}section{background:#26212b;border-color:#3a3340}a{color:#ffc531}.top a.home{color:#f3ecf7}nav a{background:#3a3340;color:#f3ecf7}nav a[aria-current]{background:#ffc531;color:#2a2430}.ver{color:#b3a7ba}}`;

function page(lang, key, title, sections, version) {
  const links = [...['privacy', 'terms', 'kvkk', 'children'].map((d) => [d, content.docs[d][lang].title]), ['support', SUPPORT[lang].title]]
    .map(([d, tt]) => `<a href="${SLUG[d]}.html"${d === key ? ' aria-current="page"' : ''}>${esc(tt)}</a>`).join('');
  const langs = Object.entries(LANGS).map(([l, n]) => (l === lang ? `<b>${n}</b>` : `<a href="../${l}/${SLUG[key]}.html">${n}</a>`)).join(' · ');
  const body = sections.map((s) => `<section><h2>${esc(s.h)}</h2>${s.p.map((x) => `<p>${esc(fill(x))}</p>`).join('')}</section>`).join('');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Homeaner</title><style>${css}</style></head><body><main><div class="top"><a class="home" href="../">🐝 Homeaner</a><span>${langs}</span></div><nav>${links}</nav><h1>${esc(title)}</h1><p class="ver">Homeaner · ${version}</p>${body}</main></body></html>`;
}

/** Kayıt e-postasındaki bağlantının açtığı sayfa. Adresteki oturum anahtarları hemen silinir, hiçbir yere gönderilmez. */
const CONFIRMED = {
  tr: ['E-postan onaylandı', 'Kovanın hazır. Homeaner uygulamasına dönüp giriş yapabilirsin.', 'Bağlantı geçersiz ya da süresi dolmuş', 'Uygulamada giriş yapmayı dene. Olmazsa yeniden kayıt ol; yeni bir bağlantı gönderilir.'],
  en: ['Your email is confirmed', 'Your hive is ready. Go back to the Homeaner app and sign in.', 'This link is invalid or expired', 'Try signing in in the app. If that fails, sign up again to get a new link.'],
  de: ['Deine E-Mail ist bestätigt', 'Dein Stock ist bereit. Geh zurück zur Homeaner-App und melde dich an.', 'Dieser Link ist ungültig oder abgelaufen', 'Versuche, dich in der App anzumelden. Falls das nicht klappt, registriere dich erneut.'],
};
const confirmed = (lang) => {
  const [title, text, badTitle, badText] = CONFIRMED[lang];
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)} · Homeaner</title><style>${css}</style></head><body><main><img class="hero" src="../hero${lang === 'tr' ? '' : '.en'}.svg" alt="Homeaner"><section id="ok"><h1>${esc(title)} ✓</h1><p>${esc(text)}</p></section><section id="bad" hidden><h1>${esc(badTitle)}</h1><p>${esc(badText)}</p></section></main><script>var h=location.hash+location.search;history.replaceState(null,'',location.pathname);if(/error/.test(h)){document.getElementById('ok').hidden=true;document.getElementById('bad').hidden=false}</script></body></html>`;
};

const out = path.join(root, 'site');
rmSync(out, { recursive: true, force: true });
for (const lang of Object.keys(LANGS)) {
  mkdirSync(path.join(out, lang), { recursive: true });
  for (const d of ['privacy', 'terms', 'kvkk', 'children']) {
    const doc = content.docs[d][lang];
    writeFileSync(path.join(out, lang, `${SLUG[d]}.html`), page(lang, d, doc.title, doc.sections, content.version));
  }
  writeFileSync(path.join(out, lang, 'confirmed.html'), confirmed(lang));
  writeFileSync(path.join(out, lang, 'support.html'), page(lang, 'support', SUPPORT[lang].title, SUPPORT[lang].sections, content.version));
}
const index = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Homeaner</title><style>${css}</style></head><body><main><img class="hero" src="hero.en.svg" alt="Homeaner">${Object.entries(LANGS)
  .map(([l, n]) => `<section><h2>${n}</h2><nav>${['privacy', 'terms', 'kvkk', 'children', 'support'].map((d) => `<a href="${l}/${SLUG[d]}.html">${esc(d === 'support' ? SUPPORT[l].title : content.docs[d][l].title)}</a>`).join('')}</nav></section>`)
  .join('')}</main></body></html>`;
writeFileSync(path.join(out, 'index.html'), index);
for (const f of ['hero.svg', 'hero.en.svg']) copyFileSync(path.join(root, 'docs/readme', f), path.join(out, f));
writeFileSync(path.join(out, '.nojekyll'), '');
copyFileSync(path.join(root, 'scripts/site-vercel.json'), path.join(out, 'vercel.json'));
if (env.SITE_DOMAIN) writeFileSync(path.join(out, 'CNAME'), `${env.SITE_DOMAIN}\n`);
console.log(`site/ hazır: ${Object.keys(LANGS).length} dil x 6 sayfa + index.html`);
if (contact.email.startsWith('[')) console.log('UYARI: EXPO_PUBLIC_SUPPORT_EMAIL boş; sayfalarda yer tutucu görünüyor.');
