import { describe, expect, it } from 'vitest';

import { buildVizContext } from '../../supabase/functions/_shared/viz-context';

const members = [
  { id: 'a', display_name: 'Ayşe', role: 'owner', birth_year: 1988 },
  { id: 'c', display_name: 'Can', role: 'child', birth_year: 2016 },
  { id: 'x', display_name: 'Eski üye', role: 'parent', birth_year: null, archived_at: '2026-11-01T00:00:00Z' },
];

describe('Vız sohbet bağlamı', () => {
  const ctx = buildVizContext({
    familyName: 'Demir Ailesi',
    timezone: 'Europe/Istanbul',
    now: new Date('2026-12-02T09:00:00Z'),
    members,
    balances: { a: 0, c: 45 },
    assignments: [
      { status: 'approved', due_at: '2026-11-20T17:00:00Z', approved_at: '2026-11-20T17:30:00Z', assignee_id: 'c', title: 'Çiçekleri sula', bal: 5 },
      { status: 'penalized', due_at: '2026-11-20T18:00:00Z', approved_at: null, assignee_id: 'c', title: 'Çöpü çıkar', bal: 5 },
      { status: 'approved', due_at: '2026-11-21T15:00:00Z', approved_at: '2026-11-21T15:10:00Z', assignee_id: 'a', title: 'Çamaşırları katla', bal: 10 },
      { status: 'open', due_at: '2026-12-02T17:00:00Z', approved_at: null, assignee_id: null, title: 'Sofrayı kur', bal: 5 },
    ],
  });

  it('bugünün tarihi, üyeler ve kavanozlar var; arşivli üye listelenmez', () => {
    expect(ctx).toContain('Bugün: 2 Aralık 2026');
    expect(ctx).toContain('Can (child, 10 yaş) — 45 bal');
    expect(ctx).not.toContain('- Eski üye');
  });
  it('20 Kasım günü kim ne yaptı, aile saatine göre yazılır', () => {
    const block = ctx.slice(ctx.indexOf('20 Kasım 2026'));
    expect(block).toContain('20:30 Can: Çiçekleri sula (tamamlandı, 5 bal)');
    expect(block).toContain('21:00 Can: Çöpü çıkar (yapılmadı, bal düştü, 5 bal)');
  });
  it('en yeni gün üstte; ortadaki görevde kimse yazar', () => {
    expect(ctx.indexOf('2 Aralık 2026 Çarşamba:')).toBeLessThan(ctx.indexOf('21 Kasım 2026'));
    expect(ctx.indexOf('21 Kasım 2026')).toBeLessThan(ctx.indexOf('20 Kasım 2026 Cuma:'));
    expect(ctx).toContain('kimse: Sofrayı kur (ortada, kimse almadı');
  });
  it('kayıt yoksa bunu söyler', () => {
    const empty = buildVizContext({ familyName: 'X', timezone: 'Europe/Berlin', now: new Date(), members: [], balances: {}, assignments: [] });
    expect(empty).toContain('- kayıt yok');
  });
});
