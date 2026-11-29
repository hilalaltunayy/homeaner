import { Colors, type Palette } from '@/constants/theme';
import { usePrefs } from '@/providers/prefs';

/** Kullanıcının seçtiği temaya (açık / koyu / telefona göre) göre renk paleti. */
export function useTheme(): Palette {
  return Colors[usePrefs().scheme];
}
