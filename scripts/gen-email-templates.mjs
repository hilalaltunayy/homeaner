// Supabase hesap e-postalarını üretir: supabase/templates/*.html ve subjects.json. Tek şablon üç dili de içerir;
// Supabase, hesabın dilini (user_metadata.lang, uygulama yazar) görüp doğru bölümü gönderir. Dil bilinmiyorsa İngilizce.
// Kullanım: npm run gen:emails → çıkanları Supabase > Authentication > Emails'e yapıştır (özel SMTP bağlı olmalı).
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'templates');

const MAILS = {
  confirmation: {
    url: '{{ .ConfirmationURL }}',
    tr: ['Homeaner: E-postanı onayla', 'Kovana hoş geldin!', 'Hesabını açmak için e-posta adresini onayla.', 'E-postamı onayla', 'Bu hesabı sen açmadıysan bu e-postayı yok sayabilirsin.'],
    en: ['Homeaner: Confirm your email', 'Welcome to the hive!', 'Confirm your email address to open your account.', 'Confirm my email', 'If you did not create this account, you can ignore this email.'],
    de: ['Homeaner: E-Mail bestätigen', 'Willkommen im Stock!', 'Bestätige deine E-Mail-Adresse, um dein Konto zu öffnen.', 'E-Mail bestätigen', 'Wenn du dieses Konto nicht erstellt hast, kannst du diese E-Mail ignorieren.'],
  },
  recovery: {
    url: '{{ .ConfirmationURL }}',
    tr: ['Homeaner: Şifreni yenile', 'Yeni şifre zamanı', 'Yeni bir şifre belirlemek için düğmeye dokun. Bağlantı bir kez kullanılır ve kısa süre geçerlidir.', 'Şifremi yenile', 'Bunu sen istemediysen bir şey yapmana gerek yok; şifren aynı kalır.'],
    en: ['Homeaner: Reset your password', 'Time for a new password', 'Tap the button to set a new password. The link works once and expires soon.', 'Reset my password', 'If you did not ask for this, do nothing; your password stays the same.'],
    de: ['Homeaner: Passwort zurücksetzen', 'Zeit für ein neues Passwort', 'Tippe auf den Knopf, um ein neues Passwort festzulegen. Der Link gilt einmal und nur kurze Zeit.', 'Passwort zurücksetzen', 'Wenn du das nicht angefordert hast, musst du nichts tun; dein Passwort bleibt gleich.'],
  },
  email_change: {
    url: '{{ .ConfirmationURL }}',
    tr: ['Homeaner: Yeni e-postanı onayla', 'E-posta değişikliği', 'Hesabının yeni e-posta adresini onayla.', 'Yeni adresi onayla', 'Bunu sen istemediysen onaylama ve şifreni değiştir.'],
    en: ['Homeaner: Confirm your new email', 'Email change', 'Confirm the new email address for your account.', 'Confirm new address', 'If you did not ask for this, do not confirm it and change your password.'],
    de: ['Homeaner: Neue E-Mail bestätigen', 'E-Mail-Änderung', 'Bestätige die neue E-Mail-Adresse für dein Konto.', 'Neue Adresse bestätigen', 'Wenn du das nicht angefordert hast, bestätige es nicht und ändere dein Passwort.'],
  },
};

const is = (l) => `eq (printf "%v" .Data.lang) "${l}"`;
const pick = (tr, de, en) => `{{ if ${is('tr')} }}${tr}{{ else if ${is('de')} }}${de}{{ else }}${en}{{ end }}`;
const FOOT = { tr: 'Homeaner · Ailenin ev işleri, birlikte', en: 'Homeaner · Family chores, together', de: 'Homeaner · Haushalt, gemeinsam' };

const body = (lang, [, title, text, cta, note], url) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" lang="${lang}" style="background:#FFF9EC;padding:32px 12px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2A2430">
<tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border:1px solid #EADFC8;border-radius:20px">
<tr><td style="background:#FFC531;border-radius:20px 20px 0 0;padding:20px 28px;font-size:20px;font-weight:800">🐝 Homeaner</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:22px">${title}</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5">${text}</p>
<a href="${url}" style="display:inline-block;background:#FFC531;color:#2A2430;text-decoration:none;font-weight:700;font-size:16px;padding:14px 24px;border-radius:14px">${cta}</a>
<p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#6E6476">${note}</p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#6E6476">${FOOT[lang]}</p></td></tr></table>`;

mkdirSync(out, { recursive: true });
const subjects = {};
for (const [name, m] of Object.entries(MAILS)) {
  subjects[name] = pick(m.tr[0], m.de[0], m.en[0]);
  writeFileSync(path.join(out, `${name}.html`), `${pick(body('tr', m.tr, m.url), body('de', m.de, m.url), body('en', m.en, m.url))}\n`);
}
writeFileSync(path.join(out, 'subjects.json'), `${JSON.stringify(subjects, null, 2)}\n`);
console.log(`supabase/templates hazır: ${Object.keys(MAILS).length} e-posta x 3 dil`);
