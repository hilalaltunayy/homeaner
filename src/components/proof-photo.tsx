/**
 * Kanıt fotoğrafı. Deneme (demo) ailelerinin görevlerinde gerçek dosya yoktur; adres "sandbox:" ile başlar
 * ve görev simgesiyle bir yer tutucu gösterilir.
 */
import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/providers/prefs';

import { ChoreIcon } from './icons';
import { T } from './ui';

export const SANDBOX_PREFIX = 'sandbox:';

/** "sandbox/<kovan>/<simge>-<no>.jpg" → "sandbox:<simge>" */
export function sandboxPhotoUrl(path: string): string | null {
  if (!path.startsWith('sandbox/')) return null;
  const icon = /\/([a-z]+)-[^/]+$/.exec(path)?.[1] ?? 'task';
  return `${SANDBOX_PREFIX}${icon}`;
}

export function ProofPhoto({ url, style, label }: { url: string; style?: StyleProp<ViewStyle>; label?: string }) {
  const c = useTheme();
  const { t } = useT();
  if (url.startsWith(SANDBOX_PREFIX)) {
    return (
      <View style={[style, styles.demo, { backgroundColor: c.honeySoft }]} accessibilityLabel={t('demoPhoto')} testID="demo-photo">
        <ChoreIcon name={url.slice(SANDBOX_PREFIX.length)} size={72} />
        <T variant="caption" color="honeyDeep">
          {t('demoPhoto')}
        </T>
      </View>
    );
  }
  return (
    <View style={[style, { overflow: 'hidden' }]}>
      <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { alignItems: 'center', justifyContent: 'center', gap: 8 },
});
