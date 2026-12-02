/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { dictionaries, type Lang } from '@/i18n/strings';
import { translate } from '@/i18n/translate';
import { NOTIFICATION_KINDS, notificationText, timeAgo } from '@/lib/notification-text';
import { customDue, formatTimeInput, isoDay, nextOccurrence, normalizeTime, parseTime, repeatKind } from '@/lib/repeat';

describe('tekrarlayan görev hesabı', () => {
  // 2 Aralık 2026 Çarşamba 10:00 (yerel saat)
  const wed10 = new Date(2026, 11, 2, 10, 0);

  it('aynı gün saati gelmediyse bugün', () => {
    const d = nextOccurrence([1, 3], '18:00', wed10)!;
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2, 18, 0]);
  });
  it('saat geçtiyse sıradaki seçili güne atlar', () => {
    const d = nextOccurrence([1, 3], '18:00', new Date(2026, 11, 2, 19, 0))!;
    expect([d.getDate(), isoDay(d)]).toEqual([7, 1]); // 7 Aralık Pazartesi
  });
  it('tam saatinde sonrakine geçer (aynı anı iki kez üretmez)', () => {
    const d = nextOccurrence([3], '18:00', new Date(2026, 11, 2, 18, 0))!;
    expect(d.getDate()).toBe(9);
  });
  it('ay ve yıl sonunu doğru geçer', () => {
    const d = nextOccurrence([5], '09:00', new Date(2026, 11, 31, 12, 0))!; // 31 Aralık Perşembe
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2027, 0, 1]);
  });
  it('geçersiz saat ya da boş gün listesi', () => {
    expect(nextOccurrence([], '18:00', wed10)).toBeNull();
    expect(nextOccurrence([1], '25:00', wed10)).toBeNull();
    expect(parseTime('7:05')).toEqual({ h: 7, m: 5 });
    expect(parseTime('18:60')).toBeNull();
  });
  it('tekrar türü', () => {
    expect(repeatKind(null)).toBe('once');
    expect(repeatKind([7, 6, 5, 4, 3, 2, 1])).toBe('daily');
    expect(repeatKind([1, 2, 3, 4, 5])).toBe('weekdays');
    expect(repeatKind([1, 3])).toBe('custom');
  });
  it('uygulama ile veritabanı aynı kuralı kullanır (gün numaraları ISO, 1 = Pazartesi)', () => {
    const sql = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20261130120000_notifications_recurring.sql'), 'utf8');
    expect(sql).toContain('extract(isodow from d)');
    expect(isoDay(new Date(2026, 11, 6))).toBe(7); // 6 Aralık 2026 Pazar
  });
});

describe('bildirim metinleri', () => {
  const sample = { title: 'Odanı topla', bal: 15, name: 'Ali', note: 'Sandalye', badge: 'first_task', cheer: 'bravo', event: 'december_2026', skill: 'make_bed' };

  it('her bildirim türünün üç dilde başlığı var ve yer tutucular dolar', () => {
    for (const lang of Object.keys(dictionaries) as Lang[]) {
      const t = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate(lang, k, p);
      for (const kind of NOTIFICATION_KINDS) {
        const { title, body } = notificationText(kind, sample, t);
        expect(title, `${lang}.${kind}`).not.toMatch(/\{|n_/);
        expect(body, `${lang}.${kind}`).not.toMatch(/\{|n_/);
        expect(title.length).toBeGreaterThan(2);
      }
    }
  });

  it('veritabanındaki bildirim türleri ile uygulamadakiler aynı', () => {
    // En son göçteki kural geçerlidir
    const sql = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20261203090000_family_life.sql'), 'utf8');
    const start = sql.indexOf('add constraint notifications_kind_check check (kind in (');
    const block = sql.slice(start, sql.indexOf('))', start));
    const dbKinds = [...block.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    expect(dbKinds).toEqual([...NOTIFICATION_KINDS].sort());
  });

  it('sunucudaki telefon bildirimi metinleri uygulamadakiyle birebir aynı (npm run gen:push-texts)', async () => {
    const { buildPushTexts } = await import('../../scripts/gen-push-texts.mjs');
    const current = readFileSync(path.resolve(__dirname, '../../supabase/functions/_shared/push-texts.ts'), 'utf8');
    expect(current.replace(/\r\n/g, '\n')).toBe(await buildPushTexts());
  });

  it('ne kadar önce', () => {
    const t = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate('tr', k, p);
    const now = Date.UTC(2026, 11, 2, 12, 0);
    expect(timeAgo(new Date(now - 20_000).toISOString(), t, now)).toBe('Az önce');
    expect(timeAgo(new Date(now - 5 * 60_000).toISOString(), t, now)).toBe('5 dk önce');
    expect(timeAgo(new Date(now - 3 * 3_600_000).toISOString(), t, now)).toBe('3 sa önce');
    expect(timeAgo(new Date(now - 2 * 86_400_000).toISOString(), t, now)).toBe('2 gün önce');
  });
});

describe('elle saat girme', () => {
  const now = new Date(2026, 11, 2, 10, 0);

  it('yazarken iki noktayı kendisi koyar', () => {
    expect(['1', '18', '183', '1830', '930', '0905', 'a1b8'].map(formatTimeInput)).toEqual(['1', '18', '18:3', '18:30', '9:30', '09:05', '18']);
  });
  it('saati tamamlar, geçersizi reddeder', () => {
    expect(normalizeTime('9:30')).toBe('09:30');
    expect(normalizeTime('24:00')).toBeNull();
    expect(normalizeTime('18:3')).toBeNull();
  });
  it('seçilen gün ve saat; geçmiş saat kabul edilmez', () => {
    const d = customDue(2, '17:45', now)!;
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([4, 17, 45]);
    expect(customDue(0, '09:59', now)).toBeNull();
    expect(customDue(0, '10:01', now)).not.toBeNull();
    expect(customDue(1, '', now)).toBeNull();
  });
});
