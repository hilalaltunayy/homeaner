// Vız sohbetine verilen aile bağlamı: üyeler, kavanozlar ve son 45 günün görev geçmişi (gün gün).
// Saf fonksiyon: Deno'ya bağımlı değil, birim testi var (tests/unit/viz-context.test.ts).

export type CtxMember = { id: string; display_name: string; role: string; birth_year: number | null; archived_at?: string | null };
export type CtxAssignment = {
  status: string;
  due_at: string | null;
  approved_at: string | null;
  assignee_id: string | null;
  title: string | null;
  bal: number | null;
};

const STATUS: Record<string, string> = {
  approved: 'tamamlandı',
  submitted: 'onay bekliyor',
  assigned: 'yapılacak',
  in_progress: 'yapılıyor',
  open: 'ortada, kimse almadı',
  unclaimed: 'kimse almadı',
  expired: 'süresi doldu',
  penalized: 'yapılmadı, bal düştü',
  forgiven: 'affedildi',
};

export function buildVizContext(input: {
  familyName: string;
  timezone: string;
  now: Date;
  members: CtxMember[];
  balances: Record<string, number>;
  assignments: CtxAssignment[];
}): string {
  const tz = input.timezone || 'Europe/Istanbul';
  const day = (iso: string) =>
    new Intl.DateTimeFormat('tr-TR', { timeZone: tz, day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }).format(new Date(iso));
  const time = (iso: string) => new Intl.DateTimeFormat('tr-TR', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const year = input.now.getFullYear();
  const name = new Map(input.members.map((m) => [m.id, m.display_name]));

  const lines: string[] = [];
  lines.push(`Bugün: ${day(input.now.toISOString())} (saat dilimi ${tz})`);
  lines.push(`Kovan: ${input.familyName}`);
  lines.push('Üyeler (kavanozdaki bal):');
  for (const m of input.members.filter((x) => !x.archived_at)) {
    const age = m.birth_year ? `, ${year - m.birth_year} yaş` : '';
    lines.push(`- ${m.display_name} (${m.role}${age}) — ${input.balances[m.id] ?? 0} bal`);
  }

  // Görevler, görevin günü (bitiş/onay zamanı) altında gruplanır; en yeni gün üstte
  const byDay = new Map<string, { sort: number; items: string[] }>();
  for (const a of input.assignments) {
    const when = a.status === 'approved' && a.approved_at ? a.approved_at : a.due_at;
    if (!when) continue;
    const key = day(when);
    const who = a.assignee_id ? (name.get(a.assignee_id) ?? 'eski üye') : 'kimse';
    const bal = a.bal ? `, ${a.bal} bal` : '';
    const entry = byDay.get(key) ?? { sort: new Date(when).getTime(), items: [] };
    entry.sort = Math.max(entry.sort, new Date(when).getTime());
    entry.items.push(`  - ${time(when)} ${who}: ${a.title ?? 'görev'} (${STATUS[a.status] ?? a.status}${bal})`);
    byDay.set(key, entry);
  }
  lines.push('');
  lines.push('Görev geçmişi (son 45 gün, en yeni gün üstte):');
  if (byDay.size === 0) lines.push('- kayıt yok');
  for (const [key, v] of [...byDay.entries()].sort((a, b) => b[1].sort - a[1].sort)) {
    lines.push(`${key}:`);
    lines.push(...v.items.sort());
  }
  return lines.join('\n');
}
