/**
 * Vız — uygulamanın yaşayan karakteri.
 * Göz kırpar, etrafa bakar, süzülür; konuşurken ağzı yazıdaki harflere göre şekil alır.
 * Çizim logo ile aynıdır (assets/brand/viz-mark.svg), yüz parçaları ruh haline göre değişir.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Animated, Easing, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg';

export type VizMood =
  | 'idle'
  | 'listen'
  | 'talk'
  | 'happy'
  | 'laugh'
  | 'surprised'
  | 'worried'
  | 'cry'
  | 'sleepy'
  | 'party';

export type Mouth = 'closed' | 'mid' | 'wide' | 'round' | 'narrow';

const INK = '#2A2430';
const HONEY = '#FFC531';
const CHEEK = '#FF8F73';
const TEAR = '#7FC4F0';

/** Konuşma animasyonu için harften ağız şekli (Türkçe, İngilizce, Almanca sesler). */
export function mouthFor(ch: string | undefined): Mouth {
  if (!ch) return 'closed';
  const c = ch.toLocaleLowerCase('tr-TR');
  if ('aâä'.includes(c)) return 'wide';
  if ('oöuüû'.includes(c)) return 'round';
  if ('iıeéî'.includes(c)) return 'narrow';
  if ('mbpvf'.includes(c)) return 'closed';
  if (/[\s.,!?;:]/.test(c)) return 'closed';
  return 'mid';
}

// --- Yüz parçaları (1024'lük çizim koordinatları) ---
const EYE_L = { x: 600, y: 465 };
const EYE_R = { x: 735, y: 465 };
const MOUTH = { x: 672, y: 592 };

function Eyes({ mood, blink, look }: { mood: VizMood; blink: boolean; look: { x: number; y: number } }) {
  const stroke = { stroke: INK, strokeWidth: 16, strokeLinecap: 'round' as const, fill: 'none' };
  // Kapalı ya da gülen gözler
  if (mood === 'laugh' || mood === 'party') {
    return (
      <G {...stroke} strokeWidth={20}>
        <Path d={`M${EYE_L.x - 42} ${EYE_L.y + 14} Q${EYE_L.x} ${EYE_L.y - 40} ${EYE_L.x + 42} ${EYE_L.y + 14}`} />
        <Path d={`M${EYE_R.x - 42} ${EYE_R.y + 14} Q${EYE_R.x} ${EYE_R.y - 40} ${EYE_R.x + 42} ${EYE_R.y + 14}`} />
      </G>
    );
  }
  if (blink || mood === 'sleepy') {
    const dy = mood === 'sleepy' ? 12 : 0;
    return (
      <G {...stroke} strokeWidth={18}>
        <Path d={`M${EYE_L.x - 44} ${EYE_L.y + dy} Q${EYE_L.x} ${EYE_L.y + 30 + dy} ${EYE_L.x + 44} ${EYE_L.y + dy}`} />
        <Path d={`M${EYE_R.x - 44} ${EYE_R.y + dy} Q${EYE_R.x} ${EYE_R.y + 30 + dy} ${EYE_R.x + 44} ${EYE_R.y + dy}`} />
      </G>
    );
  }
  const size =
    mood === 'surprised' ? { rx: 60, ry: 76, p: 22 } : mood === 'happy' ? { rx: 50, ry: 42, p: 28 } : { rx: 50, ry: 60, p: 31 };
  const lookY = mood === 'cry' || mood === 'worried' ? 12 : look.y;
  const lookX = mood === 'cry' ? 0 : look.x;
  return (
    <G>
      {[EYE_L, EYE_R].map((e, i) => (
        <G key={i}>
          <Ellipse cx={e.x} cy={e.y} rx={size.rx} ry={size.ry} fill="#FFFFFF" stroke={INK} strokeWidth={14} />
          <Circle cx={e.x + 10 + lookX} cy={e.y + 12 + lookY} r={size.p} fill={INK} />
          <Circle cx={e.x + 20 + lookX} cy={e.y - 4 + lookY} r={size.p * 0.36} fill="#FFFFFF" />
        </G>
      ))}
    </G>
  );
}

function Brows({ mood }: { mood: VizMood }) {
  const s = { stroke: INK, strokeWidth: 16, strokeLinecap: 'round' as const, fill: 'none' };
  if (mood === 'worried' || mood === 'cry') {
    return (
      <G {...s}>
        <Path d="M548 400 L640 376" />
        <Path d="M787 400 L695 376" />
      </G>
    );
  }
  if (mood === 'surprised') {
    return (
      <G {...s}>
        <Path d="M552 368 Q600 336 648 368" />
        <Path d="M687 368 Q735 336 783 368" />
      </G>
    );
  }
  return null;
}

function MouthShape({ mood, mouth }: { mood: VizMood; mouth: Mouth }) {
  const { x, y } = MOUTH;
  const line = { stroke: INK, strokeWidth: 20, strokeLinecap: 'round' as const, fill: 'none' };
  if (mood === 'talk') {
    switch (mouth) {
      case 'closed':
        return <Path d={`M${x - 30} ${y} Q${x} ${y + 10} ${x + 30} ${y}`} {...line} />;
      case 'wide':
        return (
          <G>
            <Path d={`M${x - 46} ${y - 12} Q${x} ${y + 70} ${x + 46} ${y - 12} Z`} fill={INK} stroke={INK} strokeWidth={10} strokeLinejoin="round" />
            <Ellipse cx={x} cy={y + 26} rx={20} ry={10} fill="#FF7A7A" />
          </G>
        );
      case 'round':
        return <Ellipse cx={x} cy={y + 6} rx={20} ry={26} fill={INK} />;
      case 'narrow':
        return <Ellipse cx={x} cy={y + 4} rx={34} ry={12} fill={INK} />;
      default:
        return <Ellipse cx={x} cy={y + 4} rx={28} ry={19} fill={INK} />;
    }
  }
  switch (mood) {
    case 'happy':
      return (
        <G>
          <Path d={`M${x - 50} ${y - 14} Q${x} ${y + 56} ${x + 50} ${y - 14} Z`} fill={INK} stroke={INK} strokeWidth={10} strokeLinejoin="round" />
          <Ellipse cx={x} cy={y + 18} rx={20} ry={9} fill="#FF7A7A" />
        </G>
      );
    case 'laugh':
    case 'party':
      return (
        <G>
          <Path d={`M${x - 64} ${y - 22} Q${x} ${y + 96} ${x + 64} ${y - 22} Z`} fill={INK} stroke={INK} strokeWidth={10} strokeLinejoin="round" />
          <Ellipse cx={x} cy={y + 40} rx={30} ry={15} fill="#FF7A7A" />
        </G>
      );
    case 'surprised':
      return <Ellipse cx={x} cy={y + 10} rx={22} ry={30} fill={INK} />;
    case 'worried':
      return <Path d={`M${x - 42} ${y + 16} Q${x - 21} ${y - 4} ${x} ${y + 10} Q${x + 21} ${y + 24} ${x + 42} ${y + 4}`} {...line} />;
    case 'cry':
      return <Path d={`M${x - 42} ${y + 24} Q${x} ${y - 18} ${x + 42} ${y + 24}`} {...line} />;
    case 'sleepy':
      return <Ellipse cx={x} cy={y + 8} rx={14} ry={12} fill={INK} />;
    default:
      return <Path d={`M${x - 50} ${y - 12} Q${x} ${y + 38} ${x + 50} ${y - 12}`} {...line} />;
  }
}

function Tears({ t }: { t: number }) {
  const fall = (offset: number) => ((t + offset) % 1) * 150;
  return (
    <G fill={TEAR} stroke="#4A9FD4" strokeWidth={6}>
      {[0, 0.5].map((o) => (
        <G key={o} opacity={1 - ((t + o) % 1)}>
          <Path d={`M575 ${530 + fall(o)} q-16 26 0 36 q16 -10 0 -36Z`} />
          <Path d={`M770 ${530 + fall(o + 0.25)} q-16 26 0 36 q16 -10 0 -36Z`} />
        </G>
      ))}
    </G>
  );
}

const CONFETTI = [
  { x: 120, y: 160, c: HONEY },
  { x: 900, y: 120, c: '#1F9E73' },
  { x: 80, y: 520, c: '#E8603F' },
  { x: 940, y: 560, c: '#7FB7E8' },
  { x: 480, y: 60, c: '#E8603F' },
  { x: 260, y: 880, c: HONEY },
  { x: 860, y: 860, c: '#1F9E73' },
];

export function Viz({
  mood = 'idle',
  mouth = 'closed',
  size = 120,
  style,
}: {
  mood?: VizMood;
  mouth?: Mouth;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [blink, setBlink] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [tick, setTick] = useState(0);
  const float = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  // Her Vız'in kendi kırpma kimliği olmalı: aynı ekranda iki Vız varken (menü + sayfa) web'de çizgiler taşmasın
  const clipId = `vizAbdomen${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // Göz kırpma: 2,5–5 saniyede bir, rastgele
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 130);
        schedule();
      }, 2500 + Math.random() * 2500);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  // Etrafa bakma (sadece beklerken ve dinlerken)
  useEffect(() => {
    if (mood !== 'idle' && mood !== 'listen') {
      setLook({ x: 0, y: 0 });
      return;
    }
    const spots = mood === 'listen' ? [{ x: -12, y: -6 }, { x: -6, y: -8 }] : [{ x: 0, y: 0 }, { x: 12, y: -6 }, { x: -12, y: 4 }, { x: 0, y: 0 }];
    let i = 0;
    const id = setInterval(() => {
      i = (i + 1) % spots.length;
      setLook(spots[i]);
    }, 1800);
    return () => clearInterval(id);
  }, [mood]);

  // Gözyaşı akışı
  useEffect(() => {
    if (mood !== 'cry') return;
    const id = setInterval(() => setTick((t) => (t + 0.04) % 1), 50);
    return () => clearInterval(id);
  }, [mood]);

  // Süzülme
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(float, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [float]);

  // Gülme ve kutlamada zıplama
  useEffect(() => {
    if (mood !== 'laugh' && mood !== 'party') {
      bounce.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: 1, duration: mood === 'laugh' ? 160 : 280, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(bounce, { toValue: 0, duration: mood === 'laugh' ? 160 : 280, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [mood, bounce]);

  const translateY = Animated.add(
    float.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.04] }),
    bounce.interpolate({ inputRange: [0, 1], outputRange: [0, mood === 'party' ? -size * 0.12 : -size * 0.04] }),
  );
  const rotate =
    mood === 'listen'
      ? '-6deg'
      : bounce.interpolate({ inputRange: [0, 1], outputRange: ['0deg', mood === 'laugh' ? '3deg' : '-4deg'] });

  return (
    <View style={[{ width: size, height: size }, style]} accessible accessibilityRole="image" accessibilityLabel="Vız">
      <Animated.View style={{ width: size, height: size, transform: [{ translateY }, { rotate }] }}>
        <Svg width={size} height={size} viewBox="0 0 1024 1024">
          <Defs>
            <ClipPath id={clipId}>
              <Ellipse cx={410} cy={610} rx={235} ry={190} transform="rotate(-18 410 610)" />
            </ClipPath>
          </Defs>
          {mood === 'party'
            ? CONFETTI.map((p, i) => (
                <Path key={i} d={`M${p.x} ${p.y - 30}l26 15v30l-26 15-26-15v-30Z`} fill={p.c} opacity={0.9} />
              ))
            : null}
          <G stroke={INK} strokeWidth={22} strokeLinejoin="round" strokeLinecap="round">
            <Ellipse cx={330} cy={330} rx={150} ry={98} transform="rotate(-38 330 330)" fill="#DDEFFA" />
            <Ellipse cx={470} cy={300} rx={128} ry={86} transform="rotate(-8 470 300)" fill="#EEF7FD" />
            <Path d="M205 708 L148 742 L214 748 Z" fill={INK} strokeWidth={16} />
            <Ellipse cx={410} cy={610} rx={235} ry={190} transform="rotate(-18 410 610)" fill={HONEY} />
          </G>
          <G clipPath={`url(#${clipId})`} fill={INK}>
            <Path d="M250 380 L330 360 L420 860 L330 880 Z" />
            <Path d="M110 440 L190 420 L280 900 L190 920 Z" />
          </G>
          <Ellipse cx={410} cy={610} rx={235} ry={190} transform="rotate(-18 410 610)" fill="none" stroke={INK} strokeWidth={22} />
          <G stroke={INK} strokeWidth={22} strokeLinecap="round" fill="none">
            <Path d={mood === 'cry' || mood === 'worried' ? 'M600 300 C570 240 520 220 470 225' : 'M600 300 C585 220 545 175 490 150'} />
            <Path d={mood === 'cry' || mood === 'worried' ? 'M720 296 C760 240 810 225 860 235' : 'M720 296 C745 215 790 175 850 160'} />
          </G>
          <Circle cx={mood === 'cry' || mood === 'worried' ? 464 : 482} cy={mood === 'cry' || mood === 'worried' ? 226 : 146} r={34} fill={INK} />
          <Circle cx={mood === 'cry' || mood === 'worried' ? 866 : 858} cy={mood === 'cry' || mood === 'worried' ? 236 : 156} r={34} fill={INK} />
          <Circle cx={660} cy={480} r={220} fill={HONEY} stroke={INK} strokeWidth={22} />
          <Ellipse cx={545} cy={565} rx={44} ry={27} fill={CHEEK} opacity={mood === 'happy' || mood === 'laugh' || mood === 'party' ? 0.95 : 0.7} />
          <Ellipse cx={800} cy={565} rx={44} ry={27} fill={CHEEK} opacity={mood === 'happy' || mood === 'laugh' || mood === 'party' ? 0.95 : 0.7} />
          <Brows mood={mood} />
          <Eyes mood={mood} blink={blink && mood !== 'surprised'} look={look} />
          <MouthShape mood={mood} mouth={mouth} />
          {mood === 'cry' ? <Tears t={tick} /> : null}
          {mood === 'sleepy' ? (
            <G fill={INK}>
              <Path d="M870 330h44l-44 50h44" stroke={INK} strokeWidth={12} fill="none" strokeLinejoin="round" />
              <Path d="M930 250h30l-30 34h30" stroke={INK} strokeWidth={9} fill="none" strokeLinejoin="round" />
            </G>
          ) : null}
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Metni harf harf açar ve Vız'in ağzını o anki harfe göre oynatır.
 * Dönüş: ekranda gösterilecek metin, o anki ağız şekli, konuşma bitti mi.
 */
export function useVizSpeech(text: string | null, speed = 35) {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (!text) return;
    const id = setInterval(() => {
      setI((n) => {
        if (n >= text.length) {
          clearInterval(id);
          return n;
        }
        return n + 1;
      });
    }, speed);
    return () => clearInterval(id);
  }, [text, speed]);
  const done = !text || i >= text.length;
  return { shown: text ? text.slice(0, i) : '', mouth: done ? ('closed' as Mouth) : mouthFor(text?.[i]), speaking: !done };
}
