/**
 * Özellik tanıtımı: ilk açılışta açık gelir, sonra "Bu ne işe yarar?" ile açılır kapanır.
 * Açılan özellik "görüldü" sayılır; Ailece listesindeki "Yeni" etiketi kalkar.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import type { FamilyFeature } from '@/lib/family-life';
import { usePrefs, useT } from '@/providers/prefs';

import { Card, Pill, Row, T, type IconName } from './ui';

export const FEATURE_META: Record<FamilyFeature, { icon: IconName; route: '/adil-paylasim' | '/hayal' | '/ev-sagligi' | '/iyilik' | '/beceri' }> = {
  fair: { icon: 'scale-outline', route: '/adil-paylasim' },
  dream: { icon: 'heart-circle-outline', route: '/hayal' },
  care: { icon: 'construct-outline', route: '/ev-sagligi' },
  kindness: { icon: 'flower-outline', route: '/iyilik' },
  skills: { icon: 'trail-sign-outline', route: '/beceri' },
};

export function FeatureInfo({ feature }: { feature: FamilyFeature }) {
  const c = useTheme();
  const { t } = useT();
  const prefs = usePrefs();
  const firstTime = !prefs.seenFeatures.includes(feature);
  const [open, setOpen] = useState(firstTime);

  useEffect(() => {
    if (firstTime) prefs.set({ seenFeatures: [...prefs.seenFeatures, feature] });
    // Yalnızca açılışta bir kez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={{ gap: Spacing.sm }}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID="feature-info-toggle"
        style={[styles.toggle, { backgroundColor: c.honeySoft }]}>
        <Ionicons name="help-circle-outline" size={18} color={c.honeyDeep} />
        <T variant="bodyBold" style={{ flex: 1, color: c.honeyDeep }}>
          {t('whatIsThis')}
        </T>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.honeyDeep} />
      </Pressable>
      {open ? (
        <Card tone="soft">
          <T testID="feature-help">{t(`feat_${feature}_help` as StringKey)}</T>
        </Card>
      ) : null}
    </View>
  );
}

/** Sosyal sekmesindeki "Ailece" listesi: her özellik, ne işe yaradığı ve yeniyse etiketi. */
export function FamilyHub() {
  const c = useTheme();
  const { t } = useT();
  const prefs = usePrefs();
  return (
    <View style={{ gap: Spacing.sm }}>
      <T variant="heading">{t('familyHub')}</T>
      <T variant="caption" color="textMuted">
        {t('familyHubHint')}
      </T>
      <View style={styles.grid}>
        {(Object.keys(FEATURE_META) as FamilyFeature[]).map((f) => (
          <Pressable
            key={f}
            onPress={() => router.push(FEATURE_META[f].route)}
            accessibilityRole="button"
            accessibilityLabel={t(`feat_${f}_name` as StringKey)}
            testID={`feature-${f}`}
            style={({ pressed }) => [styles.cell, { backgroundColor: c.surface, borderColor: c.border }, pressed && { opacity: 0.85 }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={[styles.icon, { backgroundColor: c.honeySoft }]}>
                <Ionicons name={FEATURE_META[f].icon} size={22} color={c.honeyDeep} />
              </View>
              {!prefs.seenFeatures.includes(f) ? <Pill label={t('newBadge')} fg="#FFFFFF" bg={c.coral} /> : null}
            </Row>
            <T variant="bodyBold">{t(`feat_${f}_name` as StringKey)}</T>
            <T variant="caption" color="textMuted">
              {t(`feat_${f}_desc` as StringKey)}
            </T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: Spacing.sm, borderRadius: Radius.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  cell: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, gap: 6 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
