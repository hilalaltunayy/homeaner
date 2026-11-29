/**
 * Kaydırarak karar destesi. Sağa = evet, sola = hayır.
 * Kaydıramayanlar için altta aynı işi yapan iki düğme var (erişilebilirlik).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const THRESHOLD = 110;

export function SwipeDeck<Item extends { id: string }>({
  items,
  renderCard,
  onSwipe,
  yesLabel,
  noLabel,
  yesA11y,
  noA11y,
}: {
  items: Item[];
  renderCard: (item: Item) => ReactNode;
  onSwipe: (item: Item, yes: boolean) => void | Promise<void>;
  yesLabel: string;
  noLabel: string;
  yesA11y: string;
  noA11y: string;
}) {
  const c = useTheme();
  const pos = useRef(new Animated.ValueXY()).current;
  const [width, setWidth] = useState(360);
  const top = items[0];
  const next = items[1];
  const busy = useRef(false);

  // Deste değişince kartı ortaya al
  useEffect(() => {
    pos.setValue({ x: 0, y: 0 });
    busy.current = false;
  }, [top?.id, pos]);

  const fling = (yes: boolean) => {
    if (!top || busy.current) return;
    busy.current = true;
    Animated.timing(pos, { toValue: { x: (yes ? 1 : -1) * width * 1.4, y: 30 }, duration: 260, useNativeDriver: Platform.OS !== 'web' }).start(() => {
      Promise.resolve(onSwipe(top, yes)).catch(() => {
        // hata olursa kart geri gelsin
        pos.setValue({ x: 0, y: 0 });
        busy.current = false;
      });
    });
  };
  const flingRef = useRef(fling);
  flingRef.current = fling;

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_e, g) => pos.setValue({ x: g.dx, y: g.dy * 0.2 }),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > THRESHOLD) flingRef.current(true);
        else if (g.dx < -THRESHOLD) flingRef.current(false);
        else Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: Platform.OS !== 'web', friction: 6 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: Platform.OS !== 'web' }).start(),
    }),
  ).current;

  // Web'de fare ile sürüklemek için doğrudan işaretçi (pointer) olayları; telefonlarda PanResponder.
  const start = useRef<{ x: number; y: number } | null>(null);
  const dx = useRef(0);
  const webHandlers =
    Platform.OS === 'web'
      ? {
          onPointerDown: (e: { nativeEvent: PointerEvent; currentTarget: unknown }) => {
            start.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
            dx.current = 0;
            (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.nativeEvent.pointerId);
          },
          onPointerMove: (e: { nativeEvent: PointerEvent }) => {
            if (!start.current) return;
            dx.current = e.nativeEvent.clientX - start.current.x;
            pos.setValue({ x: dx.current, y: (e.nativeEvent.clientY - start.current.y) * 0.2 });
          },
          onPointerUp: () => {
            if (!start.current) return;
            start.current = null;
            if (dx.current > THRESHOLD) fling(true);
            else if (dx.current < -THRESHOLD) fling(false);
            else Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false, friction: 6 }).start();
          },
          onPointerCancel: () => {
            start.current = null;
            Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
          },
        }
      : responder.panHandlers;

  const rotate = pos.x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-14deg', '0deg', '14deg'] });
  const yesOpacity = pos.x.interpolate({ inputRange: [0, THRESHOLD], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOpacity = pos.x.interpolate({ inputRange: [-THRESHOLD, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const nextScale = pos.x.interpolate({ inputRange: [-300, 0, 300], outputRange: [1, 0.94, 1], extrapolate: 'clamp' });

  if (!top) return null;

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.stack}>
        {next ? (
          <Animated.View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border, transform: [{ scale: nextScale }] }]}>
            {renderCard(next)}
          </Animated.View>
        ) : null}
        <Animated.View
          {...(webHandlers as object)}
          style={[
            Platform.OS === 'web' && ({ cursor: 'grab', touchAction: 'pan-y', userSelect: 'none' } as object),
            styles.card,
            styles.shadow,
            { backgroundColor: c.surface, borderColor: c.border, transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] },
          ]}>
          {renderCard(top)}
          <Animated.View style={[styles.stamp, styles.stampYes, { borderColor: c.mint, opacity: yesOpacity }]}>
            <Text style={[styles.stampText, { color: c.mint }]}>{yesLabel}</Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.stampNo, { borderColor: c.coral, opacity: noOpacity }]}>
            <Text style={[styles.stampText, { color: c.coral }]}>{noLabel}</Text>
          </Animated.View>
        </Animated.View>
      </View>
      <View style={styles.actions}>
        <Pressable
          onPress={() => fling(false)}
          accessibilityRole="button"
          accessibilityLabel={noA11y}
          style={({ pressed }) => [styles.round, { backgroundColor: c.coralSoft }, pressed && styles.pressed]}>
          <Ionicons name="close" size={30} color={c.coral} />
        </Pressable>
        <Pressable
          onPress={() => fling(true)}
          accessibilityRole="button"
          accessibilityLabel={yesA11y}
          style={({ pressed }) => [styles.round, { backgroundColor: c.mint }, pressed && styles.pressed]}>
          <Ionicons name="checkmark" size={32} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', gap: 20 },
  stack: { width: '100%', aspectRatio: 0.82, maxHeight: 460 },
  card: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: Radius.lg + 4, borderWidth: 1, overflow: 'hidden' },
  shadow: { shadowColor: '#2A2430', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  stamp: { position: 'absolute', top: 22, borderWidth: 3, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 2 },
  stampYes: { left: 18, transform: [{ rotate: '-12deg' }] },
  stampNo: { right: 18, transform: [{ rotate: '12deg' }] },
  stampText: { fontFamily: Fonts.displayHeavy, fontSize: 24, letterSpacing: 1 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },
});
