/**
 * Tekrarlayan görev hesapları (saf; birim testlerde kullanılır).
 * Veritabanındaki private.next_occurrence ile aynı kural: verilen andan sonraki, seçili günlerden
 * birine düşen ilk "saat". Günler ISO: 1 = Pazartesi … 7 = Pazar. Cihazın yerel saatiyle çalışır.
 */

export const WEEKDAYS = [1, 2, 3, 4, 5] as const;
export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7] as const;

/** JS getDay() (0 = Pazar) → ISO gün (7 = Pazar). */
export const isoDay = (d: Date) => (d.getDay() === 0 ? 7 : d.getDay());

export function parseTime(hhmm: string): { h: number; m: number } | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  return match ? { h: Number(match[1]), m: Number(match[2]) } : null;
}

export function nextOccurrence(days: readonly number[], hhmm: string, after: Date = new Date()): Date | null {
  const time = parseTime(hhmm);
  if (!time || days.length === 0) return null;
  for (let i = 0; i <= 7; i++) {
    const d = new Date(after.getFullYear(), after.getMonth(), after.getDate() + i, time.h, time.m, 0, 0);
    if (days.includes(isoDay(d)) && d.getTime() > after.getTime()) return d;
  }
  return null;
}

/** Ekranda "Her gün", "Hafta içi" ya da "Pzt, Çar, Cum" gibi göstermek için. */
export function repeatKind(days: readonly number[] | null): 'once' | 'daily' | 'weekdays' | 'custom' {
  if (!days || days.length === 0) return 'once';
  const s = [...days].sort().join(',');
  if (s === EVERY_DAY.join(',')) return 'daily';
  if (s === WEEKDAYS.join(',')) return 'weekdays';
  return 'custom';
}
