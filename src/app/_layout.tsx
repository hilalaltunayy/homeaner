import { Baloo2_700Bold, Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';
import { SessionProvider, useSession } from '@/providers/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const scheme = useColorScheme();
  const c = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const [fontsLoaded] = useFonts({
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, background: c.bg, card: c.surface, text: c.text, border: c.border, primary: c.honeyDeep },
      }}>
      <SessionProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        {fontsLoaded ? <RootNavigator /> : null}
      </SessionProvider>
    </ThemeProvider>
  );
}

/** Oturum ve kovan durumuna göre hangi ekran grubunun açılacağını belirler. */
function RootNavigator() {
  const { status, family } = useSession();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  if (status === 'loading') return null;
  const signedIn = status === 'signedIn';

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="giris" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !family}>
        <Stack.Screen name="kovan-kur" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !!family}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="gorev/[id]" />
        <Stack.Screen name="gorev/yeni" options={{ presentation: 'modal' }} />
        <Stack.Screen name="viz" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}
