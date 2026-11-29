/**
 * Rozetler. Kurallar veritabanındakiyle aynıdır (private.check_progress); burada ekranda göstermek,
 * kilitli rozetin ne kadar kaldığını hesaplamak ve demo modunda rozet vermek için kullanılır.
 */
import type { IconName } from '@/components/ui';

import type { BadgeId } from './types';

export type BadgeDef = {
  id: BadgeId;
  icon: IconName;
  /** Rozetin ölçtüğü şey ve eşiği */
  metric: 'tasks' | 'streak' | 'balance' | 'redeemed' | 'goal';
  target: number;
};

export const BADGES: BadgeDef[] = [
  { id: 'first_task', icon: 'checkmark-circle', metric: 'tasks', target: 1 },
  { id: 'tasks_10', icon: 'ribbon', metric: 'tasks', target: 10 },
  { id: 'tasks_50', icon: 'medal', metric: 'tasks', target: 50 },
  { id: 'tasks_100', icon: 'trophy', metric: 'tasks', target: 100 },
  { id: 'streak_3', icon: 'flame', metric: 'streak', target: 3 },
  { id: 'streak_7', icon: 'flame', metric: 'streak', target: 7 },
  { id: 'streak_30', icon: 'bonfire', metric: 'streak', target: 30 },
  { id: 'saver_100', icon: 'water', metric: 'balance', target: 100 },
  { id: 'saver_500', icon: 'flask', metric: 'balance', target: 500 },
  { id: 'first_reward', icon: 'gift', metric: 'redeemed', target: 1 },
  { id: 'goal_reached', icon: 'flag', metric: 'goal', target: 1 },
];

export const BADGE_IDS = BADGES.map((b) => b.id);

export type ProgressInput = {
  tasksDone: number;
  currentStreak: number;
  balance: number;
  redeemed: number; // onaylanmış ödül sayısı
  goalsReached: number;
};

function value(def: BadgeDef, p: ProgressInput) {
  switch (def.metric) {
    case 'tasks':
      return p.tasksDone;
    case 'streak':
      return p.currentStreak;
    case 'balance':
      return p.balance;
    case 'redeemed':
      return p.redeemed;
    case 'goal':
      return p.goalsReached;
  }
}

/** Şu anki duruma göre hak edilen rozetler (veritabanı kuralıyla aynı). */
export function earnedBadges(p: ProgressInput): BadgeId[] {
  return BADGES.filter((b) => value(b, p) >= b.target).map((b) => b.id);
}

/** Kilitli rozet için ilerleme: 0–1 arası oran ve kalan miktar. */
export function badgeProgress(def: BadgeDef, p: ProgressInput) {
  const v = Math.max(0, value(def, p));
  return { ratio: Math.min(1, v / def.target), left: Math.max(0, def.target - v) };
}

/** Hedef çubuğu: 0–1 arası oran ve kalan bal. */
export function goalProgress(balance: number, target: number) {
  if (target <= 0) return { ratio: 1, left: 0 };
  return { ratio: Math.max(0, Math.min(1, balance / target)), left: Math.max(0, target - balance) };
}

/**
 * Seri: art arda görev yapılan günler. `days` yerel tarihlerdir (YYYY-MM-DD).
 * Bugün henüz görev yoksa seri dünden devam eder; bir gün atlanınca sıfırlanır.
 */
export function streakFromDays(days: string[], today: string): { current: number; best: number } {
  const unique = [...new Set(days)].sort();
  const toNum = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000);
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  let lastRunEnd = -Infinity;
  let lastRunLen = 0;
  for (const d of unique) {
    const n = toNum(d);
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    prev = n;
    best = Math.max(best, run);
    lastRunEnd = n;
    lastRunLen = run;
  }
  const current = lastRunEnd >= toNum(today) - 1 ? lastRunLen : 0;
  return { current, best };
}

/** Yerel tarih (YYYY-MM-DD). */
export function localDay(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
