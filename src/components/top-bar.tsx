import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/providers/prefs';

import { Row, T } from './ui';

export function TopBar({ title, close, right }: { title: string; close?: boolean; right?: ReactNode }) {
  const c = useTheme();
  const { t } = useT();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Row style={styles.bar}>
      <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={close ? t('close') : t('back')} hitSlop={12}>
        <Ionicons name={close ? 'close' : 'chevron-back'} size={26} color={c.text} />
      </Pressable>
      <T variant="heading" style={styles.title} numberOfLines={1}>
        {title}
      </T>
      {right}
    </Row>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: 40 },
  title: { flex: 1 },
});
