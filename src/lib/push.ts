/**
 * Telefon bildirimleri (Expo Push). Sadece gerçek telefonda ve EAS proje kimliği tanımlıyken çalışır;
 * web'de ve emülatörde sessizce atlanır. EAS kimliği 6. adımda (telefon derlemesi) eklenecek.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import type { Lang } from '@/i18n/strings';

import { repo } from './repo';

// Uygulama açıkken gelen bildirim de üstte görünsün
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    }),
  });
}

export async function registerForPush(lang: Lang): Promise<'registered' | 'skipped' | 'denied'> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'skipped';
  const projectId: string | undefined =
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return 'skipped';

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Homeaner',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!status.granted) return 'denied';

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await repo.registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android', lang);
  return 'registered';
}

/** Bildirime dokununca ilgili göreve git. */
export function listenNotificationTaps(): () => void {
  if (Platform.OS === 'web') return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((res) => {
    const id = (res.notification.request.content.data as { assignmentId?: string } | undefined)?.assignmentId;
    if (id) router.push({ pathname: '/gorev/[id]', params: { id } });
    else router.push('/bildirimler');
  });
  return () => sub.remove();
}
