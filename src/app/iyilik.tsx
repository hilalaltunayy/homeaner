/**
 * İyilik Kovanı: ailenin iyiliklerini tek dokunuşla yazın. Bal yok; kişi sıralaması yok.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FeatureInfo } from '@/components/feature-info';
import { TopBar } from '@/components/top-bar';
import { Card, Chip, ErrorText, Row, Screen, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { timeAgo } from '@/lib/notification-text';
import { KINDNESS_KINDS, type KindnessKind } from '@/lib/family-life';
import { repo, useQuery } from '@/lib/repo';
import { tapFeedback } from '@/lib/sounds';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Iyilik() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, members, acting, isParent } = useSession();
  const fid = family!.id;
  const { data } = useQuery(() => repo.kindness(fid), [fid]);
  const doers = isParent ? members : members.filter((m) => m.id === acting?.id);
  const [who, setWho] = useState<string | null>(null);
  const doer = who ?? acting?.id ?? doers[0]?.id ?? null;
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const emoji = Object.fromEntries(KINDNESS_KINDS.map((k) => [k.kind, k.emoji]));

  async function log(kind: KindnessKind) {
    if (!doer) return;
    setError(null);
    setInfo(null);
    tapFeedback();
    try {
      await repo.logKindness(doer, kind);
      setInfo(t('kindLogged'));
    } catch (e) {
      setError(tError(e));
    }
  }

  return (
    <Screen>
      <TopBar title={t('feat_kindness_name')} />
      <FeatureInfo feature="kindness" />

      <Card tone="soft" style={{ alignItems: 'center', gap: 4 }}>
        <View testID="kindness-month" style={{ alignItems: 'center' }}>
          <T variant="display">{data?.month ?? 0}</T>
          <T variant="bodyBold">{t('kindMonth', { n: data?.month ?? 0 })}</T>
          <T variant="caption" color="textMuted">
            {t('kindTotal', { n: data?.total ?? 0 })}
          </T>
        </View>
      </Card>

      <T variant="heading">{t('kindAsk')}</T>
      {doers.length > 1 ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {doers.map((m) => (
            <Chip key={m.id} label={m.displayName} selected={doer === m.id} onPress={() => setWho(m.id)} />
          ))}
        </Row>
      ) : null}
      <View style={styles.grid}>
        {KINDNESS_KINDS.map((k) => (
          <Pressable
            key={k.kind}
            onPress={() => log(k.kind)}
            accessibilityRole="button"
            accessibilityLabel={t(`kind_${k.kind}`)}
            style={({ pressed }) => [styles.cell, { backgroundColor: c.surface, borderColor: c.border }, pressed && { transform: [{ scale: 0.96 }] }]}>
            <T style={{ fontSize: 28, lineHeight: 34 }}>{k.emoji}</T>
            <T variant="caption" style={{ textAlign: 'center' }}>
              {t(`kind_${k.kind}`)}
            </T>
            {data?.kinds[k.kind] ? (
              <T variant="caption" color="honeyDeep">
                ×{data.kinds[k.kind]}
              </T>
            ) : null}
          </Pressable>
        ))}
      </View>
      {info ? <T color="mint">{info}</T> : null}
      <ErrorText message={error} />

      {data?.recent.length ? (
        <>
          <T variant="heading">{t('kindRecent')}</T>
          <Card>
            {data.recent.map((r) => (
              <Row key={r.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                <T variant="caption" style={{ flex: 1 }}>
                  {emoji[r.kind]} {byId[r.memberId]?.displayName ?? '—'} · {t(`kind_${r.kind}`)}
                </T>
                <T variant="caption" color="textMuted">
                  {timeAgo(r.createdAt, t)}
                </T>
              </Row>
            ))}
          </Card>
        </>
      ) : null}
      <T variant="caption" color="textMuted">
        {t('kindChallenge')}
      </T>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  cell: { flexBasis: '22%', flexGrow: 1, alignItems: 'center', gap: 2, borderWidth: 1, borderRadius: Radius.md, paddingVertical: Spacing.sm },
});
