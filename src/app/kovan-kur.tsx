import { useState } from 'react';

import { Button, Card, Chip, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { Viz } from '@/components/viz';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function KovanKur() {
  const { t, tError } = useT();
  const { createFamily, joinFamily, signOut } = useSession();
  const [mode, setMode] = useState<'new' | 'join'>('new');
  const [familyName, setFamilyName] = useState('');
  const [myName, setMyName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'new') await createFamily(familyName.trim(), myName.trim());
      else await joinFamily(code, myName.trim());
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  const ready = myName.trim().length > 0 && (mode === 'new' ? familyName.trim().length > 0 : code.trim().length >= 4);

  return (
    <Screen>
      <Viz size={110} mood="listen" style={{ alignSelf: 'center' }} />
      <T variant="title">{t('setupTitle')}</T>
      <T color="textMuted">{t('setupBody')}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        <Chip label={t('newHive')} icon="add-circle-outline" selected={mode === 'new'} onPress={() => setMode('new')} />
        <Chip label={t('joinWithCode')} icon="key-outline" selected={mode === 'join'} onPress={() => setMode('join')} />
      </Row>
      <Card>
        {mode === 'new' ? (
          <Field label={t('hiveName')} placeholder={t('hiveNamePh')} value={familyName} onChangeText={setFamilyName} />
        ) : (
          <Field label={t('inviteCode')} placeholder="BAL-4821" autoCapitalize="characters" value={code} onChangeText={setCode} />
        )}
        <Field label={t('yourName')} placeholder={t('yourNamePh')} value={myName} onChangeText={setMyName} />
        <ErrorText message={error} />
        <Button label={mode === 'new' ? t('createHive') : t('joinHive')} onPress={submit} loading={busy} disabled={!ready} />
      </Card>
      <T variant="caption" color="textMuted">
        {t('setupHint')}
      </T>
      <Button variant="ghost" label={t('signOut')} onPress={signOut} />
    </Screen>
  );
}
