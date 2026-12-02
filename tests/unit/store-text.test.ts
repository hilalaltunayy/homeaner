/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const md = readFileSync(path.resolve(__dirname, '../../docs/magaza-metni.md'), 'utf8');
const sections = md.split(/^## /m).slice(1);
const LABELS = {
  name: /^\*\*(Ad|Name):\*\*\s*(.+)$/m,
  subtitle: /^\*\*(Alt başlık|Subtitle|Untertitel):\*\*\s*(.+)$/m,
  keywords: /^\*\*(Anahtar kelimeler|Keywords|Schlüsselwörter):\*\*\s*`(.+)`/m,
  promo: /^\*\*(Tanıtım metni|Promotional text|Werbetext):\*\*\s*(.+)$/m,
};

describe('App Store metinleri karakter sınırlarına uyar', () => {
  const langs = sections.filter((s) => /^(Türkçe|English|Deutsch)/.test(s));
  it('üç dil de var', () => expect(langs).toHaveLength(3));
  for (const s of langs) {
    const lang = s.split('\n')[0];
    it(`${lang}: ad ≤30, alt başlık ≤30, anahtar kelime ≤100, tanıtım ≤170, açıklama ≤4000`, () => {
      const get = (k: keyof typeof LABELS) => (s.match(LABELS[k]) ?? [])[2]?.trim() ?? '';
      expect(get('name').length).toBeGreaterThan(0);
      expect(get('name').length).toBeLessThanOrEqual(30);
      expect(get('subtitle').length).toBeGreaterThan(0);
      expect(get('subtitle').length).toBeLessThanOrEqual(30);
      expect(get('keywords').length).toBeLessThanOrEqual(100);
      expect(get('keywords')).not.toMatch(/,\s/); // virgülden sonra boşluk karakter yer
      expect(get('promo').length).toBeLessThanOrEqual(170);
      const desc = (s.match(/\*\*(?:Açıklama|Description|Beschreibung):\*\*\s*```\n([\s\S]*?)```/) ?? [])[1] ?? '';
      expect(desc.length).toBeGreaterThan(500);
      expect(desc.length).toBeLessThanOrEqual(4000);
    });
  }
  it('abonelik bilgisi ve şartlar/gizlilik bağlantı yeri her açıklamada var', () => {
    for (const s of langs) {
      expect(s).toMatch(/24/);
      expect(s).toMatch(/terms\.html/);
      expect(s).toMatch(/privacy\.html/);
    }
  });
});
