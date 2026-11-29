/**
 * Bir kişinin rozetleri: kazanılanlar renkli ve tarihli; kilitliler gri, ne kadar kaldığı yazılı.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Card, ProgressBar, Row, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BADGES, badgeProgress } from '@/lib/badges';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Rozetler() {
  const c = useTheme();
  const { t, locale } = useT();
  const { family, members, acting } = useSession();
  const { member } = useLocalSearchParams<{ member?: string }>();
  const id = member ?? acting?.id ?? '';
  const m = members.find((x) => x.id === id);
  const fid = family!.id;
  const { data: badges } = useQuery(() => repo.listBadges(fid), [fid]);
  const { data: stats } = useQuery(() => repo.memberStats(fid), [fid]);
  const { data: goals } = useQuery(() => repo.listGoals(fid), [fid]);
  const { data: redemptions } = useQuery(() => repo.listRedemptions(fid), [fid]);
  const s = stats?.find((x) => x.memberId === id);
  const mine = (badges ?? []).filter((b) => b.memberId === id);
  const progress = {
    tasksDone: s?.tasksDone ?? 0,
    currentStreak: s?.currentStreak ?? 0,
    balance: s?.balance ?? 0,
    redeemed: (redemptions ?? []).filter((r) => r.memberId === id && r.status === 'approved').length,
    goalsReached: (goals ?? []).filter((g) => g.memberId === id && g.reachedAt).length,
  };

  return (
    <Screen>
      <TopBar title={t('badgesOf', { name: m?.displayName ?? '' })} />
      <Row style={{ flexWrap: 'wrap' }}>
        <T color="textMuted">{t('badgesCount', { n: mine.length, total: BADGES.length })}</T>
        {s ? (
          <T color="textMuted">
            · {t('streakDays', { n: s.currentStreak })} · {t('bestStreak', { n: s.bestStreak })}
          </T>
        ) : null}
      </Row>
      <View style={styles.grid}>
        {BADGES.map((b) => {
          const earned = mine.find((x) => x.badge === b.id);
          const p = badgeProgress(b, progress);
          return (
            <Card key={b.id} tone={earned ? 'soft' : 'surface'} style={styles.cell}>
              <View
                testID={`badge-${b.id}`}
                accessible
                accessibilityLabel={`${t(`badge_${b.id}`)}${earned ? '' : ` (${t('badgeLocked', { n: p.left })})`}`}
                style={{ gap: 6, alignItems: 'center' }}>
                <View style={[styles.icon, { backgroundColor: earned ? c.honey : c.surfaceAlt }]}>
                  <Ionicons name={earned ? b.icon : 'lock-closed'} size={26} color={earned ? c.onHoney : c.textMuted} />
                </View>
                <T variant="bodyBold" style={{ textAlign: 'center' }} numberOfLines={2}>
                  {t(`badge_${b.id}`)}
                </T>
                <T variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
                  {t(`badgeDesc_${b.id}`)}
                </T>
                {earned ? (
                  <T variant="caption" color="mint">
                    {t('badgeEarnedOn', { date: new Date(earned.earnedAt).toLocaleDateString(locale) })}
                  </T>
                ) : (
                  <View style={{ alignSelf: 'stretch', gap: 4 }}>
                    <ProgressBar ratio={p.ratio} />
                    <T variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
                      {t('badgeLocked', { n: p.left })}
                    </T>
                  </View>
                )}
              </View>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  cell: { flexBasis: '47%', flexGrow: 1 },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
