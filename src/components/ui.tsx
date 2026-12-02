import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts, MaxContentWidth, Radius, Spacing, type ColorName } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/providers/prefs';

import { UiIcon } from './icons';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------- Yazı ----------
const textStyles = StyleSheet.create({
  display: { fontFamily: Fonts.displayHeavy, fontSize: 34, lineHeight: 40 },
  title: { fontFamily: Fonts.display, fontSize: 26, lineHeight: 32 },
  heading: { fontFamily: Fonts.display, fontSize: 19, lineHeight: 24 },
  body: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 23 },
  bodyBold: { fontFamily: Fonts.bodyBold, fontSize: 16, lineHeight: 23 },
  caption: { fontFamily: Fonts.bodySemi, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: Fonts.bodyBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8 },
});

type TProps = TextProps & { variant?: keyof typeof textStyles; color?: ColorName };

export function T({ variant = 'body', color = 'text', style, children, ...rest }: TProps) {
  const c = useTheme();
  const { locale } = useT();
  // Büyük harfe dile göre çevir: hazır "uppercase" Türkçede noktalı İ'yi bozuyor (KİME yerine KIME)
  const content =
    variant === 'label' ? Children.map(children, (x) => (typeof x === 'string' ? x.toLocaleUpperCase(locale) : x)) : children;
  return (
    <Text style={[textStyles[variant], { color: c[color] }, style]} {...rest}>
      {content}
    </Text>
  );
}

// ---------- Ekran ----------
export function Screen({
  children,
  scroll = true,
  padded = true,
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  footer?: ReactNode;
}) {
  const c = useTheme();
  const inner = <View style={[styles.content, padded && styles.padded]}>{children}</View>;
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {footer ? <View style={[styles.content, styles.padded, styles.footer]}>{footer}</View> : null}
    </SafeAreaView>
  );
}

// ---------- Kart ----------
export function Card({
  children,
  style,
  tone = 'surface',
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'honey' | 'soft';
  onPress?: () => void;
}) {
  const c = useTheme();
  const bg = tone === 'honey' ? c.honey : tone === 'soft' ? c.honeySoft : c.surface;
  const box = [styles.card, { backgroundColor: bg, borderColor: tone === 'surface' ? c.border : 'transparent' }, style];
  if (!onPress) return <View style={box}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [box, pressed && styles.pressed]} accessibilityRole="button">
      {children}
    </Pressable>
  );
}

// ---------- Buton ----------
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const palette = {
    primary: { bg: c.honey, fg: c.onHoney, border: c.honey },
    secondary: { bg: 'transparent', fg: c.text, border: c.border },
    ghost: { bg: 'transparent', fg: c.text, border: 'transparent' },
    danger: { bg: c.coralSoft, fg: c.coral, border: c.coralSoft },
    success: { bg: c.mint, fg: '#FFFFFF', border: c.mint },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.55 : 1 },
        pressed && styles.pressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={palette.fg} /> : null}
          <Text style={[textStyles.bodyBold, { color: palette.fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

// ---------- Küçük parçalar ----------
export function Pill({ label, fg, bg, icon }: { label: string; fg: string; bg: string; icon?: IconName }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={13} color={fg} /> : null}
      <Text style={[textStyles.caption, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress: () => void; icon?: IconName }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? c.honey : c.surface, borderColor: selected ? c.honey : c.border },
        pressed && styles.pressed,
      ]}>
      {icon ? <Ionicons name={icon} size={16} color={selected ? c.onHoney : c.text} /> : null}
      <Text style={[textStyles.caption, { color: selected ? c.onHoney : c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function BalBadge({ value, size = 'md', signed = true }: { value: number; size?: 'md' | 'lg'; signed?: boolean }) {
  const c = useTheme();
  const { t } = useT();
  const big = size === 'lg';
  return (
    <View style={[styles.bal, { backgroundColor: c.honeySoft }, big && styles.balLg]}>
      <UiIcon name="drop" size={big ? 24 : 15} color={c.honeyDeep} duo={c.honey} />
      <Text style={[big ? textStyles.title : textStyles.caption, { color: c.honeyDeep }]}>
        {signed && value > 0 ? t('balPlus', { n: value }) : t('bal', { n: value })}
      </Text>
    </View>
  );
}

export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
      <Text style={[textStyles.bodyBold, { color: '#2A2430', fontSize: size * 0.42 }]}>
        {name.trim().charAt(0).toLocaleUpperCase('tr-TR')}
      </Text>
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useTheme();
  return (
    <View style={{ gap: Spacing.xs }}>
      <T variant="label" color="textMuted">
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={`${c.textMuted}80`}
        style={[styles.input, textStyles.body, { color: c.text, backgroundColor: c.surface, borderColor: c.border }]}
        {...props}
      />
    </View>
  );
}

/** İlerleme çubuğu (hedef, rozet). `ratio` 0–1. */
export function ProgressBar({ ratio, label, done }: { ratio: number; label?: string; done?: boolean }) {
  const c = useTheme();
  const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={[styles.progress, { backgroundColor: c.surfaceAlt }]}>
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: done ? c.mint : c.honey }]} />
    </View>
  );
}

export function Row({ children, gap = Spacing.sm, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Empty({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const c = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.honeySoft }]}>
        <Ionicons name={icon} size={28} color={c.honeyDeep} />
      </View>
      <T variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T color="textMuted" style={{ textAlign: 'center' }}>
        {body}
      </T>
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <T variant="caption" color="coral">
      {message}
    </T>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: 120 },
  content: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.lg },
  padded: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.lg },
  footer: { paddingBottom: Spacing.lg },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: Spacing.lg, gap: Spacing.sm },
  pressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  button: {
    minHeight: 50,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    alignSelf: 'flex-start',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  bal: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.pill },
  balLg: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignSelf: 'flex-start' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.lg, paddingVertical: 12, minHeight: 50 },
  empty: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xxl, paddingHorizontal: Spacing.lg },
  progress: { height: 10, borderRadius: 5, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
