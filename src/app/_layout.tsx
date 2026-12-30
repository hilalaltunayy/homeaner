import { Baloo2_700Bold, Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';

import { Button, Empty, Screen } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { initMonitoring, withMonitoring } from '@/lib/monitoring';
import { PrefsProvider, usePrefs, useT } from '@/providers/prefs';
import { SessionProvider, useSession } from '@/providers/session';

SplashScreen.preventAutoHideAsync();
initMonitoring();

function RootLayout() {
  const [fontsLoaded] = useFonts({
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  return (
    <PrefsProvider>
      <Themed>
        <SessionProvider>{fontsLoaded ? <RootNavigator /> : null}</SessionProvider>
      </Themed>
    </PrefsProvider>
  );
}

export default withMonitoring(RootLayout);

function Themed({ children }: { children: ReactNode }) {
  const { scheme } = usePrefs();
  const c = Colors[scheme];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, background: c.bg, card: c.surface, text: c.text, border: c.border, primary: c.honeyDeep },
      }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeProvider>
  );
}

/** Oturum var ama kovan yüklenemedi: yeni kovan kurdurmadan yeniden denetir. */
function Offline() {
  const { t } = useT();
  const { retryLoad, signOut } = useSession();
  return (
    <Screen>
      <Empty icon="cloud-offline-outline" title={t('offlineTitle')} body={t('offlineBody')} />
      <Button label={t('offlineRetry')} icon="refresh" onPress={retryLoad} />
      <Button variant="ghost" label={t('signOut')} onPress={signOut} />
    </Screen>
  );
}

/** Oturum ve kovan durumuna göre hangi ekran grubunun açılacağını belirler. */
function RootNavigator() {
  const { status, family } = useSession();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  if (status === 'loading') return null;
  if (status === 'offline') return <Offline />;
  const signedIn = status === 'signedIn';

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* Herkese açık: giriş yapmadan da okunur / şifre yenileme bağlantısı buraya gelir */}
      <Stack.Screen name="yasal/[doc]" />
      <Stack.Screen name="sifre-yenile" />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="giris" />
        <Stack.Screen name="cocuk-cihazi" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !family}>
        <Stack.Screen name="kovan-kur" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !!family}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="gorev/[id]" />
        <Stack.Screen name="gorev/yeni" options={{ presentation: 'modal' }} />
        <Stack.Screen name="onay" />
        <Stack.Screen name="ortada" />
        <Stack.Screen name="profil" />
        <Stack.Screen name="aile-plus" />
        <Stack.Screen name="hesap-sil" />
        <Stack.Screen name="bildirimler" />
        <Stack.Screen name="odul" options={{ presentation: 'modal' }} />
        <Stack.Screen name="hedef" options={{ presentation: 'modal' }} />
        <Stack.Screen name="bal-ver" options={{ presentation: 'modal' }} />
        <Stack.Screen name="rozetler" />
        <Stack.Screen name="kovan-sozu" options={{ presentation: 'modal' }} />
        <Stack.Screen name="hedef-baslat" options={{ presentation: 'modal' }} />
        <Stack.Screen name="paylas" options={{ presentation: 'modal' }} />
        <Stack.Screen name="adil-paylasim" />
        <Stack.Screen name="hayal" />
        <Stack.Screen name="ev-sagligi" />
        <Stack.Screen name="iyilik" />
        <Stack.Screen name="beceri" />
        <Stack.Screen name="uye/yeni" options={{ presentation: 'modal' }} />
        <Stack.Screen name="uye/[id]" />
        <Stack.Screen name="pin" options={{ presentation: 'modal', gestureEnabled: false }} />
        <Stack.Screen name="viz" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}
