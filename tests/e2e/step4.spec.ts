import { expect, test, type Page } from '@playwright/test';

import { enterPin, expectNoRawKeys, openDemo, tab } from './helpers';

const jar = (page: Page, name: string) => page.getByTestId(`jar-${name}`);

test.describe('Kavanoz', () => {
  test('her çocuğun balı, serisi, hedefi ve rozet sayısı görünür', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kavanoz');
    const ali = jar(page, 'Ali');
    await expect(ali).toContainText('45 bal');
    await expect(ali).toContainText('3 gün seri');
    await expect(ali).toContainText('Hedef: Lego seti');
    await expect(ali).toContainText('105 bal kaldı');
    await expect(ali).toContainText('3/11 rozet');
    await expect(jar(page, 'Ece')).toContainText('30 bal');
    await expectNoRawKeys(page);
  });

  test('ebeveyn fikirlerden ödül ekler, düzenler ve kaldırır', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kavanoz');
    await page.getByText('Ödül ekle').click();
    await page.getByText('Dondurma · 15').click();
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(page.getByText('Dondurma', { exact: true })).toBeVisible();

    await page.getByText('Dondurma', { exact: true }).click();
    await expect(page.getByText('Ödülü düzenle')).toBeVisible();
    await page.getByLabel('Fiyatı (bal)').fill('25');
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(page.getByText('Dondurma', { exact: true })).toBeVisible();
    await page.getByText('Dondurma', { exact: true }).click();
    await page.getByText('Mağazadan kaldır').click();
    await expect(page.getByText('Dondurma', { exact: true })).toHaveCount(0);
  });

  test('fiyatsız ödül kaydedilemez', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kavanoz');
    await page.getByText('Ödül ekle').click();
    await page.getByPlaceholder('Örn. Hafta sonu sinema').fill('Lunapark');
    await expect(page.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
    await page.getByLabel('Fiyatı (bal)').fill('80');
    await expect(page.getByRole('button', { name: 'Kaydet' })).toBeEnabled();
  });

  test('çocuk ödül ister, bal ayrılır; ebeveyn onaylayınca kavanozdan düşer', async ({ page }) => {
    await openDemo(page);
    // Ali olarak çocuk moduna geç (PIN belirle)
    await tab(page, 'Kovan');
    await page.getByText('Ali', { exact: true }).click();
    await page.getByText('Ali olarak kullan').click();
    await expect(page.getByText("Ebeveyn PIN'ini belirle")).toBeVisible();
    await enterPin(page, '1234');
    await expect(page.getByText("PIN'i tekrar gir")).toBeVisible();
    await enterPin(page, '1234');
    await expect(page.getByTestId('child-mode-banner')).toBeVisible();

    await tab(page, 'Kavanoz');
    // Ali'nin 45 balı var: 120'lik sinema için yetmez
    await expect(page.getByText('75 bal daha')).toBeVisible();
    await expect(page.getByText('Ödül ekle')).toHaveCount(0);
    const tablet = page.getByText('30 dk ekstra tablet', { exact: true }).locator('xpath=ancestor::*[.//*[text()="İste"]][1]');
    await tablet.getByText('İste', { exact: true }).click();
    await expect(page.getByText('İstek gönderildi. Bir ebeveyn onaylayınca balın düşecek.')).toBeVisible();
    await expect(jar(page, 'Ali')).toContainText('20 bal onay bekliyor');
    await expect(page.getByText('İsteklerim')).toBeVisible();
    await expect(page.getByText('Onay bekliyor', { exact: true }).locator('visible=true')).toBeVisible();
    // Ayrılan bal düşülünce sinemaya 95 bal kalır
    await expect(page.getByText('95 bal daha')).toBeVisible();

    // Ebeveyne dön
    await page.getByText('Ebeveyn ekranına dön').first().click();
    await enterPin(page, '1234');
    await expect(page.getByTestId('child-mode-banner')).toHaveCount(0);

    await tab(page, 'Kavanoz');
    await expect(page.getByText('Bekleyen istekler')).toBeVisible();
    await page.getByRole('button', { name: 'Onayla' }).click();
    await expect(page.getByText('Bekleyen istekler')).toHaveCount(0);
    await expect(jar(page, 'Ali')).toContainText('25 bal');
    await expect(page.getByText('Ali · 30 dk ekstra tablet').first()).toBeVisible();

    // Bildirim kutusunda ödül isteği var
    await tab(page, 'Bugün');
    await page.getByTestId('bell').click();
    await expect(page.getByText('Ali ödül istiyor: 30 dk ekstra tablet')).toBeVisible();
  });
});

test.describe('Ekstra bal ve hedef', () => {
  test('ebeveyn ekstra bal verir; düzeltme bakiyeyi eksiye düşüremez', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kavanoz');
    await jar(page, 'Ece').getByText('Bal ver').click();
    await expect(page.getByText('Ece için bal')).toBeVisible();
    await page.getByRole('button', { name: '50 bal', exact: true }).click();
    await page.getByPlaceholder('Örn. Kardeşine yardım ettiği için').fill('Sofrayı kendiliğinden kurdu');
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(jar(page, 'Ece')).toContainText('80 bal');
    await expect(page.getByText('Ece · Sofrayı kendiliğinden kurdu')).toBeVisible();

    await jar(page, 'Ece').getByText('Bal ver').click();
    await page.getByText('Düzeltme (düş)').click();
    await page.getByLabel('Miktar (bal)').fill('500');
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(page.getByText('Bunun için yeterli bal yok.')).toBeVisible();
  });

  test('hedef konur, bal gelince "hedefe ulaştı" olur ve rozet kazanılır', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kavanoz');
    await jar(page, 'Ece').getByText('Hedef koy').click();
    await page.getByPlaceholder('Örn. Bisiklet').fill('Kaykay');
    await page.getByRole('button', { name: '50 bal', exact: true }).click();
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(jar(page, 'Ece')).toContainText('Hedef: Kaykay');
    await expect(jar(page, 'Ece')).toContainText('20 bal kaldı');

    await jar(page, 'Ece').getByText('Bal ver').click();
    await page.getByRole('button', { name: '20 bal', exact: true }).click();
    await page.getByRole('button', { name: 'Kaydet' }).click();
    await expect(jar(page, 'Ece')).toContainText('Hedefe ulaştı!');

    await jar(page, 'Ece').getByLabel('Ece rozetleri').click();
    await expect(page.getByLabel('Hedef tamam', { exact: true })).toBeVisible();
  });
});

test.describe('Rozetler', () => {
  test('kazanılanlar ve kilitliler (kalan miktarıyla) görünür; üç dilde ham anahtar yok', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kavanoz');
    await jar(page, 'Ali').getByLabel('Ali rozetleri').click();
    await expect(page.getByText('3/11 rozet').locator('visible=true')).toBeVisible();
    await expect(page.getByLabel('3 gün üst üste', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Çalışkan arı (6 kaldı)')).toBeVisible();
    await expect(page.getByText('En iyi: 3 gün')).toBeVisible();
    await expectNoRawKeys(page);

    for (const [lang, today, jarTab, check] of [
      ['English', 'Today', 'Jar', 'Busy bee'],
      ['Deutsch', 'Heute', 'Glas', 'Fleißige Biene'],
    ] as const) {
      await page.goBack();
      await page.getByRole('tab', { name: lang === 'English' ? 'Bugün' : 'Today' }).click();
      await page.getByLabel(lang === 'English' ? 'Profil' : 'Profile', { exact: true }).click();
      await page.getByText(lang, { exact: true }).click();
      await page.goBack();
      await expect(page.getByRole('tab', { name: today })).toBeVisible();
      await page.getByRole('tab', { name: jarTab }).click();
      await expectNoRawKeys(page);
      await page.getByTestId('jar-Ali').getByRole('button').first().click();
      await expect(page.getByText(check, { exact: true })).toBeVisible();
      await expectNoRawKeys(page);
    }
  });
});
