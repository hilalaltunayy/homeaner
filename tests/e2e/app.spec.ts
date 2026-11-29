import { expect, test } from '@playwright/test';

import { dragCard, enterPin, expectNoRawKeys, openDemo, tab } from './helpers';

test.describe('Diller', () => {
  test('Türkçe, İngilizce ve Almanca arayüzde ham anahtar kalmaz', async ({ page }) => {
    await openDemo(page);
    await expectNoRawKeys(page);

    await page.getByLabel('Profil').click();
    await page.getByText('English', { exact: true }).click();
    await expect(page.getByText('Settings', { exact: true })).toBeVisible();
    await expectNoRawKeys(page);
    await page.goBack();
    await expect(page.getByRole('tab', { name: 'Tasks' })).toBeVisible();
    await expectNoRawKeys(page);

    await page.getByLabel('Profile').click();
    await page.getByText('Deutsch', { exact: true }).click();
    await expect(page.getByText('Einstellungen', { exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('tab', { name: 'Aufgaben' })).toBeVisible();
    await page.getByRole('tab', { name: 'Stock' }).click();
    await expectNoRawKeys(page);
  });
});

test.describe('Kovan ve çocuklar', () => {
  test('çocuk ekleme ve bilgilerini düzenleme', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kovan');
    await page.getByText('Çocuk ekle').first().click();
    await page.getByTestId('member-name').fill('Deniz');
    await page.getByTestId('member-year').fill('2016');
    await page.getByText('Kovana ekle').click();
    await expect(page.getByText('Deniz', { exact: true })).toBeVisible();

    await page.getByText('Deniz', { exact: true }).click();
    await page.getByTestId('member-name').fill('Deniz Can');
    await page.getByText('Kaydet', { exact: true }).click();
    await expect(page.getByText('Kaydedildi.')).toBeVisible();
  });

  test('çocuk modu: PIN belirle, yanlış PIN reddedilir, doğru PIN ile çık; yenilemede kilit korunur', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kovan');
    await page.getByText('Ali', { exact: true }).click();
    await page.getByText('Ali olarak kullan').click();

    // PIN yok: önce belirlet
    await expect(page.getByText("Ebeveyn PIN'ini belirle")).toBeVisible();
    await enterPin(page, '1234');
    await expect(page.getByText("PIN'i tekrar gir")).toBeVisible();
    await enterPin(page, '1234');

    // Çocuk moduna geçti
    const banner = page.getByTestId('child-mode-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Ali olarak kullanılıyor');
    await expect(page.getByText('Görev ekle')).toHaveCount(0); // ebeveyn işlemleri gizli

    // Sayfa yenilenince çocuk modu PIN'siz açılmamalı
    await page.reload();
    await page.getByText('Demo kovanı gez').click();
    await expect(page.getByTestId('child-mode-banner')).toBeVisible();

    // Yanlış PIN
    await page.getByText('Ebeveyn ekranına dön').first().click();
    await enterPin(page, '0000');
    await expect(page.getByText('PIN yanlış.')).toBeVisible();

    // Doğru PIN
    await enterPin(page, '1234');
    await expect(page.getByTestId('child-mode-banner')).toHaveCount(0);
    await expect(page.getByText('Görev ekle')).toBeVisible();
  });

  test('çocuk cihazı: ebeveyn kod üretir, çocuk cihazı kodla bağlanır ve ebeveyn işlemi göremez', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Kovan');
    await page.getByText('Ece', { exact: true }).click();
    await page.getByText('Bağlama kodu üret').click();
    const code = (await page.getByTestId('device-code').innerText()).trim();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);

    // Ebeveyn demodan çıkar; aynı tarayıcı artık Ece'nin tableti
    await page.goBack();
    await tab(page, 'Bugün');
    await page.getByLabel('Profil').click();
    await page.getByText('Demodan çık').click();

    await page.getByText('Çocuk cihazı').click();
    await page.getByTestId('device-code-input').fill('ZZZZZ2');
    await page.getByText('Bağla', { exact: true }).click();
    await expect(page.getByText('Kod geçersiz ya da süresi dolmuş. Ebeveyninden yeni kod iste.')).toBeVisible();

    await page.getByTestId('device-code-input').fill(code.toLowerCase());
    await page.getByText('Bağla', { exact: true }).click();
    await expect(page.getByText(/, Ece$/)).toBeVisible();
    await expect(page.getByText('Görev ekle')).toHaveCount(0);
    await tab(page, 'Kovan');
    await expect(page.getByText('Çocuk ekle')).toHaveCount(0);
  });
});

test.describe('Kaydırarak karar', () => {
  test('ortadaki görevler: hızlı art arda kaydırmada deste donmaz', async ({ page }) => {
    await openDemo(page);
    await page.getByText('Ortadaki görevler').first().click();
    await expect(page.getByTestId('swipe-card')).toBeVisible();

    // Önceki kart uçarken yenisini yakalamak: donma hatasının birebir senaryosu
    await dragCard(page, -260, true);
    await dragCard(page, -260, true);
    await dragCard(page, 260, true);
    await page.waitForTimeout(2000);

    // Deste ya bitti ya da en üstteki kart ortada ve sürüklenebilir durumda
    const card = page.getByTestId('swipe-card').first();
    if (await card.count()) {
      const box = await card.boundingBox();
      const vw = page.viewportSize()!.width;
      expect(box!.x).toBeGreaterThan(-5);
      expect(box!.x + box!.width).toBeLessThan(vw + 5);
      // Hâlâ çalışıyor: düğmeyle bir kart daha geç
      const before = await page.getByText(/kaldı$/).innerText();
      await page.getByTestId('swipe-no').click();
      await expect(page.getByText(/kaldı$/).or(page.getByText('Ortada görev kalmadı'))).not.toHaveText(before);
    }
  });

  test('onay kuyruğu: sürükleyerek onaylanınca bal kavanoza yazılır', async ({ page }) => {
    await openDemo(page);
    await page.getByText('Onay kuyruğu').first().click();
    await expect(page.getByTestId('swipe-card')).toBeVisible();
    await dragCard(page, 300);
    await expect(page.getByText(/bal kazandı\.$/)).toBeVisible();
  });
});

test.describe('Görevler', () => {
  test('ortaya yeni görev atılır ve listede görünür', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Görevler');
    await page.getByText('Yeni', { exact: true }).click();
    await page.getByPlaceholder('Örn. Çamaşırları makineye at').fill('E2E test görevi');
    await page.getByText('Görevi ekle', { exact: true }).click();
    await page.getByText('Ortada', { exact: true }).first().click();
    await expect(page.getByText('E2E test görevi')).toBeVisible();
  });
});
