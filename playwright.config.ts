import { defineConfig, devices } from '@playwright/test';

/**
 * Uçtan uca testler: uygulama gerçek bir Chrome'da açılır ve bir insan gibi tıklanır.
 * EXPO_PUBLIC_FORCE_DEMO=1 sayesinde gerçek veritabanına hiç dokunulmaz; demo verisi kullanılır.
 * Kurulu Google Chrome kullanılır (ayrı tarayıcı indirilmez).
 */
const PORT = 8090;
/** Gerçek giriş ekranları: adresi sahte bir sunucu; istekleri testler yakalar (tests/e2e/auth.spec.ts). */
const AUTH_PORT = 8091;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'telefon', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'masaustu', use: { viewport: { width: 1280, height: 860 } } },
  ],
  webServer: [
    {
      command: `npx expo start --web --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      timeout: 180_000,
      reuseExistingServer: true,
      env: { EXPO_PUBLIC_FORCE_DEMO: '1', CI: '1', BROWSER: 'none' },
    },
    {
      command: `npx expo start --web --port ${AUTH_PORT}`,
      url: `http://localhost:${AUTH_PORT}`,
      timeout: 180_000,
      reuseExistingServer: true,
      env: {
        EXPO_PUBLIC_FORCE_DEMO: '0',
        EXPO_PUBLIC_SUPABASE_URL: 'http://supabase.test',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'test-anon',
        EXPO_PUBLIC_VIZ_ENABLED: '',
        CI: '1',
        BROWSER: 'none',
      },
    },
  ],
});
