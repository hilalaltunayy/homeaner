/**
 * Aile Hayali: ortak hedef; herkes kendi kavanozundan bal katar.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { FeatureInfo } from '@/components/feature-info';
import { ChoreTile } from '@/components/task-row';
import { TopBar } from '@/components/top-bar';
import { Avatar, BalBadge, Button, Card, Chip, ErrorText, Field, ProgressBar, Row, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const TARGETS = [100, 200, 300, 500];
const AMOUNTS = [5, 10, 20];

export default function Hayal() {
  const { t, tError } = useT();
  const { family, members, acting, isParent } = useSession();
  const fid = family!.id;
  const { data: dream } = useQuery(() => repo.dream(fid), [fid]);
  const { data: stats } = useQuery(() => repo.memberStats(fid), [fid]);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState(200);
  const [who, setWho] = useState<string | null>(null);
  const [amount, setAmount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  // Çocuk modunda yalnızca kendi kavanozu; ebeveyn herkes adına verebilir
  const givers = isParent ? members : members.filter((m) => m.id === acting?.id);
  const giver = who ?? acting?.id ?? givers[0]?.id ?? null;
  const st = stats?.find((s) => s.memberId === giver);
  const available = st ? st.balance - st.reserved : 0;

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

  const form = (
    <Card style={{ gap: Spacing.sm }}>
      <Field label={t('dreamName')} placeholder={t('dreamNamePh')} value={title} onChangeText={setTitle} maxLength={60} />
      <T variant="label" color="textMuted">
        {t('dreamTarget')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {TARGETS.map((n) => (
          <Chip key={n} label={t('bal', { n })} selected={target === n} onPress={() => setTarget(n)} />
        ))}
      </Row>
      <Button
        icon="sparkles-outline"
        label={t('dreamStart')}
        disabled={!title.trim()}
        loading={busy}
        onPress={() =>
          run(async () => {
            await repo.createDream(fid, title, 'heart', target);
            setCreating(false);
            setTitle('');
          })
        }
      />
    </Card>
  );

  return (
    <Screen>
      <TopBar title={t('feat_dream_name')} />
      <FeatureInfo feature="dream" />
      <ErrorText message={error} />
      {info ? <T color="mint">{info}</T> : null}

      {!dream ? (
        <>
          <T color="textMuted">{t('dreamNone')}</T>
          {isParent ? form : null}
        </>
      ) : (
        <>
          <Card tone={dream.reachedAt ? 'soft' : 'surface'} style={{ gap: Spacing.sm }}>
            <View testID="dream" style={{ gap: Spacing.sm }}>
              <Row>
                <ChoreTile icon={dream.icon} size={46} />
                <T variant="heading" style={{ flex: 1 }}>
                  {dream.title}
                </T>
              </Row>
              <ProgressBar ratio={dream.progress / dream.target} done={!!dream.reachedAt} label={dream.title} />
              <T variant="bodyBold" color={dream.reachedAt ? 'mint' : 'text'}>
                {dream.reachedAt ? t('dreamReached') : t('dreamProgress', { n: dream.progress, target: dream.target })}
              </T>
              {dream.contributors.length ? (
                <>
                  <T variant="label" color="textMuted">
                    {t('dreamContributors')}
                  </T>
                  {dream.contributors.map((x) => {
                    const m = byId[x.memberId];
                    return m ? (
                      <Row key={x.memberId} style={{ justifyContent: 'space-between' }}>
                        <Row>
                          <Avatar name={m.displayName} color={m.avatarColor} size={28} />
                          <T>{m.displayName}</T>
                        </Row>
                        <BalBadge value={x.bal} signed={false} />
                      </Row>
                    ) : null;
                  })}
                </>
              ) : null}
            </View>
          </Card>

          {!dream.reachedAt ? (
            <Card style={{ gap: Spacing.sm }}>
              <T variant="heading">{t('dreamContribute')}</T>
              {givers.length > 1 ? (
                <>
                  <T variant="label" color="textMuted">
                    {t('dreamWho')}
                  </T>
                  <Row style={{ flexWrap: 'wrap' }}>
                    {givers.map((m) => (
                      <Chip key={m.id} label={m.displayName} selected={giver === m.id} onPress={() => setWho(m.id)} />
                    ))}
                  </Row>
                </>
              ) : null}
              <T variant="caption" color="textMuted">
                {t('dreamAvailable', { n: Math.max(0, available) })}
              </T>
              <Row style={{ flexWrap: 'wrap' }}>
                {AMOUNTS.map((n) => (
                  <Chip key={n} label={t('bal', { n })} selected={amount === n} onPress={() => setAmount(n)} />
                ))}
              </Row>
              <Button
                icon="heart"
                label={t('dreamContribute')}
                loading={busy}
                disabled={!giver || available < amount}
                onPress={() => run(() => repo.contributeDream(dream.id, giver!, amount), t('dreamThanks'))}
              />
            </Card>
          ) : null}

          {isParent ? (creating ? form : <Button variant="ghost" icon="add" label={t('dreamNew')} onPress={() => setCreating(true)} />) : null}
        </>
      )}
    </Screen>
  );
}
