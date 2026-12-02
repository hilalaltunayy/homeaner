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

/** Elle yazılan saati "SS:DD" biçimine sokar: "930" → "9:30", "1830" → "18:30". */
export function formatTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  const hourLength = digits.length > 0 && digits[0] > '2' ? 1 : 2;
  if (digits.length <= hourLength) return digits;
  return `${digits.slice(0, hourLength)}:${digits.slice(hourLength, hourLength + 2)}`;
}

/** "9:30" → "09:30"; geçersizse null. */
export function normalizeTime(hhmm: string): string | null {
  const t = parseTime(hhmm);
  return t ? `${String(t.h).padStart(2, '0')}:${String(t.m).padStart(2, '0')}` : null;
}

/** Bugünden `dayOffset` gün sonra verilen saat. Saat geçersizse ya da geçmişte kalıyorsa null. */
export function customDue(dayOffset: number, hhmm: string, now: Date = new Date()): Date | null {
  const t = parseTime(hhmm);
  if (!t) return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, t.h, t.m, 0, 0);
  return d.getTime() > now.getTime() ? d : null;
}
