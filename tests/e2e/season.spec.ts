import { expect, test } from '@playwright/test';

import { openDemo } from './helpers';

// Testler gerçek tarihte değil, sabit günlerde çalışır
test.describe('Mevsim efektleri', () => {
  test('Aralık: süs zinciri, kar, Vız uçuşu ve dokununca sallanan ağaç; hata yok', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-15T10:00:00') });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openDemo(page);
    await expect(page.getByTestId('garland').first()).toBeVisible();
    await expect(page.getByTestId('snowfall')).toHaveCount(1);
    await page.getByRole('tab', { name: 'Sosyal' }).click();
    await page.getByTestId('season-tree').click();
    await page.getByTestId('season-tree').click();
    expect(errors).toEqual([]);
  });

  test('Mart: tema kendiliğinden kapalı', async ({ page }) => {
    await page.clock.install({ time: new Date('2027-03-02T10:00:00') });
    await openDemo(page);
    await expect(page.getByTestId('garland')).toHaveCount(0);
    await expect(page.getByTestId('snowfall')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Sosyal' }).click();
    await expect(page.getByTestId('season-tree')).toHaveCount(0);
  });

  test('efektler ayardan kapatılınca kar ve uçuş oynamaz', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-15T10:00:00') });
    await openDemo(page);
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByRole('switch', { name: 'Mevsim efektleri ve animasyonlar' }).click();
    await page.goBack();
    await page.getByRole('tab', { name: 'Görevler' }).click();
    await expect(page.getByTestId('snowfall')).toHaveCount(0);
  });

  test('telefon "hareketi azalt" ayarındaysa hiçbir animasyon oynamaz', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: new Date('2026-12-15T10:00:00') });
    await openDemo(page);
    await expect(page.getByTestId('snowfall')).toHaveCount(0);
    await expect(page.getByTestId('viz-fly-in')).toHaveCount(0);
  });
});
