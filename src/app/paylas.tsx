/**
 * Paylaşım kartı: haftanın puanı. Kişi adı, yaş ya da fotoğraf içermez.
 * Metin paylaşılır; görsel olarak paylaşmak için ekran görüntüsü alınabilir.
 */
import { useState } from 'react';
import { Linking, Platform, Share, StyleSheet, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Button, ErrorText, Screen, T } from '@/components/ui';
import { Viz } from '@/components/viz';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Paylas() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family } = useSession();
  const fid = family!.id;
  const { data: score } = useQuery(() => repo.familyScore(fid), [fid]);
  const { data: social } = useQuery(() => repo.socialOverview(fid), [fid]);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const name = social?.alias ?? t('shareOurHive');
  const message = score ? t('shareMessage', { name, score: score.score, done: score.done }) : '';

  async function share() {
    setError(null);
    setInfo(null);
    try {
      if (Platform.OS !== 'web') {
        await Share.share({ message });
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ text: message });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
        setInfo(t('copied'));
        return;
      }
      setManual(true);
    } catch (e) {
      // Kullanıcının paylaşım penceresini kapatması hata değildir; diğer durumlarda elle paylaşma yolu açılır
      if ((e as Error)?.name !== 'AbortError') setManual(true);
    }
  }

  return (
    <Screen footer={<Button icon="share-social-outline" label={t('share')} disabled={!score} onPress={share} />}>
      <TopBar title={t('shareTitle')} close />
      {score ? (
        <View testID="share-card" style={[styles.card, { backgroundColor: c.honey }]}>
          <Viz size={96} />
          <T variant="heading" color="onHoney">
            {name}
          </T>
          <T variant="display" color="onHoney" style={styles.score}>
            {score.score}
          </T>
          <T variant="bodyBold" color="onHoney">
            {t('hiveScore')}
          </T>
          <T color="onHoney">{t('shareCardWeek', { done: score.done, days: score.activeDays })}</T>
          <T variant="caption" color="onHoney">
            Homeaner 🐝
          </T>
        </View>
      ) : null}
      <T variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
        {t('sharePrivacy')}
      </T>
      {info ? <T color="mint">{info}</T> : null}
      <ErrorText message={error} />
      {manual ? (
        <View style={{ gap: Spacing.sm }}>
          <Button
            variant="secondary"
            icon="logo-whatsapp"
            label={t('shareWhatsapp')}
            onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`)}
          />
          <T variant="caption" color="textMuted">
            {t('shareManual')}
          </T>
          <T selectable testID="share-text">
            {message}
          </T>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: Spacing.sm, padding: Spacing.xl, borderRadius: Radius.lg },
  score: { fontSize: 72, lineHeight: 80 },
});
