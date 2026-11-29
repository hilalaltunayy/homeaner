/**
 * Birikim hedefi: çocuk kendisi, ebeveyn herkes için koyabilir. Kişi başına bir aktif hedef.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TopBar } from '@/components/top-bar';
import { Button, Chip, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const TARGETS = [50, 100, 200, 500];

export default function Hedef() {
  const { t, tError } = useT();
  const { family, members } = useSession();
  const { member } = useLocalSearchParams<{ member: string }>();
  const m = members.find((x) => x.id === member);
  const { data: goals } = useQuery(() => repo.listGoals(family!.id), [family!.id]);
  const existing = goals?.find((g) => g.memberId === member);
  const [title, setTitle] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const vTitle = title ?? existing?.title ?? '';
  const vTarget = target ?? (existing ? String(existing.targetBal) : '');
  const targetNum = Number.parseInt(vTarget, 10);
  const valid = vTitle.trim().length > 0 && Number.isInteger(targetNum) && targetNum > 0;

  async function run(kind: 'save' | 'remove') {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'save') await repo.setGoal(member, vTitle, targetNum);
      else if (existing) await repo.removeGoal(existing.id);
      router.back();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen footer={<Button label={t('save')} disabled={!valid} loading={busy === 'save'} onPress={() => run('save')} />}>
      <TopBar title={t('goalFor', { name: m?.displayName ?? '' })} close />
      <Field label={t('goalTitle')} placeholder={t('goalTitlePlaceholder')} value={vTitle} onChangeText={setTitle} maxLength={60} />
      <Field
        label={t('goalTarget')}
        value={vTarget}
        onChangeText={(v) => setTarget(v.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={6}
      />
      <Row style={{ flexWrap: 'wrap' }}>
        {TARGETS.map((n) => (
          <Chip key={n} label={t('bal', { n })} selected={vTarget === String(n)} onPress={() => setTarget(String(n))} />
        ))}
      </Row>
      <T variant="caption" color="textMuted">
        {t('bonusHint')}
      </T>
      <ErrorText message={error} />
      {existing ? (
        <Button variant="danger" icon="trash-outline" label={t('removeGoal')} loading={busy === 'remove'} onPress={() => run('remove')} />
      ) : null}
    </Screen>
  );
}
