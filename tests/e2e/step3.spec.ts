import path from 'node:path';

import { expect, test } from '@playwright/test';

import { openDemo, tab } from './helpers';

test.describe('Bildirimler', () => {
  test('zilde okunmamış sayısı görünür; kutu açılıp kapanınca okunmuş sayılır', async ({ page }) => {
    await openDemo(page);
    const bell = page.getByTestId('bell');
    await expect(bell).toHaveAccessibleName(/Bildirimler \(2\)/);
    await bell.click();
    await expect(page.getByText('Onay bekliyor: Odanı topla')).toBeVisible();
    await expect(page.getByText('Ali bitirdiğini söylüyor. Bakıp karar ver.')).toBeVisible();
    await expect(page.getByText('Mehmet kovana katıldı')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('bell')).toHaveAccessibleName('Bildirimler');
  });

  test('bildirim kutusu İngilizce ve Almanca', async ({ page }) => {
    await openDemo(page);
    await page.getByLabel('Profil').click();
    await page.getByText('Deutsch', { exact: true }).click();
    await page.goBack();
    await page.getByTestId('bell').click();
    await expect(page.getByText('Wartet auf Freigabe: Odanı topla')).toBeVisible();
    await expect(page.getByText('Mehmet ist dem Stock beigetreten')).toBeVisible();
  });
});

test.describe('Tekrarlayan görevler', () => {
  test('her gün tekrar eden görev oluşturulur ve listede tekrar işaretiyle görünür', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Görevler');
    await page.getByText('Yeni', { exact: true }).click();
    await page.getByPlaceholder('Örn. Çamaşırları makineye at').fill('Her sabah yatağını topla');
    await page.getByText('Her gün', { exact: true }).click();
    await page.getByText('08:00', { exact: true }).click();
    await expect(page.getByText(/İlk sefer: (Bugün|Yarın) 08[:.]00/)).toBeVisible();
    await page.getByText('Görevi ekle', { exact: true }).click();
    await page.getByText('Ortada', { exact: true }).first().click();
    const row = page.getByText('Her sabah yatağını topla');
    await expect(row).toBeVisible();
    await expect(page.getByLabel('Tekrarlıyor').locator('visible=true').first()).toBeVisible();
  });

  test('günleri seç: gün seçilmeden kaydedilemez', async ({ page }) => {
    await openDemo(page);
    await page.getByText('Görev ekle').click();
    await page.getByPlaceholder('Örn. Çamaşırları makineye at').fill('Çarşamba çöpü');
    await page.getByText('Günleri seç', { exact: true }).click();
    const save = page.getByRole('button', { name: 'Görevi ekle' });
    await expect(save).toBeDisabled();
    await page.getByText('Çar', { exact: true }).click();
    await expect(save).toBeEnabled();
  });

  test('tekrar durdurulur', async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Görevler');
    await page.getByText('Salonu süpür', { exact: true }).locator('visible=true').first().click();
    await expect(page.getByText('Tekrarlıyor', { exact: true })).toBeVisible();
    await expect(page.getByText('Pzt, Çar, Cum')).toBeVisible();
    await page.getByText('Tekrarı durdur').click();
    await expect(page.getByText('Tekrar durduruldu. Bu görev son kez yapılacak.')).toBeVisible();
  });
});

test.describe('Fotoğrafla kanıt', () => {
  test('üstlenilen göreve galeriden fotoğraf gönderilir, onay kuyruğunda fotoğrafla görünür', async ({ page }) => {
    await openDemo(page);
    // Ortadaki "Sofrayı kur" (fotoğraflı) görevini üstlen
    await page.getByText('Ortadaki görevler').first().click();
    await expect(page.getByTestId('swipe-card').first()).toContainText('Sofrayı kur');
    await page.getByTestId('swipe-yes').click();
    await expect(page.getByText(/artık senin/)).toBeVisible();
    await page.goBack();

    await page.getByText('Sofrayı kur').first().click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByText('Galeriden fotoğraf seç').click();
    await (await chooser).setFiles(path.resolve(__dirname, '../../assets/images/logo-mark.png'));
    await expect(page.getByText('Onay bekliyor', { exact: true }).last()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Vız:/).last()).toBeVisible();

    await page.goBack();
    await page.getByText('Onay kuyruğu').first().click();
    // Yeni kanıt kuyruğun sonunda: öndekileri onayla, sonra fotoğraflı kartı gör
    await expect(page.getByText('3 kaldı')).toBeVisible();
    for (let i = 0; i < 2; i++) await page.getByTestId('swipe-yes').click();
    const card = page.getByTestId('swipe-card').first();
    await expect(card).toContainText('Sofrayı kur');
    await expect(card.locator('img').first()).toBeAttached();
  });
});

test.describe('Kendi saatini seçme', () => {
  test('yarın için elle saat yazılır; yarım saatle kaydedilemez', async ({ page }) => {
    await openDemo(page);
    await page.getByText('Görev ekle').click();
    await page.getByPlaceholder('Örn. Çamaşırları makineye at').fill('Akşam sofrası');
    await page.getByRole('button', { name: 'Kendin seç' }).click();
    const save = page.getByRole('button', { name: 'Görevi ekle' });
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Yarın', exact: true }).click();
    const field = page.getByLabel('Saat (örn. 18:30)');
    await field.fill('99');
    await expect(save).toBeDisabled();
    await field.fill('1745');
    await expect(field).toHaveValue('17:45');
    await expect(page.getByText(/Son saat: Yarın 17[:.]45/)).toBeVisible();
    await save.click();
    await tab(page, 'Görevler');
    await page.getByText('Ortada', { exact: true }).first().click();
    await expect(page.getByText('Akşam sofrası')).toBeVisible();
    await expect(page.getByText(/Yarın 17[:.]45/).locator('visible=true').first()).toBeVisible();
  });

  test('tekrarlayan görevde de kendi saatin yazılır', async ({ page }) => {
    await openDemo(page);
    await page.getByText('Görev ekle').click();
    await page.getByPlaceholder('Örn. Çamaşırları makineye at').fill('Sabah yatağı');
    await page.getByText('Her gün', { exact: true }).click();
    await page.getByRole('button', { name: 'Kendin seç' }).click();
    await page.getByLabel('Saat (örn. 18:30)').fill('715');
    await expect(page.getByText(/İlk sefer: (Bugün|Yarın) 07[:.]15/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Görevi ekle' })).toBeEnabled();
  });
});
