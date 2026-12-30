/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = path.resolve(__dirname, '../../supabase/templates');
const subjects = JSON.parse(readFileSync(path.join(dir, 'subjects.json'), 'utf8')) as Record<string, string>;

/** Supabase'in (Go) şablon koşulunu bizim kullandığımız biçimiyle çalıştırır. */
function render(tpl: string, lang?: string) {
  const m = tpl.trim().match(/^\{\{ if eq \(printf "%v" \.Data\.lang\) "tr" \}\}([\s\S]*?)\{\{ else if eq \(printf "%v" \.Data\.lang\) "de" \}\}([\s\S]*?)\{\{ else \}\}([\s\S]*?)\{\{ end \}\}$/);
  if (!m) throw new Error('şablon beklenen biçimde değil');
  return lang === 'tr' ? m[1] : lang === 'de' ? m[2] : m[3];
}

describe('Hesap e-postaları', () => {
  for (const name of ['confirmation', 'recovery', 'email_change']) {
    const tpl = readFileSync(path.join(dir, `${name}.html`), 'utf8');
    it(`${name}: her dil yalnızca kendi metnini alır; bilinmeyen dil İngilizce`, () => {
      for (const lang of ['tr', 'de', 'en', undefined, 'fr']) {
        const html = render(tpl, lang);
        const want = lang === 'tr' || lang === 'de' ? lang : 'en';
        expect(html.match(/lang="(\w+)"/g)).toEqual([`lang="${want}"`]);
        expect(html).toContain('href="{{ .ConfirmationURL }}"');
      }
      expect(new Set(['tr', 'de', 'en'].map((l) => render(subjects[name], l))).size).toBe(3);
    });
  }
  it('şifre e-postası konuları', () => {
    expect(render(subjects.recovery, 'tr')).toBe('Homeaner: Şifreni yenile');
    expect(render(subjects.recovery, 'de')).toBe('Homeaner: Passwort zurücksetzen');
    expect(render(subjects.recovery)).toBe('Homeaner: Reset your password');
  });
});
