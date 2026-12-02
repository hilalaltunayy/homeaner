/**
 * Mevsim efektleri: kar yağışı, süs zinciri, dokununca sallanan yılbaşı ağacı ve ekrana uçarak giren Vız.
 *
 * Performans: tüm hareket Reanimated ile ekran kartında (UI iş parçacığı) çalışır; React yeniden çizim yapmaz.
 * Kar az tanelidir ve ~9 sn sonra kendiliğinden durur. Telefonun "hareketi azalt" ayarı açıksa ya da kullanıcı
 * efektleri kapattıysa hiçbir şey oynamaz.
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { seasonAt } from '@/lib/season';
import { playSound, tapFeedback } from '@/lib/sounds';
import { usePrefs, useT } from '@/providers/prefs';

import { Viz } from './viz';

/** Mevsim açık mı ve efektler oynasın mı. */
export function useSeason() {
  const prefs = usePrefs();
  const reduced = useReducedMotion();
  const [now] = useState(() => new Date());
  const season = seasonAt(now);
  return { season, motion: !!season && prefs.effects && !reduced, sounds: prefs.sounds };
}

// ---------------------------------------------------------------- Kar
const FLAKES = 16;

function Flake({ index, height, width, run }: { index: number; height: number; width: number; run: number }) {
  // Her tane için sabit ama farklı yol (rastgele görünür, her açılışta aynı: test edilebilir)
  const seed = useMemo(() => {
    const r = (n: number) => (Math.sin((index + 1) * 9301 + n * 49297) * 233280) % 1;
    const a = Math.abs(r(1));
    return { x: Math.abs(r(2)) * width, size: 4 + a * 6, dur: 5200 + Math.abs(r(3)) * 3500, delay: Math.abs(r(4)) * 2600, sway: 14 + a * 22 };
  }, [index, width]);
  const y = useSharedValue(-20);
  const sway = useSharedValue(0);

  useEffect(() => {
    y.value = -20;
    y.value = withDelay(seed.delay, withTiming(height + 20, { duration: seed.dur, easing: Easing.linear }));
    sway.value = withRepeat(withTiming(1, { duration: 1400 + seed.size * 90, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => {
      cancelAnimation(y);
      cancelAnimation(sway);
    };
  }, [run, height, seed, y, sway]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: seed.x + (sway.value - 0.5) * seed.sway }, { translateY: y.value }],
  }));
  return (
    <Animated.View
      style={[styles.flake, { width: seed.size, height: seed.size, borderRadius: seed.size / 2, opacity: 0.55 + seed.size / 25 }, style]}
    />
  );
}

/** Ekran açılınca birkaç saniye hafif kar. `run` değişince yeniden yağar. */
export function Snowfall({ run = 0 }: { run?: number }) {
  const { motion, season } = useSeason();
  const { width, height } = useWindowDimensions();
  if (!motion || !season?.snow) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="snowfall">
      {Array.from({ length: FLAKES }, (_, i) => (
        <Flake key={i} index={i} width={width} height={height} run={run} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Süs zinciri
const BAUBLES = ['#E8603F', '#FFC531', '#1F9E73', '#7FB7E8', '#E8603F', '#FFC531', '#C3A6F2', '#1F9E73'];

function Bauble({ i, color, x }: { i: number; color: string; x: number }) {
  const { motion } = useSeason();
  const swing = useSharedValue(0);
  useEffect(() => {
    if (!motion) return;
    swing.value = withDelay(i * 120, withRepeat(withTiming(1, { duration: 1600 + i * 70, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(swing);
  }, [motion, i, swing]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${(swing.value - 0.5) * 14}deg` }] }));
  return (
    <Animated.View style={[styles.bauble, { left: x }, style]}>
      <View style={styles.string} />
      <View style={[styles.ball, { backgroundColor: color }]}>
        <View style={styles.shine} />
      </View>
    </Animated.View>
  );
}

/** Ekran başlığının üstünde ince, sallanan süs zinciri. */
export function Garland() {
  const { season } = useSeason();
  const { t } = useT();
  const [w, setW] = useState(0);
  if (!season) return null;
  const count = Math.max(4, Math.min(BAUBLES.length, Math.floor(w / 46)));
  return (
    <View
      style={styles.garland}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={t(`season_${season.id}_name`)}
      testID="garland">
      <Svg width="100%" height={14} style={StyleSheet.absoluteFill}>
        <Path d={`M0 2 Q ${w / 4} 14 ${w / 2} 4 T ${w} 2`} stroke="#1F9E73" strokeWidth={2} fill="none" opacity={0.7} />
      </Svg>
      {w > 0
        ? Array.from({ length: count }, (_, i) => <Bauble key={i} i={i} color={BAUBLES[i % BAUBLES.length]} x={((i + 0.5) * w) / count - 7} />)
        : null}
    </View>
  );
}

// ---------------------------------------------------------------- Yılbaşı ağacı
function FallingSnow({ run }: { run: number }) {
  const bits = [0, 1, 2, 3, 4, 5];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((i) => (
        <TreeFlake key={i} i={i} run={run} />
      ))}
    </View>
  );
}

function TreeFlake({ i, run }: { i: number; run: number }) {
  const y = useSharedValue(0);
  const o = useSharedValue(0);
  useEffect(() => {
    if (!run) return;
    y.value = 0;
    o.value = 1;
    y.value = withDelay(i * 40, withTiming(70 + i * 6, { duration: 900, easing: Easing.in(Easing.quad) }));
    o.value = withDelay(i * 40 + 500, withTiming(0, { duration: 450 }));
  }, [run, i, y, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }] }));
  return <Animated.View style={[styles.treeFlake, { left: 18 + i * 11, top: 14 + (i % 3) * 14 }, style]} />;
}

/** Dokununca sallanır, karı dökülür, zili çalar. */
export function SeasonTree({ size = 92 }: { size?: number }) {
  const { season, motion, sounds } = useSeason();
  const { t } = useT();
  const shake = useSharedValue(0);
  const bell = useSharedValue(0);
  const [run, setRun] = useState(0);
  if (!season) return null;

  const onPress = () => {
    tapFeedback();
    if (sounds) playSound('bell');
    if (!motion) return;
    shake.value = withSequence(
      withTiming(-1, { duration: 70 }),
      withTiming(1, { duration: 110 }),
      withTiming(-0.6, { duration: 110 }),
      withTiming(0.4, { duration: 110 }),
      withTiming(0, { duration: 120 }),
    );
    bell.value = withSequence(withTiming(1, { duration: 120 }), withTiming(-1, { duration: 160 }), withTiming(0.5, { duration: 140 }), withTiming(0, { duration: 160 }));
    setRun((r) => r + 1);
  };

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('seasonTreeA11y')} testID="season-tree" hitSlop={8}>
      <View style={{ width: size, height: size }}>
        <TreeArt size={size} shake={shake} bell={bell} />
        <FallingSnow run={run} />
      </View>
    </Pressable>
  );
}

function TreeArt({ size, shake, bell }: { size: number; shake: { value: number }; bell: { value: number } }) {
  const treeStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${shake.value * 7}deg` }] }));
  const bellStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${bell.value * 28}deg` }] }));
  const s = size / 92;
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, treeStyle, { transformOrigin: 'bottom' }]}>
        <Svg width={size} height={size} viewBox="0 0 92 92">
          <Rect x={41} y={74} width={10} height={12} rx={2} fill="#8A5A3B" />
          <Path d="M46 6 L74 44 H58 L80 74 H12 L34 44 H18 Z" fill="#1F9E73" />
          <Path d="M46 6 L74 44 H58 L80 74 H12 L34 44 H18 Z" fill="none" stroke="#167A58" strokeWidth={2} strokeLinejoin="round" />
          {/* Karlı uçlar */}
          <Path d="M28 44 q6 4 12 0 q6 4 12 0 q6 4 12 0" stroke="#FFFFFF" strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.9} />
          <Path d="M20 74 q8 4 16 0 q8 4 16 0 q8 4 16 0" stroke="#FFFFFF" strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.9} />
          <Circle cx={36} cy={56} r={4} fill="#E8603F" />
          <Circle cx={56} cy={62} r={4} fill="#FFC531" />
          <Circle cx={50} cy={36} r={3.5} fill="#7FB7E8" />
          <Circle cx={30} cy={66} r={3.5} fill="#C3A6F2" />
          <Path d="M46 0 l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#FFC531" stroke="#B37F00" strokeWidth={0.8} />
        </Svg>
      </Animated.View>
      {/* Zil: ağaçtan bağımsız sallanır */}
      <Animated.View style={[styles.bell, { left: 58 * s, top: 40 * s, transformOrigin: 'top' }, bellStyle]}>
        <Svg width={16 * s} height={18 * s} viewBox="0 0 16 18">
          <Path d="M8 1 C3 1 3 6 3 9 L1 13 H15 L13 9 C13 6 13 1 8 1 Z" fill="#FFC531" stroke="#B37F00" strokeWidth={1} />
          <Circle cx={8} cy={15} r={2} fill="#B37F00" />
        </Svg>
      </Animated.View>
    </>
  );
}

// ---------------------------------------------------------------- Vız'ın uçarak girişi
let flewThisSession = false;

/** Uygulama her açıldığında bir kez: Vız ekranda vızıldayarak bir tur atar ve alttaki yerine iner. */
export function VizFlyIn() {
  const prefs = usePrefs();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [show, setShow] = useState(!flewThisSession && prefs.effects && !reduced);
  const p = useSharedValue(0);

  useEffect(() => {
    if (!show) return;
    flewThisSession = true;
    if (prefs.sounds) playSound('buzz', 0.35);
    p.value = withTiming(1, { duration: 2300, easing: Easing.inOut(Easing.cubic) }, (done) => {
      if (done) runOnJS(setShow)(false);
    });
    return () => cancelAnimation(p);
  }, [show, prefs.sounds, p]);

  const style = useAnimatedStyle(() => {
    const t = p.value;
    // Sol üstten girer, ekranda bir sekiz çizer, alttaki Vız düğmesine iner
    const x = width * (0.1 + 0.8 * t) + Math.sin(t * Math.PI * 3) * width * 0.18 * (1 - t);
    const cx = width / 2 - 28;
    const fx = x + (cx - x) * t * t;
    const y = height * 0.18 + Math.sin(t * Math.PI * 2) * height * 0.12 + (height - 120 - height * 0.18) * t * t;
    const wobble = Math.sin(t * Math.PI * 10) * 10;
    return {
      opacity: t < 0.92 ? 1 : (1 - t) / 0.08,
      transform: [{ translateX: fx }, { translateY: y }, { rotate: `${wobble}deg` }, { scale: 1 - t * 0.25 }],
    };
  });

  if (!show) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.flyer, style]} testID="viz-fly-in">
      <Viz size={56} mood="happy" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flake: { position: 'absolute', top: 0, left: 0, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BFD9F2', shadowColor: '#7FB7E8', shadowOpacity: 0.6, shadowRadius: 3 },
  garland: { height: 30, marginBottom: -6 },
  bauble: { position: 'absolute', top: 4, alignItems: 'center', transformOrigin: 'top' },
  string: { width: 1, height: 6, backgroundColor: '#B37F00' },
  ball: { width: 14, height: 14, borderRadius: 7 },
  shine: { position: 'absolute', top: 3, left: 3, width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)' },
  treeFlake: { position: 'absolute', width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#FFFFFF' },
  bell: { position: 'absolute' },
  flyer: { position: 'absolute', top: 0, left: 0, zIndex: 50 },
});
