import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LegalLinks } from '@/components/legal-links';
import { Button, Card, Chip, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { Viz } from '@/components/viz';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import { usePrefs, useT, type LangPref } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const langs: { v: LangPref; label: string }[] = [
  { v: 'tr', label: 'Türkçe' },
  { v: 'en', label: 'English' },
  { v: 'de', label: 'Deutsch' },
];

export default function Giris() {
  const c = useTheme();
  const { t, tError, lang } = useT();
  const prefs = usePrefs();
  const { signIn, signUp, resetPassword, enterDemo } = useSession();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    if (mode === 'up' && !consent) return setError(t('consentRequired'));
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'in') await signIn(email.trim(), password);
      else {
        await signUp(email.trim(), password);
        setInfo(t('signupDone'));
      }
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    setError(null);
    setInfo(null);
    if (!email.trim()) return setError(t('forgotNeedEmail'));
    setBusy(true);
    try {
      await resetPassword(email.trim());
      setInfo(t('resetSent'));
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {langs.map((x) => (
          <Chip key={x.v} label={x.label} selected={lang === x.v} onPress={() => prefs.set({ lang: x.v })} />
        ))}
      </Row>
      <View style={[styles.hero, { backgroundColor: c.honey }]}>
        <Viz size={130} mood="happy" style={{ alignSelf: 'center' }} />
        <T variant="display" style={{ color: c.onHoney }}>
          {t('appName')}
        </T>
        <T style={{ color: c.onHoney }}>{t('tagline')}</T>
      </View>

      {isSupabaseConfigured ? (
        <Card>
          <T variant="heading">{mode === 'in' ? t('signIn') : t('signUp')}</T>
          <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          {mode === 'up' ? (
            <T variant="caption" color="textMuted">
              {t('passwordHint')}
            </T>
          ) : null}
          {mode === 'up' ? (
            <Pressable
              onPress={() => setConsent(!consent)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
              accessibilityLabel={t('consentLabel')}
              testID="consent-check"
              style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={24} color={consent ? c.honeyDeep : c.textMuted} />
              <T variant="caption" style={{ flex: 1 }}>
                {t('consentLabel')}
              </T>
            </Pressable>
          ) : null}
          <ErrorText message={error} />
          {info ? (
            <T variant="caption" color="mint">
              {info}
            </T>
          ) : null}
          <Button label={mode === 'in' ? t('signIn') : t('signUp')} onPress={submit} loading={busy} disabled={!email || (mode === 'in' ? !password : password.length < 8 || !consent)} />
          <Button variant="ghost" label={mode === 'in' ? t('toSignUp') : t('toSignIn')} onPress={() => setMode(mode === 'in' ? 'up' : 'in')} />
          {mode === 'in' ? <Button variant="ghost" label={t('forgotPassword')} onPress={forgot} /> : null}
          <T variant="caption" color="textMuted">
            {t('socialLater')}
          </T>
        </Card>
      ) : (
        <Card tone="soft">
          <Row>
            <Ionicons name="flask-outline" size={20} color={c.honeyDeep} />
            <T variant="bodyBold">{t('demoTitle')}</T>
          </Row>
          <T color="textMuted">{t('demoBody')}</T>
        </Card>
      )}

      {!isSupabaseConfigured ? <Button label={t('demoCta')} icon="arrow-forward" onPress={enterDemo} /> : null}
      <Button variant="secondary" label={t('childDeviceEntry')} icon="tablet-portrait-outline" onPress={() => router.push('/cocuk-cihazi')} />
      <LegalLinks center />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: Radius.lg, padding: Spacing.xl, gap: Spacing.md },
});
