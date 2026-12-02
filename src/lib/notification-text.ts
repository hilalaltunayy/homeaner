/**
 * Bildirim metni: veritabanı `kind` + `params` saklar, metin alıcının dilinde burada üretilir.
 * Telefon bildirimini gönderen sunucu fonksiyonu da aynı metinleri kullanır
 * (supabase/functions/_shared/push-texts.ts bu dosyadan üretilir: npm run gen:push-texts).
 */
import type { StringKey } from '@/i18n/strings';

import type { NotificationKind } from './types';

type T = (key: StringKey, params?: Record<string, string | number>) => string;

export function notificationText(kind: NotificationKind, params: Record<string, string | number>, t: T) {
  // Rozet adı anahtar olarak saklanır, okuyanın dilinde yazılır
  const p = { ...params };
  for (const k of ['badge', 'cheer', 'event', 'skill'] as const) {
    if (p[k]) p[k] = t(`${k}_${p[k]}` as StringKey);
  }
  return {
    title: t(`n_${kind}_title` as StringKey, p),
    body: t(`n_${kind}_body` as StringKey, p),
  };
}

/** Bildirime dokununca gidilecek yer. */
export function notificationTarget(kind: NotificationKind, assignmentId: string | null): string {
  if (assignmentId) return `/gorev/${assignmentId}`;
  if (kind === 'badge_earned') return '/rozetler';
  if (kind === 'dream_reached') return '/hayal';
  if (kind === 'home_care_due') return '/ev-sagligi';
  if (kind === 'skill_mastered') return '/beceri';
  if (['friend_request', 'friend_accepted', 'hive_cheer', 'challenge_invite', 'event_completed'].includes(kind)) return '/sosyal';
  if (kind.startsWith('reward_') || kind === 'bonus_received' || kind === 'goal_reached') return '/kavanoz';
  return '/bildirimler';
}

export function timeAgo(iso: string, t: T, now = Date.now()) {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 1) return t('justNow');
  if (min < 60) return t('minutesAgo', { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return t('hoursAgo', { n: h });
  return t('daysAgo', { n: Math.round(h / 24) });
}

export const NOTIFICATION_KINDS: NotificationKind[] = [
  'task_assigned',
  'task_open',
  'task_claimed',
  'proof_submitted',
  'task_approved',
  'task_redo',
  'due_soon',
  'task_penalized',
  'member_joined',
  'reward_requested',
  'reward_approved',
  'reward_rejected',
  'bonus_received',
  'badge_earned',
  'goal_reached',
  'friend_request',
  'friend_accepted',
  'hive_cheer',
  'challenge_invite',
  'event_completed',
  'dream_reached',
  'home_care_due',
  'skill_mastered',
];
