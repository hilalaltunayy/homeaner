import { expect, type Page } from '@playwright/test';

/** Uygulamayı Türkçe açar ve demo kovanına girer (önceki tercihler temizlenir). */
export async function openDemo(page: Page, opts: { keepStorage?: boolean } = {}) {
  await page.goto('/');
  if (!opts.keepStorage) {
    await page.evaluate(() => localStorage.clear());
    await page.goto('/');
  }
  await page.getByText('Demo kovanı gez').click();
  await expect(page.getByText(/(Günaydın|İyi günler|İyi akşamlar|İyi geceler), Ayşe/)).toBeVisible();
}

export async function tab(page: Page, name: 'Bugün' | 'Görevler' | 'Kavanoz' | 'Kovan') {
  await page.getByRole('tab', { name }).click();
}

/** PIN tuş takımında 4 rakam girer. */
export async function enterPin(page: Page, pin: string) {
  for (const d of pin) await page.getByTestId(`pin-key-${d}`).click();
}

/** Kartı fareyle/parmakla sürükler. fast=true: kullanıcı gibi hızlıca, beklemeden. */
export async function dragCard(page: Page, dx: number, fast = false) {
  const card = page.getByTestId('swipe-card').first();
  const box = await card.boundingBox();
  if (!box) throw new Error('kart bulunamadı');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + 8, { steps: fast ? 3 : 12 });
  await page.mouse.up();
}

/** Ekrandaki metinde çevrilmemiş anahtar (tab_today, E_LIMIT gibi) kalmamalı. */
export async function expectNoRawKeys(page: Page) {
  const text = await page.locator('body').innerText();
  const raw = text.match(/\b(?:E_[A-Z_]{3,}|[a-z]+_[a-z_]+)\b/g) ?? [];
  expect(raw, `ham çeviri anahtarı görünüyor: ${raw.join(', ')}`).toEqual([]);
}
