import type { Palette } from '@/constants/theme';
import type { StringKey } from '@/i18n/strings';
import { repeatKind } from './repeat';
import type { AssignmentStatus } from './types';

type T = (key: StringKey, params?: Record<string, string | number>) => string;

export function statusMeta(s: AssignmentStatus, c: Palette, t: T) {
  const label = t(`status_${s}` as StringKey);
  switch (s) {
    case 'open':
      return { label, fg: c.onHoney, bg: c.honey };
    case 'assigned':
      return { label, fg: c.text, bg: c.surfaceAlt };
    case 'in_progress':
    case 'submitted':
      return { label, fg: c.honeyDeep, bg: c.honeySoft };
    case 'approved':
      return { label, fg: c.mint, bg: c.mintSoft };
    case 'expired':
    case 'penalized':
      return { label, fg: c.coral, bg: c.coralSoft };
    default:
      return { label, fg: c.textMuted, bg: c.surfaceAlt };
  }
}

export const isOpen = (s: AssignmentStatus) => s === 'assigned' || s === 'in_progress';
export const isDone = (s: AssignmentStatus) => s === 'approved' || s === 'penalized' || s === 'forgiven' || s === 'unclaimed';

export function dueLabel(iso: string, t: T, locale: string) {
  const d = new Date(iso);
  const now = new Date();
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const dayDiff = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86_400_000,
  );
  if (dayDiff === 0) return `${t('today')} ${time}`;
  if (dayDiff === 1) return `${t('tomorrow')} ${time}`;
  if (dayDiff === -1) return `${t('yesterday')} ${time}`;
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'long' }) + ` ${time}`;
}

/** "Her gün", "Hafta içi" ya da "Pzt, Çar, Cum". */
export function repeatSummary(days: number[] | null, t: T) {
  const kind = repeatKind(days);
  if (kind === 'once') return t('repeatOnce');
  if (kind === 'daily') return t('repeatDaily');
  if (kind === 'weekdays') return t('repeatWeekdays');
  return [...(days ?? [])].sort().map((d) => t(`day_${d}` as StringKey)).join(', ');
}

export function greetingKey(): StringKey {
  const h = new Date().getHours();
  if (h < 6) return 'greet_night';
  if (h < 12) return 'greet_morning';
  if (h < 18) return 'greet_day';
  return 'greet_evening';
}
