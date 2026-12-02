/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { dictionaries, type Lang, type StringKey } from '@/i18n/strings';
import { translate } from '@/i18n/translate';
import {
  careStatus,
  fairBalance,
  FAMILY_FEATURES,
  HOME_CARE_PRESETS,
  INVISIBLE_KINDS,
  KINDNESS_KINDS,
  SKILLS,
  skillsForAge,
} from '@/lib/family-life';
import { notificationTarget, notificationText } from '@/lib/notification-text';

const sql = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20261203090000_family_life.sql'), 'utf8');
const listAfter = (marker: string) => {
  const start = sql.indexOf(marker);
  return [...sql.slice(start + marker.length, sql.indexOf('))', start + marker.length)).matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
};

describe('veritabanı ile aynı listeler', () => {
  it('görünmeyen iş türleri, iyilik türleri ve beceriler', () => {
    expect(listAfter('kind text not null check (kind in (')).toEqual(INVISIBLE_KINDS.map((k) => k.kind).sort());
    const kindStart = sql.indexOf('create table public.kindness_acts');
    const kSql = sql.slice(kindStart, sql.indexOf(');', kindStart));
    const kinds = [...kSql.slice(kSql.indexOf('kind in (')).matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    expect(kinds).toEqual(KINDNESS_KINDS.map((k) => k.kind).sort());
    expect(listAfter('skill_id text not null check (skill_id in (')).toEqual(SKILLS.map((s) => s.id).sort());
  });
});

describe('bakım durumu', () => {
  const today = new Date(2026, 11, 10);
  it('gecikmiş, bugün, yakında, zamanı var', () => {
    expect(careStatus('2026-12-08', today)).toEqual({ state: 'overdue', days: -2 });
    expect(careStatus('2026-12-10', today)).toEqual({ state: 'today', days: 0 });
    expect(careStatus('2026-12-13', today)).toEqual({ state: 'soon', days: 3 });
    expect(careStatus('2027-01-10', today)).toEqual({ state: 'ok', days: 31 });
  });
  it('hazır bakımların süreleri makul', () => {
    for (const p of HOME_CARE_PRESETS) expect(p.every).toBeGreaterThan(0);
  });
});

describe('karne dengesi ve beceri yolu', () => {
  it('yetişkinler arasında 30 puandan fazla fark dengesizdir', () => {
    expect(fairBalance([50, 50])).toBe('balanced');
    expect(fairBalance([70, 30])).toBe('unbalanced');
    expect(fairBalance([60])).toBe('empty');
    expect(fairBalance([0, 0])).toBe('empty');
  });
  it('yaşa göre beceriler: 2 yıl ilerisi dahil', () => {
    expect(skillsForAge(4).every((s) => s.age <= 6)).toBe(true);
    expect(skillsForAge(4).some((s) => s.id === 'make_bed')).toBe(true);
    expect(skillsForAge(null).length).toBe(SKILLS.length);
  });
});

describe('metinler', () => {
  it('her özelliğin adı, kısa açıklaması ve "ne işe yarar" metni üç dilde var', () => {
    for (const lang of Object.keys(dictionaries) as Lang[]) {
      for (const f of FAMILY_FEATURES) {
        for (const k of [`feat_${f}_name`, `feat_${f}_desc`, `feat_${f}_help`]) expect(translate(lang, k as StringKey), `${lang}.${k}`).not.toBe(k);
      }
      for (const s of SKILLS) expect(translate(lang, `skill_${s.id}` as StringKey)).not.toBe(`skill_${s.id}`);
      for (const p of HOME_CARE_PRESETS) expect(translate(lang, `carePreset_${p.id}` as StringKey)).not.toBe(`carePreset_${p.id}`);
    }
  });
  it('beceri bildirimi okuyanın dilinde; dokununca doğru ekran', () => {
    const de = (k: StringKey, p?: Record<string, string | number>) => translate('de', k, p);
    expect(notificationText('skill_mastered', { skill: 'make_bed', name: 'Lena' }, de).title).toBe('Neue Fähigkeit: Bett machen');
    expect(notificationTarget('dream_reached', null)).toBe('/hayal');
    expect(notificationTarget('home_care_due', null)).toBe('/ev-sagligi');
    expect(notificationTarget('skill_mastered', null)).toBe('/beceri');
  });
});
