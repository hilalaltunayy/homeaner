/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { dictionaries, type Lang, type StringKey } from '@/i18n/strings';
import { translate } from '@/i18n/translate';

const langs = Object.keys(dictionaries) as Lang[];
const keys = Object.keys(dictionaries.tr) as StringKey[];
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

// Bilerek her dilde aynı kalan metinler (marka adları, kodlar, tek kelimelik ortak sözcükler)
const SAME_EVERYWHERE = new Set<StringKey>(['cheer_bravo', 'report_spam', 'appName', 'tab_viz', 'vizSays', 'memberName', 'avatarColor', 'profile', 'parentPin']);

describe('çeviriler', () => {
  it('üç dilde de aynı anahtarlar var ve hiçbiri boş değil', () => {
    for (const lang of langs) {
      expect(Object.keys(dictionaries[lang]).sort()).toEqual([...keys].sort());
      for (const k of keys) expect(dictionaries[lang][k].trim(), `${lang}.${k}`).not.toBe('');
    }
  });

  it('{yer tutucular} her dilde aynı', () => {
    for (const k of keys) {
      const base = placeholders(dictionaries.tr[k]);
      for (const lang of langs) expect(placeholders(dictionaries[lang][k]), `${lang}.${k}`).toEqual(base);
    }
  });

  it('İngilizce ve Almanca metinler Türkçeden kopyalanmamış', () => {
    const onlyPlaceholder = (k: StringKey) => /^\{\w+\}$/.test(dictionaries.tr[k]);
    const copied = keys.filter(
      (k) =>
        !SAME_EVERYWHERE.has(k) &&
        !onlyPlaceholder(k) &&
        (dictionaries.en[k] === dictionaries.tr[k] || dictionaries.de[k] === dictionaries.tr[k]),
    );
    expect(copied).toEqual([]);
  });

  it('Türkçe karakter Almanca ve İngilizce metinlere karışmamış', () => {
    const turkishOnly = /[ğışĞİŞ]/;
    const leaks = keys.flatMap((k) =>
      (['en', 'de'] as const)
        .filter((l) => k !== 'appName' && !dictionaries[l][k].includes('Vız') && turkishOnly.test(dictionaries[l][k].replace(/Yılmaz|Ayşe|Ece/g, '')))
        .map((l) => `${l}.${k}`),
    );
    expect(leaks).toEqual([]);
  });

  it('veritabanı ve sunucu fonksiyonlarındaki her hata kodunun üç dilde karşılığı var', () => {
    const root = path.resolve(__dirname, '../../supabase');
    const files = [
      ...readdirSync(path.join(root, 'migrations')).map((f) => path.join(root, 'migrations', f)),
      ...readdirSync(path.join(root, 'functions'), { recursive: true })
        .map(String)
        .filter((f) => f.endsWith('.ts'))
        .map((f) => path.join(root, 'functions', f)),
    ];
    const codes = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/'(E_[A-Z_]+)'/g)) codes.add(m[1]);
    expect(codes.size).toBeGreaterThan(10);
    const missing = [...codes].filter((c) => !(c in dictionaries.tr));
    expect(missing).toEqual([]);
  });

  it('yer tutucular doldurulur', () => {
    expect(translate('tr', 'balPlus', { n: 15 })).toBe('+15 bal');
    expect(translate('en', 'balPlus', { n: 15 })).toBe('+15 honey');
    expect(translate('de', 'startChildMode', { name: 'Ali' })).toBe('Als Ali nutzen');
  });
});
