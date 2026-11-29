/**
 * Her Yer Her Yerde — tasarım tokenları.
 * Palet: bal sarısı + krem zemin + sıcak mürekkep; mercan uyarı, nane onay.
 * Sarı zemin üzerindeki yazı her zaman `onHoney` (koyu) olmalı; beyaz okunmaz.
 */

export const Colors = {
  light: {
    bg: '#FFF9EC',
    surface: '#FFFFFF',
    surfaceAlt: '#FFF4DC',
    text: '#2A2430',
    textMuted: '#6E6474',
    border: '#EADFCB',
    honey: '#FFC531',
    honeyDeep: '#B37F00',
    honeySoft: '#FFF1C9',
    onHoney: '#2A2430',
    coral: '#E8603F',
    coralSoft: '#FFE4DB',
    mint: '#1F9E73',
    mintSoft: '#DDF5EB',
  },
  dark: {
    bg: '#1B171F',
    surface: '#25202A',
    surfaceAlt: '#2E2833',
    text: '#F4EEE3',
    textMuted: '#B5AAB8',
    border: '#3A3340',
    honey: '#FFC531',
    honeyDeep: '#FFC531',
    honeySoft: '#3A3020',
    onHoney: '#2A2430',
    coral: '#FF8A6E',
    coralSoft: '#40261F',
    mint: '#45CC9C',
    mintSoft: '#1C3A2F',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };
export type ColorName = keyof Palette;

/** expo-font ile yüklenen aile adları (bkz. src/app/_layout.tsx). */
export const Fonts = {
  display: 'Baloo2_700Bold',
  displayHeavy: 'Baloo2_800ExtraBold',
  body: 'Nunito_400Regular',
  bodySemi: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_700Bold',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

/** Web ve tablette içerik bu genişlikte ortalanır. */
export const MaxContentWidth = 720;
