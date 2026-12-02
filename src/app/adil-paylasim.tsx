/**
 * Adil Paylaşım Karnesi: haftalık emek dağılımı (görevler + görünmeyen işler) ve 10 dakikalık aile toplantısı.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';

import { FeatureInfo } from '@/components/feature-info';
import { TopBar } from '@/components/top-bar';
import { Avatar, Button, Card, Chip, ErrorText, ProgressBar, Row, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fairBalance, INVISIBLE_KINDS, INVISIBLE_MINUTES, type InvisibleKind } from '@/lib/family-life';
import { repo, useQuery } from '@/lib/repo';
import { isParentRole } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function AdilPaylasim() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, members, acting, isParent } = useSession();
  const fid = family!.id;
  const [week, setWeek] = useState(0);
  const { data } = useQuery(() => repo.fairShare(fid, week), [fid, week]);
  const adults = members.filter((m) => isParentRole(m.role) || m.role === 'teen' || m.role === 'helper');
  const [who, setWho] = useState<string | null>(null);
  const author = who ?? (acting && adults.some((a) => a.id === acting.id) ? acting.id : (adults[0]?.id ?? null));
  const { data: recent } = useQuery(() => (author ? repo.recentInvisible(fid, author) : Promise.resolve([])), [fid, author]);
  const [kind, setKind] = useState<InvisibleKind>('planning');
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const rows = (data?.members ?? []).filter((r) => r.taskMinutes + r.invisibleMinutes > 0 || isParentRole(byId[r.memberId]?.role ?? 'child'));
  const balance = fairBalance((data?.members ?? []).filter((r) => isParentRole(byId[r.memberId]?.role ?? 'child')).map((r) => r.share));

  async function run(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await fn();
      if (done) setInfo(done);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TopBar title={t('feat_fair_name')} />
      <FeatureInfo feature="fair" />

      <Row>
        <Chip label={t('fairWeekThis')} selected={week === 0} onPress={() => setWeek(0)} />
        <Chip label={t('fairWeekLast')} selected={week === 1} onPress={() => setWeek(1)} />
      </Row>

      <Card style={{ gap: Spacing.md }}>
        <View testID="fair-share" style={{ gap: Spacing.md }}>
          {data && data.totalMinutes === 0 ? <T color="textMuted">{t('fairEmpty')}</T> : null}
          {rows.map((r) => {
            const m = byId[r.memberId];
            if (!m) return null;
            return (
              <View key={r.memberId} style={{ gap: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row style={{ flex: 1 }}>
                    <Avatar name={m.displayName} color={m.avatarColor} size={30} />
                    <T variant="bodyBold">{m.displayName}</T>
                  </Row>
                  <T variant="heading">%{r.share}</T>
                </Row>
                <ProgressBar ratio={r.share / 100} label={`${m.displayName} %${r.share}`} />
                <T variant="caption" color="textMuted">
                  {t('fairTasks', { n: r.tasks })}
                  {r.invisibleMinutes ? ` · ${t('fairInvisibleMin', { n: r.invisibleMinutes })}` : ''}
                </T>
              </View>
            );
          })}
          <T variant="caption" color="textMuted">
            {t('fairTaskNote')}
          </T>
          {balance !== 'empty' ? (
            <T variant="bodyBold" color={balance === 'balanced' ? 'mint' : 'coral'}>
              {balance === 'balanced' ? t('fairBalanced') : t('fairUnbalanced')}
            </T>
          ) : null}
        </View>
      </Card>

      {adults.length ? (
        <Card style={{ gap: Spacing.sm }}>
          <T variant="heading">{t('invisibleLog')}</T>
          <T variant="label" color="textMuted">
            {t('invisibleWho')}
          </T>
          <Row style={{ flexWrap: 'wrap' }}>
            {adults.map((m) => (
              <Chip key={m.id} label={m.displayName} selected={author === m.id} onPress={() => setWho(m.id)} />
            ))}
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>
            {INVISIBLE_KINDS.map((k) => (
              <Chip key={k.kind} icon={k.icon} label={t(`inv_${k.kind}`)} selected={kind === k.kind} onPress={() => setKind(k.kind)} />
            ))}
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>
            {INVISIBLE_MINUTES.map((n) => (
              <Chip key={n} label={t('minutesShort', { n })} selected={minutes === n} onPress={() => setMinutes(n)} />
            ))}
          </Row>
          <Button
            icon="add"
            label={t('invisibleLog')}
            loading={busy}
            disabled={!author}
            onPress={() => run(() => repo.logInvisible(author!, kind, minutes), t('invisibleAdded'))}
          />
          {info ? <T color="mint">{info}</T> : null}
          <ErrorText message={error} />
          {recent?.length ? (
            <View style={{ gap: 4 }}>
              <T variant="caption" color="textMuted">
                {t('invisibleRecent')}
              </T>
              {recent.map((w) => (
                <Row key={w.id} style={{ justifyContent: 'space-between' }}>
                  <T variant="caption" style={{ flex: 1 }}>
                    {t(`inv_${w.kind}`)} · {t('minutesShort', { n: w.minutes })}
                  </T>
                  <Button variant="ghost" label={t('undo')} onPress={() => run(() => repo.undoInvisible(w.id))} />
                </Row>
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {week === 0 ? (
        <Card tone="soft" style={{ gap: Spacing.sm }}>
          <Row>
            <Ionicons name="people-outline" size={20} color={c.honeyDeep} />
            <T variant="heading" style={{ flex: 1 }}>
              {t('meetingTitle')}
            </T>
          </Row>
          {(['meeting_q1', 'meeting_q2', 'meeting_q3'] as const).map((q, i) => (
            <T key={q}>
              {i + 1}. {t(q)}
            </T>
          ))}
          {data?.meetingDone ? (
            <T variant="bodyBold" color="mint">
              {t('meetingDone')}
            </T>
          ) : isParent ? (
            <Button variant="secondary" icon="checkmark" label={t('meetingMark')} onPress={() => run(() => repo.markMeeting(fid))} />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}
