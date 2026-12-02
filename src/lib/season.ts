/**
 * Zamana duyarlı temalar. Tarih aralığına giren tema kendiliğinden açılır, bitince kapanır.
 * Yeni tema eklemek: listeye bir satır, metinleri üç dilde (season_<id>_*) ve gerekiyorsa görsel bileşen.
 * Aralıklar her yıl tekrar eder; yıl sonundan yıl başına taşan aralıklar (12-01 → 01-07) desteklenir.
 */

export type SeasonId = 'newyear';

export type Season = {
  id: SeasonId;
  /** "AA-GG" (dahil) */
  from: string;
  to: string;
  snow: boolean;
};

export const SEASONS: Season[] = [{ id: 'newyear', from: '12-01', to: '01-07', snow: true }];

const md = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function isInRange(date: Date, from: string, to: string): boolean {
  const x = md(date);
  return from <= to ? x >= from && x <= to : x >= from || x <= to;
}

/** O tarihte açık olan tema (yoksa null). */
export function seasonAt(date: Date = new Date()): Season | null {
  return SEASONS.find((s) => isInRange(date, s.from, s.to)) ?? null;
}
