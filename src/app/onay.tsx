import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SwipeDeck } from '@/components/swipe-deck';
import { ChoreTile } from '@/components/task-row';
import { TopBar } from '@/components/top-bar';
import { Avatar, BalBadge, Empty, ErrorText, Row, Screen, T } from '@/components/ui';
import { Viz, type VizMood } from '@/components/viz';
import { useTheme } from '@/hooks/use-theme';
import { repo, useQuery } from '@/lib/repo';
import type { Assignment } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

/** Ebeveynin onay kuyruğu: kanıtları kart kart geçer. Sağa onay, sola "tekrar denesin". */
export default function Onay() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, members } = useSession();
  const fid = family!.id;
  const { data } = useQuery(() => repo.listAssignments(fid), [fid]);
  const [mood, setMood] = useState<VizMood>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const queue = (data ?? []).filter((a) => a.status === 'submitted');

  async function decide(a: Assignment, yes: boolean) {
    setError(null);
    try {
      await repo.decide(a.id, yes, yes ? undefined : t('defaultRedo'));
      const name = a.assigneeId ? (byId[a.assigneeId]?.displayName ?? '') : '';
      setMood(yes ? 'party' : 'worried');
      setMsg(yes ? t('approvedMsg', { name, n: a.balValue }) : t('redoMsg', { name }));
      setTimeout(() => setMood('idle'), 1800);
    } catch (e) {
      setError(tError(e));
      throw e;
    }
  }

  return (
    <Screen>
      <TopBar title={t('reviewTitle')} right={queue.length ? <T variant="caption" color="textMuted">{t('leftCount', { n: queue.length })}</T> : null} />
      <Row style={{ justifyContent: 'center' }}>
        <Viz size={84} mood={queue.length ? mood : 'happy'} />
        {msg ? (
          <View style={[styles.bubble, { backgroundColor: c.surface, borderColor: c.border }]}>
            <T variant="bodyBold">{msg}</T>
          </View>
        ) : null}
      </Row>
      {queue.length ? (
        <>
          <T variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
            {t('reviewHint')}
          </T>
          <SwipeDeck
            items={queue}
            onSwipe={decide}
            yesLabel={t('swipeApprove')}
            noLabel={t('swipeRedo')}
            yesA11y={t('swipeApprove')}
            noA11y={t('redo')}
            renderCard={(a) => {
              const who = a.assigneeId ? byId[a.assigneeId] : undefined;
              return (
                <View style={styles.card}>
                  <View style={[styles.photo, { backgroundColor: c.honeySoft }]}>
                    {a.photoUrl ? (
                      <Image source={{ uri: a.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    ) : (
                      <ChoreTile icon={a.icon} size={110} />
                    )}
                  </View>
                  <View style={styles.info}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <T variant="heading" style={{ flex: 1 }} numberOfLines={2}>
                        {a.title}
                      </T>
                      <BalBadge value={a.balValue} />
                    </Row>
                    {who ? (
                      <Row>
                        <Avatar name={who.displayName} color={who.avatarColor} size={24} />
                        <T variant="caption" color="textMuted">
                          {who.displayName}
                        </T>
                      </Row>
                    ) : null}
                    {a.ai ? (
                      <T variant="caption">
                        {t('vizSays', { verdict: t(`verdict_${a.ai.verdict}`) })} · {t('sure', { n: a.ai.confidence })}
                        {'\n'}
                        <T variant="caption" color="textMuted">
                          {a.ai.explanation}
                        </T>
                      </T>
                    ) : null}
                  </View>
                </View>
              );
            }}
          />
        </>
      ) : (
        <Empty icon="checkmark-done-outline" title={t('reviewEmpty')} body={t('reviewEmptyBody')} />
      )}
      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1 },
  photo: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  info: { padding: 16, gap: 8 },
  bubble: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, flexShrink: 1 },
});
