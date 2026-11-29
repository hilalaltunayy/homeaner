/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { dictionaries, type Lang, type StringKey } from '@/i18n/strings';
import { translate } from '@/i18n/translate';
import { BADGES, BADGE_IDS, badgeProgress, earnedBadges, goalProgress, streakFromDays } from '@/lib/badges';
import { notificationTarget, notificationText } from '@/lib/notification-text';

const migrations = path.resolve(__dirname, '../../supabase/migrations');
const allSql = readdirSync(migrations)
  .sort()
  .map((f) => readFileSync(path.join(migrations, f), 'utf8'))
  .join('\n');

describe('seri', () => {
  it('art arda günleri sayar, bugün boşsa dünden devam eder', () => {
    expect(streakFromDays(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-04')).toEqual({ current: 3, best: 3 });
    expect(streakFromDays(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'], '2026-12-04')).toEqual({ current: 4, best: 4 });
  });
  it('bir gün atlanınca güncel seri sıfırlanır, en iyisi kalır', () => {
    expect(streakFromDays(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-05')).toEqual({ current: 0, best: 3 });
  });
  it('aynı gün birden çok görev bir gün sayılır; ay sonunu geçer', () => {
    expect(streakFromDays(['2026-11-30', '2026-11-30', '2026-12-01'], '2026-12-01')).toEqual({ current: 2, best: 2 });
    expect(streakFromDays(['2026-12-31', '2027-01-01'], '2027-01-02')).toEqual({ current: 2, best: 2 });
  });
  it('boş geçmiş', () => {
    expect(streakFromDays([], '2026-12-01')).toEqual({ current: 0, best: 0 });
  });
  it('kopuk iki dizide en uzun olan en iyi seridir', () => {
    expect(streakFromDays(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-08', '2026-12-09'], '2026-12-09')).toEqual({
      current: 2,
      best: 4,
    });
  });
});

describe('rozetler', () => {
  const zero = { tasksDone: 0, currentStreak: 0, balance: 0, redeemed: 0, goalsReached: 0 };

  it('eşikler', () => {
    expect(earnedBadges(zero)).toEqual([]);
    expect(earnedBadges({ ...zero, tasksDone: 10, currentStreak: 3 })).toEqual(['first_task', 'tasks_10', 'streak_3']);
    expect(earnedBadges({ ...zero, balance: 120, redeemed: 1, goalsReached: 1 })).toEqual(['saver_100', 'first_reward', 'goal_reached']);
  });
  it('kilitli rozette kalan miktar', () => {
    const def = BADGES.find((b) => b.id === 'tasks_10')!;
    expect(badgeProgress(def, { ...zero, tasksDone: 4 })).toEqual({ ratio: 0.4, left: 6 });
    expect(badgeProgress(def, { ...zero, tasksDone: 40 })).toEqual({ ratio: 1, left: 0 });
  });
  it('veritabanındaki rozet listesi ve eşikleri uygulamayla aynı', () => {
    const block = allSql.slice(allSql.indexOf('create table public.member_badges'), allSql.indexOf('earned_at timestamptz'));
    const dbIds = [...block.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
    expect(dbIds).toEqual([...BADGE_IDS].sort());
    for (const b of BADGES) {
      if (b.metric === 'redeemed' || b.metric === 'goal') continue;
      const v = { tasks: 'done', streak: 's.current_streak', balance: 'bal' }[b.metric];
      expect(allSql, b.id).toContain(`if ${v} >= ${b.target} then perform private.award_badge(p_member_id, '${b.id}')`);
    }
  });
  it('her rozetin üç dilde adı ve açıklaması var', () => {
    for (const lang of Object.keys(dictionaries) as Lang[]) {
      for (const id of BADGE_IDS) {
        expect(translate(lang, `badge_${id}` as StringKey)).not.toBe(`badge_${id}`);
        expect(translate(lang, `badgeDesc_${id}` as StringKey)).not.toBe(`badgeDesc_${id}`);
      }
    }
  });
});

describe('hedef çubuğu', () => {
  it('oran ve kalan', () => {
    expect(goalProgress(30, 120)).toEqual({ ratio: 0.25, left: 90 });
    expect(goalProgress(150, 120)).toEqual({ ratio: 1, left: 0 });
    expect(goalProgress(-5, 100)).toEqual({ ratio: 0, left: 105 });
  });
});

describe('kavanoz bildirimleri', () => {
  it('rozet adı okuyanın dilinde yazılır', () => {
    const tr = (k: StringKey, p?: Record<string, string | number>) => translate('tr', k, p);
    const de = (k: StringKey, p?: Record<string, string | number>) => translate('de', k, p);
    expect(notificationText('badge_earned', { badge: 'streak_3' }, tr).title).toBe('Yeni rozet: 3 gün üst üste');
    expect(notificationText('badge_earned', { badge: 'streak_3' }, de).title).toBe('Neues Abzeichen: 3 Tage in Folge');
  });
  it('bildirime dokununca doğru ekran açılır', () => {
    expect(notificationTarget('task_approved', 'a1')).toBe('/gorev/a1');
    expect(notificationTarget('reward_requested', null)).toBe('/kavanoz');
    expect(notificationTarget('bonus_received', null)).toBe('/kavanoz');
    expect(notificationTarget('goal_reached', null)).toBe('/kavanoz');
    expect(notificationTarget('badge_earned', null)).toBe('/rozetler');
    expect(notificationTarget('member_joined', null)).toBe('/bildirimler');
  });
});
