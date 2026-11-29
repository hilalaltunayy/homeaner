import { useState } from 'react';

import { Button, Card, Chip, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { useSession } from '@/providers/session';

export default function KovanKur() {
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
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const ready = myName.trim().length > 0 && (mode === 'new' ? familyName.trim().length > 0 : code.trim().length >= 4);

  return (
    <Screen>
      <T variant="title">Kovanını kur</T>
      <T color="textMuted">Kovan, evdeki herkesin görevlerinin, ballarının ve kavanozunun bir arada durduğu yer.</T>
      <Row>
        <Chip label="Yeni kovan" icon="add-circle-outline" selected={mode === 'new'} onPress={() => setMode('new')} />
        <Chip label="Davet koduyla katıl" icon="key-outline" selected={mode === 'join'} onPress={() => setMode('join')} />
      </Row>
      <Card>
        {mode === 'new' ? (
          <Field label="Kovan adı" placeholder="Örn. Yılmaz Kovanı" value={familyName} onChangeText={setFamilyName} />
        ) : (
          <Field label="Davet kodu" placeholder="Örn. BAL-4821" autoCapitalize="characters" value={code} onChangeText={setCode} />
        )}
        <Field label="Kovanda görünecek adın" placeholder="Örn. Ayşe" value={myName} onChangeText={setMyName} />
        <ErrorText message={error} />
        <Button label={mode === 'new' ? 'Kovanı kur' : 'Kovana katıl'} onPress={submit} loading={busy} disabled={!ready} />
      </Card>
      <T variant="caption" color="textMuted">
        Telefonu olmayan çocukları kovanı kurduktan sonra "Kovan" sekmesinden eklersin. Çocuklar için e-posta gerekmez.
      </T>
      <Button variant="ghost" label="Çıkış yap" onPress={signOut} />
    </Screen>
  );
}
