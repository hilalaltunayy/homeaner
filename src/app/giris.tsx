import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useSession } from '@/providers/session';

export default function Giris() {
  const c = useTheme();
  const { signIn, signUp, enterDemo } = useSession();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'in') await signIn(email.trim(), password);
      else {
        await signUp(email.trim(), password);
        setInfo('Hesabın oluşturuldu. E-postana gelen bağlantıyla doğrulayıp giriş yapabilirsin.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={[styles.hero, { backgroundColor: c.honey }]}>
        <View style={[styles.logo, { backgroundColor: '#FFF9EC' }]}>
          <Ionicons name="happy-outline" size={40} color="#2A2430" />
        </View>
        <T variant="display" style={{ color: '#2A2430' }}>
          Her Yer Her Yerde
        </T>
        <T style={{ color: '#2A2430' }}>Evin işleri paylaşılır, emek bal olur. Kovanını kur, görevleri dağıt, birlikte kazanın.</T>
      </View>

      {isSupabaseConfigured ? (
        <Card>
          <T variant="heading">{mode === 'in' ? 'Giriş yap' : 'Hesap oluştur'}</T>
          <Field label="E-posta" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          <ErrorText message={error} />
          {info ? <T variant="caption" color="mint">{info}</T> : null}
          <Button label={mode === 'in' ? 'Giriş yap' : 'Hesap oluştur'} onPress={submit} loading={busy} disabled={!email || password.length < 6} />
          <Button
            variant="ghost"
            label={mode === 'in' ? 'Hesabın yok mu? Kayıt ol' : 'Zaten hesabın var mı? Giriş yap'}
            onPress={() => setMode(mode === 'in' ? 'up' : 'in')}
          />
          <T variant="caption" color="textMuted">
            Apple ve Google ile giriş, mağaza derlemesinde eklenecek.
          </T>
        </Card>
      ) : (
        <Card tone="soft">
          <Row>
            <Ionicons name="flask-outline" size={20} color={c.honeyDeep} />
            <T variant="bodyBold">Demo modu</T>
          </Row>
          <T color="textMuted">
            Supabase bilgileri henüz .env dosyasına girilmedi. Örnek "Yılmaz Kovanı" ile uygulamayı gezebilirsin; yaptığın değişiklikler sadece bu oturumda kalır.
          </T>
        </Card>
      )}

      {!isSupabaseConfigured ? <Button label="Demo kovanı gez" icon="arrow-forward" onPress={enterDemo} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: Radius.lg, padding: Spacing.xl, gap: Spacing.md, marginTop: Spacing.lg },
  logo: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
