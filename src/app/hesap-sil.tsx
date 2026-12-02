/**
 * Hesabı silme (App Store zorunluluğu). Geri alınamaz; ne olacağı açıkça yazılır ve onay için bir sözcük yazdırılır.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';

import { TopBar } from '@/components/top-bar';
import { Button, Card, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function HesapSil() {
  const c = useTheme();
  const { t, tError, locale } = useT();
  const { isDemo, deleteAccount, signOut } = useSession();
  const { data: preview } = useQuery(() => repo.deletionPreview(), []);
  const word = t('deleteConfirmWord');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim().toLocaleUpperCase(locale) === word.toLocaleUpperCase(locale);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (e) {
      setError(tError(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TopBar title={t('deleteAccountTitle')} />
      <Card tone="soft" style={{ gap: 8 }}>
        <Row>
          <Ionicons name="warning" size={22} color={c.coral} />
          <T variant="heading">{t('deleteAccountBody')}</T>
        </Row>
        {preview ? <T testID="delete-scope">{preview.soleFamilies > 0 ? t('deleteAccountSole') : t('deleteAccountShared')}</T> : null}
        <T variant="caption" color="textMuted">
          {t('deleteSubscriptionNote')}
        </T>
      </Card>
      {isDemo ? (
        <>
          <T color="textMuted">{t('deleteDemo')}</T>
          <Button variant="secondary" label={t('exitDemo')} icon="log-out-outline" onPress={signOut} />
        </>
      ) : (
        <Card>
          <Field label={t('deleteTypeToConfirm', { word })} value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} />
          <ErrorText message={error} />
          <Button variant="danger" label={t('deleteAccountCta')} icon="trash-outline" onPress={remove} loading={busy} disabled={!matches} />
        </Card>
      )}
    </Screen>
  );
}
