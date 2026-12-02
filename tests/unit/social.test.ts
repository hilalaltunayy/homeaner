/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { dictionaries, type Lang, type StringKey } from '@/i18n/strings';
import { translate } from '@/i18n/translate';
import { notificationTarget, notificationText } from '@/lib/notification-text';
import { aliasProblem, CHALLENGE_THEMES, CHEERS, EVENTS, kovanScore, VERIFY_REASONS, weekStart } from '@/lib/social';

const sql = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20261202090000_social.sql'), 'utf8');
const quoted = (from: string, to: string) => {
  const start = sql.indexOf(from);
  return [...sql.slice(start + from.length, sql.indexOf(to, start + from.length)).matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
};

describe('Kovan Puanı', () => {
  const full = { done: 10, missed: 0, people: 4, members: 4, days: 3, elapsed: 3 };

  it('her şey tamamsa 100', () => {
    expect(kovanScore(full)).toEqual({ score: 100, completion: 100, participation: 100, ranked: true });
  });
  it('yapılmayan görev ve katılmayan kişi puanı düşürür', () => {
    expect(kovanScore({ ...full, missed: 10 }).score).toBe(75);
    expect(kovanScore({ ...full, people: 2 }).score).toBe(85);
  });
  it("5'ten az görevde puan orantılı küçülür ve sıralamaya girilmez", () => {
    const s = kovanScore({ ...full, done: 1 });
    expect([s.score, s.ranked]).toEqual([20, false]);
  });
  it('daha çok görev (ya da bal) 100’ün üstüne çıkarmaz', () => {
    expect(kovanScore({ ...full, done: 500 }).score).toBe(100);
  });
  it('boş hafta', () => {
    expect(kovanScore({ done: 0, missed: 0, people: 0, members: 0, days: 0, elapsed: 1 }).score).toBe(0);
  });
  it('ağırlıklar veritabanıyla aynı', () => {
    expect(sql).toContain('(50 * c + 30 * p + 20 * d) * least(1, n_done / 5.0)');
  });
  it('hafta pazartesi başlar', () => {
    expect(weekStart(new Date(2026, 11, 6, 23, 0)).getDate()).toBe(30); // Pazar → 30 Kasım Pazartesi
    expect(weekStart(new Date(2026, 11, 7, 0, 1)).getDate()).toBe(7);
  });
});

describe('uygulama ile veritabanı aynı listeleri kullanır', () => {
  it('tebrikler, hedef temaları ve doğrulama sebepleri', () => {
    expect(quoted('kind text not null check (kind in (', '))')).toEqual(CHEERS.map((c) => c.kind).sort());
    const life = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20261203090000_family_life.sql'), 'utf8');
    const start = life.indexOf('challenges_theme_check check (theme in (');
    const themes = [...life.slice(start, life.indexOf('))', start)).matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    expect(themes).toEqual([...CHALLENGE_THEMES].sort());
    expect(quoted('check (verify_reason in (', '))')).toEqual([...VERIFY_REASONS].sort());
  });
  it('mevsimlik etkinlikler', () => {
    for (const e of EVENTS) expect(sql).toContain(`('${e.id}', '${e.startsOn}', '${e.endsOn}', ${e.target})`);
  });
});

describe('takma ad', () => {
  it('kişisel iletişim bilgisini reddeder', () => {
    for (const bad of ['ab', 'a@b.com', 'www.ev.com', 'Ara 05321234567', 'x'.repeat(25)]) expect(aliasProblem(bad), bad).toBe(true);
    for (const ok of ['Çalışkan Arılar', 'Petek 42', 'Bee Team']) expect(aliasProblem(ok), ok).toBe(false);
  });
});

describe('sosyal metinler', () => {
  it('Kovan Sözü, temalar, etkinlikler ve sebepler üç dilde var', () => {
    const keys = [
      'pledge_1', 'pledge_2', 'pledge_3', 'pledge_4', 'pledge_5', 'pledgeWarning',
      ...CHALLENGE_THEMES.map((x) => `theme_${x}`),
      ...EVENTS.map((e) => `event_${e.id}`),
      ...VERIFY_REASONS.map((r) => `unverified_${r}`),
      ...CHEERS.map((c) => `cheer_${c.kind}`),
    ] as StringKey[];
    for (const lang of Object.keys(dictionaries) as Lang[]) {
      for (const k of keys) expect(translate(lang, k), `${lang}.${k}`).not.toBe(k);
    }
  });
  it('tebrik ve etkinlik adı okuyanın dilinde yazılır; dokununca Sosyal açılır', () => {
    const en = (k: StringKey, p?: Record<string, string | number>) => translate('en', k, p);
    expect(notificationText('hive_cheer', { name: 'Sun Hive', cheer: 'applause' }, en).body).toBe('Applause');
    expect(notificationText('event_completed', { event: 'december_2026' }, en).body).toBe('December Hive');
    for (const k of ['friend_request', 'friend_accepted', 'hive_cheer', 'challenge_invite', 'event_completed'] as const) {
      expect(notificationTarget(k, null)).toBe('/sosyal');
    }
  });
});
