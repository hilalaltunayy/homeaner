import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SwipeDeck } from '@/components/swipe-deck';
import { ChoreTile } from '@/components/task-row';
import { TopBar } from '@/components/top-bar';
import { BalBadge, Empty, ErrorText, Pill, Row, Screen, T } from '@/components/ui';
import { Viz, type VizMood } from '@/components/viz';
import { useTheme } from '@/hooks/use-theme';
import { dueLabel } from '@/lib/format';
import { repo, useQuery } from '@/lib/repo';
import type { Assignment } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

/**
 * Ortadaki görevler: ebeveyn görevi kimseye atamadan "ortaya" atar.
 * Her üye kartları kaydırır: sağa = "ben yaparım", sola = "geç". İlk alan kazanır.
 */
export default function Ortada() {
  const c = useTheme();
  const { t, tError, locale } = useT();
  const { family, acting } = useSession();
  const fid = family!.id;
  const meId = acting?.id ?? '';
  const { data } = useQuery(() => repo.listAssignments(fid), [fid]);
  const { data: passes } = useQuery(() => repo.listPasses(fid, meId), [fid, meId]);
  const [mood, setMood] = useState<VizMood>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pool = (data ?? []).filter((a) => a.status === 'open' && !(passes ?? []).includes(a.id));

  async function swipe(a: Assignment, yes: boolean) {
    setError(null);
    try {
      if (yes) {
        await repo.claim(a.id, meId);
        setMood('laugh');
        setMsg(t('claimedMsg', { n: a.balValue }));
      } else {
        await repo.pass(a.id, meId);
        setMood('idle');
        setMsg(t('skippedMsg'));
      }
      setTimeout(() => setMood('idle'), 1600);
    } catch (e) {
      setMood('surprised');
      setError(tError(e));
      throw e;
    }
  }

  return (
    <Screen>
      <TopBar title={t('poolTitle')} right={pool.length ? <T variant="caption" color="textMuted">{t('leftCount', { n: pool.length })}</T> : null} />
      <Row style={{ justifyContent: 'center' }}>
        <Viz size={84} mood={pool.length ? mood : 'party'} />
        {msg ? (
          <View style={[styles.bubble, { backgroundColor: c.surface, borderColor: c.border }]}>
            <T variant="bodyBold">{msg}</T>
          </View>
        ) : null}
      </Row>
      {pool.length ? (
        <>
          <T variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
            {t('poolHint')}
          </T>
          <SwipeDeck
            items={pool}
            onSwipe={swipe}
            yesLabel={t('swipeClaim')}
            noLabel={t('swipeSkip')}
            yesA11y={t('claim')}
            noA11y={t('swipeSkip')}
            renderCard={(a) => (
              <View style={styles.card}>
                <View style={[styles.art, { backgroundColor: c.honeySoft }]}>
                  <ChoreTile icon={a.icon} size={130} />
                </View>
                <View style={styles.info}>
                  <T variant="title" numberOfLines={2}>
                    {a.title}
                  </T>
                  <Row style={{ flexWrap: 'wrap' }}>
                    <BalBadge value={a.balValue} size="lg" />
                    <Pill label={dueLabel(a.dueAt, t, locale)} fg={c.text} bg={c.surfaceAlt} />
                  </Row>
                </View>
              </View>
            )}
          />
        </>
      ) : (
        <Empty icon="sparkles-outline" title={t('poolEmpty')} body={t('poolEmptyBody')} />
      )}
      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  info: { padding: 18, gap: 10 },
  bubble: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, flexShrink: 1 },
});
