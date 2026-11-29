import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const tabs: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', title: 'Bugün', icon: 'sunny-outline', iconActive: 'sunny' },
  { name: 'gorevler', title: 'Görevler', icon: 'checkbox-outline', iconActive: 'checkbox' },
  { name: 'kavanoz', title: 'Kavanoz', icon: 'water-outline', iconActive: 'water' },
  { name: 'kovan', title: 'Kovan', icon: 'people-outline', iconActive: 'people' },
  { name: 'profil', title: 'Profil', icon: 'person-circle-outline', iconActive: 'person-circle' },
];

export default function TabsLayout() {
  const c = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.flex}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: c.text,
          tabBarInactiveTintColor: c.textMuted,
          tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
          tabBarLabelStyle: { fontFamily: Fonts.bodyBold, fontSize: 11 },
        }}>
        {tabs.map((t) => (
          <Tabs.Screen
            key={t.name}
            name={t.name}
            options={{
              title: t.title,
              tabBarIcon: ({ focused, size }) => (
                <Ionicons name={focused ? t.iconActive : t.icon} size={size} color={focused ? c.honeyDeep : c.textMuted} />
              ),
            }}
          />
        ))}
      </Tabs>

      {/* Vız: her sekmede sağ altta duran asistan butonu */}
      <Pressable
        onPress={() => router.push('/viz')}
        accessibilityRole="button"
        accessibilityLabel="Vız asistanını aç"
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: c.honey, bottom: 64 + insets.bottom + 12 },
          pressed && { transform: [{ scale: 0.95 }] },
        ]}>
        <Ionicons name="sparkles" size={26} color={c.onHoney} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fab: {
    position: 'absolute',
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2A2430',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
