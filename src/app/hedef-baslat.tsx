/**
 * Birlikte hedef başlatma (ebeveyn): hazır tema, görev sayısı, süre ve istenirse dost kovanlar.
 * Serbest metin yoktur; başka ailelere yalnızca hazır seçenekler gider.
 */
import { router } from 'expo-router';
import { useState } from 'react';

import { TopBar } from '@/components/top-bar';
import { Button, Chip, ErrorText, Row, Screen, T } from '@/components/ui';
import { repo, useQuery } from '@/lib/repo';
import { CHALLENGE_DAYS, CHALLENGE_TARGETS, CHALLENGE_THEMES, type ChallengeTheme } from '@/lib/social';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function HedefBaslat() {
  const { t, tError } = useT();
  const { family, isParent } = useSession();
  const fid = family!.id;
  const { data: social } = useQuery(() => repo.socialOverview(fid), [fid]);
  const friends = (social?.friends ?? []).filter((f) => f.status === 'accepted');
  const [theme, setTheme] = useState<ChallengeTheme>('teamwork');
  const [target, setTarget] = useState(20);
  const [days, setDays] = useState(7);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await repo.createChallenge(fid, { theme, target, days, friendIds: picked });
      router.back();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  if (!isParent) {
    return (
      <Screen>
        <TopBar title={t('startChallenge')} close />
        <ErrorText message={t('E_NOT_PARENT')} />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label={t('startChallenge')} loading={busy} onPress={save} />}>
      <TopBar title={t('startChallenge')} close />
      <T color="textMuted">{t('challengesHint')}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {CHALLENGE_THEMES.map((x) => (
          <Chip key={x} label={t(`theme_${x}`)} selected={theme === x} onPress={() => setTheme(x)} />
        ))}
      </Row>
      <T variant="label" color="textMuted">
        {t('challengeTarget')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {CHALLENGE_TARGETS.map((n) => (
          <Chip key={n} label={String(n)} selected={target === n} onPress={() => setTarget(n)} />
        ))}
      </Row>
      <T variant="label" color="textMuted">
        {t('challengeDays')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {CHALLENGE_DAYS.map((n) => (
          <Chip key={n} label={t('daysCount', { n })} selected={days === n} onPress={() => setDays(n)} />
        ))}
      </Row>
      {friends.length ? (
        <>
          <T variant="label" color="textMuted">
            {t('challengeWith')}
          </T>
          <Row style={{ flexWrap: 'wrap' }}>
            {friends.map((f) => (
              <Chip
                key={f.familyId}
                icon="people-outline"
                label={f.alias}
                selected={picked.includes(f.familyId)}
                onPress={() => setPicked((cur) => (cur.includes(f.familyId) ? cur.filter((x) => x !== f.familyId) : [...cur, f.familyId]))}
              />
            ))}
          </Row>
        </>
      ) : null}
      <T variant="caption" color="textMuted">
        {picked.length ? t('challengeVerified') : t('challengeSolo')}
      </T>
      <ErrorText message={error} />
    </Screen>
  );
}
