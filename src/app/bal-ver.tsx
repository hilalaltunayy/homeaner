/**
 * Ebeveyn bir çocuğa ekstra bal verir ya da düzeltme yapar. Sadece kavanoz defterine yazılır.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { TopBar } from '@/components/top-bar';
import { Button, Chip, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { useT } from '@/providers/prefs';
import { repo } from '@/lib/repo';
import { useSession } from '@/providers/session';

const AMOUNTS = [5, 10, 20, 50];

export default function BalVer() {
  const { t, tError } = useT();
  const { members, isParent } = useSession();
  const { member } = useLocalSearchParams<{ member: string }>();
  const m = members.find((x) => x.id === member);
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [amount, setAmount] = useState('10');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Number.parseInt(amount, 10);
  const valid = Number.isInteger(n) && n > 0;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await repo.giveBonus(member, mode === 'add' ? n : -n, note.trim() || null);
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
        <TopBar title={t('giveBonus')} close />
        <ErrorText message={t('E_NOT_PARENT')} />
      </Screen>
    );
  }

  return (
    <Screen footer={<Button label={t('save')} disabled={!valid} loading={busy} onPress={save} />}>
      <TopBar title={t('bonusTitle', { name: m?.displayName ?? '' })} close />
      <Row>
        <Chip icon="add-circle-outline" label={t('bonusAdd')} selected={mode === 'add'} onPress={() => setMode('add')} />
        <Chip icon="remove-circle-outline" label={t('bonusRemove')} selected={mode === 'remove'} onPress={() => setMode('remove')} />
      </Row>
      <Field label={t('bonusAmount')} value={amount} onChangeText={(v) => setAmount(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} />
      <Row style={{ flexWrap: 'wrap' }}>
        {AMOUNTS.map((a) => (
          <Chip key={a} label={t('bal', { n: a })} selected={amount === String(a)} onPress={() => setAmount(String(a))} />
        ))}
      </Row>
      <Field label={t('bonusNote')} placeholder={t('bonusNotePlaceholder')} value={note} onChangeText={setNote} maxLength={80} />
      <T variant="caption" color="textMuted">
        {t('bonusHint')}
      </T>
      <ErrorText message={error} />
    </Screen>
  );
}
