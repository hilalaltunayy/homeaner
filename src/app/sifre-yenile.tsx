/**
 * Şifre yenileme: e-postadaki bağlantı uygulamayı bu ekranda açar. Oturum anahtarları bağlantıdan alınır,
 * kişi yeni şifresini yazar. Giriş yapmadan da açılabilir.
 */
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';

import { TopBar } from '@/components/top-bar';
import { Button, Card, ErrorText, Field, Screen, T } from '@/components/ui';
import { parseRecoveryLink } from '@/lib/auth-link';
import { supabase } from '@/lib/supabase';
import { useT } from '@/providers/prefs';

export default function SifreYenile() {
  const { t, tError } = useT();
  const url = Linking.useURL();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!supabase) return setReady(false);
    const db = supabase;
    let alive = true;
    (async () => {
      const link = parseRecoveryLink(url);
      if (link) {
        const { error: e } = await db.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken });
        if (alive) setReady(!e);
        return;
      }
      // Web'de oturum bağlantıdan kendiliğinden kurulmuş olabilir
      const { data } = await db.auth.getSession();
      if (alive) setReady(Boolean(data.session));
    })();
    return () => {
      alive = false;
    };
  }, [url]);

  async function save() {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      const { error: e } = await supabase.auth.updateUser({ password });
      if (e) throw new Error(e.message);
      setDone(true);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TopBar title={t('resetTitle')} />
      {done ? (
        <Card tone="soft">
          <T color="mint">{t('resetDone')}</T>
          <Button label={t('back')} onPress={() => router.replace('/')} />
        </Card>
      ) : ready === false ? (
        <Card>
          <T color="coral">{t('resetInvalid')}</T>
          <Button variant="secondary" label={t('back')} onPress={() => router.replace('/')} />
        </Card>
      ) : (
        <Card>
          <Field label={t('resetNew')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
          <ErrorText message={error} />
          <Button label={t('resetSave')} onPress={save} loading={busy} disabled={ready !== true || password.length < 8} />
        </Card>
      )}
    </Screen>
  );
}
