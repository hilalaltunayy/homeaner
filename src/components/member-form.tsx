import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/providers/prefs';

import { Avatar, Field, Row, T } from './ui';

export const AVATAR_COLORS = ['#FF9A7E', '#6FD1A8', '#7FB7E8', '#C7A4F2', '#FFC531', '#F28DB2'];

/** Ad, doğum yılı ve renk alanları (ekleme ve düzenleme ekranları ortak kullanır). */
export function MemberFields({
  name,
  setName,
  year,
  setYear,
  color,
  setColor,
}: {
  name: string;
  setName: (v: string) => void;
  year: string;
  setYear: (v: string) => void;
  color: string;
  setColor: (v: string) => void;
}) {
  const c = useTheme();
  const { t } = useT();
  return (
    <View style={{ gap: 14 }}>
      <Row gap={12}>
        <Avatar name={name || '?'} color={color} size={56} />
        <View style={{ flex: 1 }}>
          <Field label={t('memberName')} placeholder={t('memberNamePh')} value={name} onChangeText={setName} maxLength={40} testID="member-name" />
        </View>
      </Row>
      <Field
        label={t('birthYear')}
        placeholder={String(new Date().getFullYear() - 8)}
        value={year}
        onChangeText={(v) => setYear(v.replace(/[^0-9]/g, '').slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
        testID="member-year"
      />
      <View style={{ gap: 6 }}>
        <T variant="label" color="textMuted">
          {t('avatarColor')}
        </T>
        <Row gap={10} style={{ flexWrap: 'wrap' }}>
          {AVATAR_COLORS.map((col) => (
            <Pressable
              key={col}
              onPress={() => setColor(col)}
              accessibilityRole="button"
              accessibilityState={{ selected: color === col }}
              accessibilityLabel={col}
              style={[styles.swatch, { backgroundColor: col, borderColor: color === col ? c.text : 'transparent' }]}
            />
          ))}
        </Row>
      </View>
    </View>
  );
}

export function parseYear(v: string): number | null {
  const n = Number(v);
  const now = new Date().getFullYear();
  return v.length === 4 && n >= 1900 && n <= now ? n : null;
}

const styles = StyleSheet.create({
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 3 },
});
