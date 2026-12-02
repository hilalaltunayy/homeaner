import { router, usePathname } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Ionicons from '@expo/vector-icons/Ionicons';

import { UiIcon, type UiIconName } from '@/components/icons';
import { Snowfall, VizFlyIn } from '@/components/season';
import { Avatar } from '@/components/ui';
import { Viz } from '@/components/viz';
import { useSession } from '@/providers/session';
import { Fonts, MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { useT } from '@/providers/prefs';

const tabs: { name: string; href: '/' | '/gorevler' | '/kavanoz' | '/sosyal' | '/kovan'; label: StringKey; icon: UiIconName }[] = [
  { name: 'index', href: '/', label: 'tab_today', icon: 'today' },
  { name: 'gorevler', href: '/gorevler', label: 'tab_tasks', icon: 'check' },
  { name: 'kavanoz', href: '/kavanoz', label: 'tab_jar', icon: 'jar' },
  { name: 'sosyal', href: '/sosyal', label: 'tab_social', icon: 'social' },
  { name: 'kovan', href: '/kovan', label: 'tab_hive', icon: 'hive' },
];

/**
 * Alt menü: düz kesim ama ekrandan kopuk durmuyor. Sert çizgi yok; yumuşak bir gölge ve
 * zeminle aynı aileden bir renk menüyü içerikle kaynaştırıyor. Ortada Vız oturuyor.
 */
export default function TabsLayout() {
  // Sekme değiştikçe kar yeniden yağar
  const path = usePathname();
  return (
    <Tabs>
      <ChildModeBanner />
      <TabSlot style={{ flex: 1 }} />
      <Snowfall key={path} />
      <VizFlyIn />
      <TabList asChild>
        <Bar>
          {/* Sekmeler Bar'ın doğrudan çocuğu olmalı (yoksa kaydolmaz). Sol 3 × 2 = sağ 2 × 3: Vız tam ortada. */}
          {tabs.slice(0, 3).map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.icon} label={tab.label} weight={2} />
            </TabTrigger>
          ))}
          <VizButton />
          {tabs.slice(3).map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.icon} label={tab.label} weight={3} />
            </TabTrigger>
          ))}
        </Bar>
      </TabList>
    </Tabs>
  );
}

/** Ebeveyn telefonu çocuk modundayken her sekmenin üstünde durur; çıkış PIN ister. */
function ChildModeBanner() {
  const c = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const { inChildMode, acting } = useSession();
  if (!inChildMode || !acting) return null;
  return (
    <View style={[styles.banner, { backgroundColor: c.honey, paddingTop: insets.top + 8 }]} testID="child-mode-banner">
      <Avatar name={acting.displayName} color={acting.avatarColor} size={26} />
      <Text style={[styles.bannerText, { color: c.onHoney }]} numberOfLines={1}>
        {t('childModeBanner', { name: acting.displayName })}
      </Text>
      <Pressable
        onPress={() => router.push({ pathname: '/pin', params: { mode: 'exit' } })}
        accessibilityRole="button"
        style={({ pressed }) => [styles.bannerBtn, { backgroundColor: c.surface }, pressed && { opacity: 0.8 }]}>
        <Ionicons name="lock-closed" size={14} color={c.text} />
        <Text style={[styles.bannerBtnText, { color: c.text }]}>{t('exitChildMode')}</Text>
      </Pressable>
    </View>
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
function TabButton({ isFocused, icon, label, weight, ref: _ref, ...props }: TabTriggerSlotProps & { icon: UiIconName; label: StringKey; weight: number }) {
    const c = useTheme();
    const { t } = useT();
    const color = isFocused ? c.text : c.textMuted;
    return (
      <Pressable {...props} style={[styles.tab, { flex: weight }]} accessibilityRole="tab" accessibilityState={{ selected: isFocused }}>
        <View style={[styles.iconWrap, isFocused && { backgroundColor: c.honeySoft }]}>
          <UiIcon name={icon} size={24} color={color} duo={isFocused ? c.honey : 'transparent'} />
        </View>
        <Text numberOfLines={1} style={[styles.label, { color, fontFamily: isFocused ? Fonts.bodyBold : Fonts.bodySemi }]}>{t(label)}</Text>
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
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8 },
  bannerText: { flex: 1, fontFamily: Fonts.bodyBold, fontSize: 13 },
  bannerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  bannerBtnText: { fontFamily: Fonts.bodyBold, fontSize: 12 },
  bar: {
    paddingTop: 6,
    // Sert bir kenar çizgisi yerine çok hafif, yukarı doğru yayılan gölge
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  inner: { flexDirection: 'row', alignItems: 'flex-end', width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  tab: { alignItems: 'center', gap: 2, paddingVertical: 2 },
  iconWrap: { width: 44, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11 },
  vizSlot: { width: 64, alignItems: 'center' },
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
