/**
 * Hata izleme (Sentry). DSN tanımlı değilse hiçbir şey yapmaz. Kişisel veri göndermez:
 * kullanıcı, istek ve ağ kayıtları atılır; yalnızca hata izi, cihaz modeli ve sürüm gider.
 */
import * as Sentry from '@sentry/react-native';
import type { ComponentType } from 'react';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
export const monitoringEnabled = Boolean(dsn) && process.env.EXPO_PUBLIC_FORCE_DEMO !== '1';

export function initMonitoring() {
  if (!monitoringEnabled) return;
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
    sendDefaultPii: false,
    tracesSampleRate: 0,
    attachScreenshot: false,
    beforeSend(event) {
      delete event.user;
      delete event.request;
      return event;
    },
    // Ağ adresleri ve konsol satırları kimlik içerebilir; atılır
    beforeBreadcrumb: (crumb) => (['fetch', 'xhr', 'console'].includes(crumb.category ?? '') ? null : crumb),
  });
}

export function withMonitoring<P extends object>(Root: ComponentType<P>): ComponentType<P> {
  return monitoringEnabled ? (Sentry.wrap(Root as unknown as ComponentType<Record<string, unknown>>) as unknown as ComponentType<P>) : Root;
}
