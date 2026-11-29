import { defineConfig, devices } from '@playwright/test';

/**
 * Uçtan uca testler: uygulama gerçek bir Chrome'da açılır ve bir insan gibi tıklanır.
 * EXPO_PUBLIC_FORCE_DEMO=1 sayesinde gerçek veritabanına hiç dokunulmaz; demo verisi kullanılır.
 * Kurulu Google Chrome kullanılır (ayrı tarayıcı indirilmez).
 */
const PORT = 8090;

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
  webServer: {
    command: `npx expo start --web --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: true,
    env: { EXPO_PUBLIC_FORCE_DEMO: '1', CI: '1', BROWSER: 'none' },
  },
});
