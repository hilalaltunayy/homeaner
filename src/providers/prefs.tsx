import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { type Lang, type StringKey } from '@/i18n/strings';
import { errorKey, translate } from '@/i18n/translate';

export type ThemePref = 'light' | 'dark' | 'system';
export type LangPref = Lang | 'auto';

type Prefs = { theme: ThemePref; lang: LangPref; penaltyNoticeSeen: boolean; effects: boolean; sounds: boolean; seenFeatures: string[] };
const DEFAULTS: Prefs = { theme: 'light', lang: 'auto', penaltyNoticeSeen: false, effects: true, sounds: true, seenFeatures: [] };
const KEY = 'homeaner.prefs.v1';

type PrefsValue = Prefs & {
  scheme: 'light' | 'dark';
  activeLang: Lang;
  locale: string;
  set(p: Partial<Prefs>): void;
};

const Ctx = createContext<PrefsValue | null>(null);

function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return code === 'tr' || code === 'de' ? code : 'en';
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setPrefs({ ...DEFAULTS, ...JSON.parse(raw) }))
      .catch(() => {});
  }, []);

  const set = useCallback((p: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...p };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<PrefsValue>(() => {
    const activeLang = prefs.lang === 'auto' ? deviceLang() : prefs.lang;
    return {
      ...prefs,
      scheme: prefs.theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : prefs.theme,
      activeLang,
      locale: { tr: 'tr-TR', en: 'en-US', de: 'de-DE' }[activeLang],
      set,
    };
  }, [prefs, system, set]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePrefs, PrefsProvider içinde kullanılmalı');
  return v;
}

export { translate };

/** Çeviri kancası: `t('anahtar', { n: 3 })`. Sunucu hata kodlarını (E_...) da çevirir. */
export function useT() {
  const { activeLang, locale } = usePrefs();
  return useMemo(() => {
    const t = (key: StringKey, params?: Record<string, string | number>) => translate(activeLang, key, params);
    const tError = (e: unknown) => {
      const key = errorKey(e);
      // Tanınmayan hataların ham hali sadece geliştirici konsoluna gider, kullanıcıya değil
      if (key === 'errorGeneric') console.warn('[Homeaner] tanınmayan hata:', e);
      return t(key);
    };
    return { t, tError, lang: activeLang, locale };
  }, [activeLang, locale]);
}
