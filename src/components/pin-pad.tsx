/**
 * 4 haneli PIN tuş takımı. Telefonun klavyesi açılmaz; büyük, çocuk elinde bile rahat tuşlar.
 * 4. rakam girilince onComplete çağrılır; hata olursa ekran temizlenir ve sallanır.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/providers/prefs';

import { T } from './ui';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function PinPad({
  title,
  body,
  error,
  busy,
  onComplete,
}: {
  title: string;
  body?: string;
  error?: string | null;
  busy?: boolean;
  onComplete: (pin: string) => void | Promise<void>;
}) {
  const c = useTheme();
  const { t } = useT();
  const [digits, setDigits] = useState('');
  const shake = useRef(new Animated.Value(0)).current;

  // Hata gelince temizle ve salla
  useEffect(() => {
    if (!error) return;
    setDigits('');
    const d = Platform.OS !== 'web';
    Animated.sequence(
      [10, -10, 8, -8, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 60, useNativeDriver: d })),
    ).start();
  }, [error, shake]);

  // Web'de klavyeden rakam girilebilsin
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function press(k: string) {
    if (busy) return;
    if (k === 'del') return setDigits((d) => d.slice(0, -1));
    if (!k) return;
    setDigits((d) => {
      if (d.length >= 4) return d;
      const next = d + k;
      if (next.length === 4) setTimeout(() => Promise.resolve(onComplete(next)).catch(() => {}), 80);
      return next;
    });
  }

  return (
    <View style={styles.wrap}>
      <T variant="title" style={styles.center}>
        {title}
      </T>
      {body ? (
        <T color="textMuted" style={styles.center}>
          {body}
        </T>
      ) : null}

      <Animated.View style={[styles.dots, { transform: [{ translateX: shake }] }]} accessibilityLabel={`${digits.length}/4`}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[styles.dot, { borderColor: c.text, backgroundColor: i < digits.length ? c.honey : 'transparent' }]}
          />
        ))}
      </Animated.View>

      <View style={styles.status}>
        {busy ? <ActivityIndicator color={c.honeyDeep} /> : error ? <T variant="caption" color="coral" style={styles.center}>{error}</T> : null}
      </View>

      <View style={styles.grid}>
        {KEYS.map((k, i) =>
          k === '' ? (
            <View key={i} style={styles.key} />
          ) : (
            <Pressable
              key={i}
              testID={`pin-key-${k}`}
              onPress={() => press(k)}
              accessibilityRole="button"
              accessibilityLabel={k === 'del' ? t('deleteDigit') : k}
              style={({ pressed }) => [styles.key, { backgroundColor: k === 'del' ? 'transparent' : c.surface, borderColor: c.border }, k !== 'del' && styles.keyBorder, pressed && { backgroundColor: c.honeySoft }]}>
              {k === 'del' ? (
                <Ionicons name="backspace-outline" size={26} color={c.text} />
              ) : (
                <Text style={[styles.keyText, { color: c.text }]}>{k}</Text>
              )}
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 14, width: '100%' },
  center: { textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 18, marginTop: 8 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  status: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: 276, gap: 12, justifyContent: 'center' },
  key: { width: 80, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  keyBorder: { borderWidth: 1 },
  keyText: { fontFamily: Fonts.display, fontSize: 28 },
});
