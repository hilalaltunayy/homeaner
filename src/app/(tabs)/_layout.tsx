import { router } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { UiIcon, type UiIconName } from '@/components/icons';
import { Viz } from '@/components/viz';
import { Fonts, MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { useT } from '@/providers/prefs';

const tabs: { name: string; href: '/' | '/gorevler' | '/kavanoz' | '/kovan'; label: StringKey; icon: UiIconName }[] = [
  { name: 'index', href: '/', label: 'tab_today', icon: 'today' },
  { name: 'gorevler', href: '/gorevler', label: 'tab_tasks', icon: 'check' },
  { name: 'kavanoz', href: '/kavanoz', label: 'tab_jar', icon: 'jar' },
  { name: 'kovan', href: '/kovan', label: 'tab_hive', icon: 'hive' },
];

/**
 * Alt menü: düz kesim ama ekrandan kopuk durmuyor. Sert çizgi yok; yumuşak bir gölge ve
 * zeminle aynı aileden bir renk menüyü içerikle kaynaştırıyor. Ortada Vız oturuyor.
 */
export default function TabsLayout() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <Bar>
          {tabs.slice(0, 2).map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.icon} label={tab.label} />
            </TabTrigger>
          ))}
          <VizButton />
          {tabs.slice(2).map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.icon} label={tab.label} />
            </TabTrigger>
          ))}
        </Bar>
      </TabList>
    </Tabs>
  );
}

function Bar({ children, ...props }: TabListProps) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      {...props}
      style={[styles.bar, { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, 8), shadowColor: c.text }]}>
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

// expo-router'ın ref tipi RN 0.88 View tipiyle uyuşmuyor; ref'e ihtiyacımız olmadığı için ayırıyoruz.
function TabButton({ isFocused, icon, label, ref: _ref, ...props }: TabTriggerSlotProps & { icon: UiIconName; label: StringKey }) {
    const c = useTheme();
    const { t } = useT();
    const color = isFocused ? c.text : c.textMuted;
    return (
      <Pressable {...props} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: isFocused }}>
        <View style={[styles.iconWrap, isFocused && { backgroundColor: c.honeySoft }]}>
          <UiIcon name={icon} size={24} color={color} duo={isFocused ? c.honey : 'transparent'} />
        </View>
        <Text style={[styles.label, { color, fontFamily: isFocused ? Fonts.bodyBold : Fonts.bodySemi }]}>{t(label)}</Text>
      </Pressable>
    );
}

function VizButton() {
  const c = useTheme();
  const { t } = useT();
  return (
    <Pressable
      onPress={() => router.push('/viz')}
      accessibilityRole="button"
      accessibilityLabel={t('tab_viz')}
      style={({ pressed }) => [styles.vizSlot, pressed && { transform: [{ scale: 0.94 }] }]}>
      <View style={[styles.vizCircle, { backgroundColor: c.honey, borderColor: c.surface }]}>
        <Viz size={44} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingTop: 6,
    // Sert bir kenar çizgisi yerine çok hafif, yukarı doğru yayılan gölge
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  inner: { flexDirection: 'row', alignItems: 'flex-end', width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 2 },
  iconWrap: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11 },
  vizSlot: { flex: 1, alignItems: 'center' },
  vizCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 4,
    marginTop: -18,
    marginBottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
