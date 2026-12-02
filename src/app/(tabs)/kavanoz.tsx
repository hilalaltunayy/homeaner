/**
 * Kavanoz: her çocuğun balı, serisi, birikim hedefi ve rozetleri; ödül mağazası ve ödül istekleri.
 * Bal sadece defterdir; gerçek para hareketi yoktur.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ChoreTile } from '@/components/task-row';
import { Avatar, BalBadge, Button, Card, Empty, ErrorText, Pill, ProgressBar, Row, Screen, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { BADGES, goalProgress } from '@/lib/badges';
import { repo, useQuery } from '@/lib/repo';
import { isParentRole, type EarnedBadge, type Goal, type Member, type MemberStats, type Redemption } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Kavanoz() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, members, acting, isParent } = useSession();
  const fid = family!.id;
  const { data: stats } = useQuery(() => repo.memberStats(fid), [fid]);
  const { data: goals } = useQuery(() => repo.listGoals(fid), [fid]);
  const { data: badges } = useQuery(() => repo.listBadges(fid), [fid]);
  const { data: rewards } = useQuery(() => repo.listRewards(fid), [fid]);
  const { data: redemptions } = useQuery(() => repo.listRedemptions(fid), [fid]);
  const { data: ledger } = useQuery(() => repo.listLedger(fid), [fid]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const statOf = (id: string) => stats?.find((s) => s.memberId === id);
  const kids = members.filter((m) => !isParentRole(m.role));
  // Çocuk kendi kavanozunu en üstte görür
  const ordered = acting && !isParent ? [...kids.filter((m) => m.id === acting.id), ...kids.filter((m) => m.id !== acting.id)] : kids;
  const pending = (redemptions ?? []).filter((r) => r.status === 'requested');
  const mine = (redemptions ?? []).filter((r) => r.memberId === acting?.id);
  const myStat = acting ? statOf(acting.id) : undefined;
  const available = myStat ? myStat.balance - myStat.reserved : 0;

  async function run(key: string, fn: () => Promise<unknown>, done?: string) {
    setBusy(key);
    setError(null);
    setInfo(null);
    try {
      await fn();
      if (done) setInfo(done);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <T variant="title">{t('jarsTitle')}</T>
      <T color="textMuted">{t('jarsBody')}</T>
      <ErrorText message={error} />
      {info ? <T color="mint">{info}</T> : null}

      {isParent && pending.length ? (
        <>
          <T variant="heading">{t('pendingRequests')}</T>
          {pending.map((r) => (
            <RequestCard
              key={r.id}
              r={r}
              member={byId[r.memberId]}
              busy={busy}
              onApprove={() => run(`a${r.id}`, () => repo.decideRedemption(r.id, true))}
              onReject={() => run(`r${r.id}`, () => repo.decideRedemption(r.id, false))}
            />
          ))}
        </>
      ) : null}

      {ordered.map((m) => (
        <JarCard
          key={m.id}
          m={m}
          stat={statOf(m.id)}
          goal={goals?.find((g) => g.memberId === m.id)}
          badges={(badges ?? []).filter((b) => b.memberId === m.id)}
          canEditGoal={isParent || m.id === acting?.id}
        />
      ))}

      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading">{t('rewardShop')}</T>
        {isParent ? <Button variant="secondary" icon="add" label={t('addReward')} onPress={() => router.push('/odul')} /> : null}
      </Row>
      {(rewards ?? []).length === 0 ? (
        <Empty icon="gift-outline" title={t('noRewards')} body={isParent ? t('noRewardsBodyParent') : t('noRewardsBodyChild')} />
      ) : (
        (rewards ?? []).map((r) => {
          const short = r.costBal - available;
          return (
            <Card
              key={r.id}
              onPress={isParent ? () => router.push({ pathname: '/odul', params: { id: r.id } }) : undefined}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row style={{ flex: 1 }}>
                  <ChoreTile icon={r.icon} size={38} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="bodyBold">{r.title}</T>
                    <View style={{ alignSelf: 'flex-start' }}>
                      <BalBadge value={r.costBal} signed={false} />
                    </View>
                  </View>
                </Row>
                {isParent ? (
                  <Ionicons name="create-outline" size={20} color={c.textMuted} />
                ) : short > 0 ? (
                  <T variant="caption" color="textMuted">
                    {t('needMore', { n: short })}
                  </T>
                ) : (
                  <Button
                    label={t('requestReward')}
                    loading={busy === `q${r.id}`}
                    onPress={() => run(`q${r.id}`, () => repo.requestReward(r.id, acting!.id), t('requestSent'))}
                  />
                )}
              </Row>
            </Card>
          );
        })
      )}

      {!isParent && mine.length ? (
        <>
          <T variant="heading">{t('myRequests')}</T>
          {mine.map((r) => (
            <Card key={r.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <T variant="bodyBold">{r.title}</T>
                  <StatusPill status={r.status} />
                </View>
                {r.status === 'requested' ? (
                  <Button
                    variant="secondary"
                    label={t('cancelRequest')}
                    loading={busy === `c${r.id}`}
                    onPress={() => run(`c${r.id}`, () => repo.cancelRedemption(r.id))}
                  />
                ) : (
                  <BalBadge value={r.costBal} signed={false} />
                )}
              </Row>
            </Card>
          ))}
        </>
      ) : null}

      <T variant="heading">{t('recent')}</T>
      <Card>
        {(ledger ?? []).slice(0, 15).map((e) => (
          <Row key={e.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
            <T variant="caption" style={{ flex: 1 }} numberOfLines={1}>
              {byId[e.memberId]?.displayName ?? '—'} · {e.note ?? t(`ledger_${e.kind}` as StringKey)}
            </T>
            <T variant="caption" color={e.balDelta >= 0 ? 'mint' : 'coral'}>
              {e.balDelta > 0 ? t('balPlus', { n: e.balDelta }) : t('bal', { n: e.balDelta })}
            </T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

function StatusPill({ status }: { status: Redemption['status'] }) {
  const c = useTheme();
  const { t } = useT();
  const tone = {
    requested: { fg: c.honeyDeep, bg: c.honeySoft },
    approved: { fg: c.mint, bg: c.mintSoft },
    rejected: { fg: c.coral, bg: c.coralSoft },
    cancelled: { fg: c.textMuted, bg: c.surfaceAlt },
  }[status];
  return <Pill label={t(`redemption_${status}`)} fg={tone.fg} bg={tone.bg} />;
}

function RequestCard({
  r,
  member,
  busy,
  onApprove,
  onReject,
}: {
  r: Redemption;
  member?: Member;
  busy: string | null;
  onApprove: () => void;
  onReject: () => void;
}) {
  const { t } = useT();
  return (
    <Card tone="soft" style={{ gap: Spacing.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row style={{ flex: 1 }}>
          {member ? <Avatar name={member.displayName} color={member.avatarColor} size={34} /> : null}
          <View style={{ flex: 1 }}>
            <T variant="bodyBold">{r.title}</T>
            <T variant="caption" color="textMuted">
              {member?.displayName}
            </T>
          </View>
        </Row>
        <BalBadge value={r.costBal} signed={false} />
      </Row>
      <Row>
        <Button variant="danger" label={t('rejectShort')} loading={busy === `r${r.id}`} onPress={onReject} style={{ flex: 1 }} />
        <Button variant="success" label={t('approveShort')} loading={busy === `a${r.id}`} onPress={onApprove} style={{ flex: 1 }} />
      </Row>
    </Card>
  );
}

function JarCard({
  m,
  stat,
  goal,
  badges,
  canEditGoal,
}: {
  m: Member;
  stat?: MemberStats;
  goal?: Goal;
  badges: EarnedBadge[];
  canEditGoal: boolean;
}) {
  const c = useTheme();
  const { t, locale } = useT();
  const { family, isParent } = useSession();
  const bal = stat?.balance ?? 0;
  const money = (n: number) => (n * family!.balRate).toLocaleString(locale, { style: 'currency', currency: family!.currency });
  const g = goal ? goalProgress(bal, goal.targetBal) : null;
  const earned = BADGES.filter((b) => badges.some((x) => x.badge === b.id));

  return (
    <Card style={{ gap: Spacing.sm }}>
      <View testID={`jar-${m.displayName}`} style={{ gap: Spacing.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row>
            <Avatar name={m.displayName} color={m.avatarColor} />
            <T variant="heading">{m.displayName}</T>
          </Row>
          <BalBadge value={bal} signed={false} />
        </Row>
        <T variant="caption" color="textMuted">
          {t('worth', { money: money(bal), rate: money(1) })}
        </T>
        {stat?.reserved ? (
          <T variant="caption" color="honeyDeep">
            {t('reservedBal', { n: stat.reserved })}
          </T>
        ) : null}

        <Row style={{ flexWrap: 'wrap' }}>
          {stat?.currentStreak ? <Pill icon="flame" label={t('streakDays', { n: stat.currentStreak })} fg={c.coral} bg={c.coralSoft} /> : null}
          {stat ? <Pill label={t('tasksThisWeek', { n: stat.tasksWeek })} fg={c.textMuted} bg={c.surfaceAlt} /> : null}
        </Row>

        {goal && g ? (
          <View style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="bodyBold" style={{ flex: 1 }} numberOfLines={1}>
                {t('goal')}: {goal.title}
              </T>
              <T variant="caption" color={g.left ? 'textMuted' : 'mint'}>
                {g.left ? t('goalLeft', { n: g.left }) : t('goalReachedLabel')}
              </T>
            </Row>
            <ProgressBar ratio={g.ratio} done={!g.left} label={`${goal.title}: ${bal}/${goal.targetBal}`} />
          </View>
        ) : null}

        <Pressable
          onPress={() => router.push({ pathname: '/rozetler', params: { member: m.id } })}
          accessibilityRole="button"
          accessibilityLabel={t('badgesOf', { name: m.displayName })}
          style={[styles.badges, { backgroundColor: c.surfaceAlt }]}>
          <Row gap={6} style={{ flex: 1 }}>
            {earned.slice(-5).map((b) => (
              <View key={b.id} style={[styles.badgeDot, { backgroundColor: c.honey }]}>
                <Ionicons name={b.icon} size={14} color={c.onHoney} />
              </View>
            ))}
            <T variant="caption" color="textMuted">
              {t('badgesCount', { n: earned.length, total: BADGES.length })}
            </T>
          </Row>
          <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
        </Pressable>

        <Row style={{ flexWrap: 'wrap' }}>
          {canEditGoal ? (
            <Button
              variant="secondary"
              icon="flag-outline"
              label={goal ? t('changeGoal') : t('setGoal')}
              onPress={() => router.push({ pathname: '/hedef', params: { member: m.id } })}
            />
          ) : null}
          {isParent ? (
            <Button
              variant="secondary"
              icon="add-circle-outline"
              label={t('giveBonus')}
              onPress={() => router.push({ pathname: '/bal-ver', params: { member: m.id } })}
            />
          ) : null}
        </Row>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', alignItems: 'center', padding: Spacing.sm, borderRadius: Radius.md },
  badgeDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
