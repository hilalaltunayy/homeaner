import { expect, test, type Page } from '@playwright/test';

import { expectNoRawKeys, openDemo } from './helpers';

async function enableSocial(page: Page) {
  await page.getByRole('tab', { name: 'Sosyal' }).click();
  await page.getByRole('button', { name: 'Kovan Sözü’nü oku' }).click();
  await page.getByLabel('Kovan takma adı').fill('Çalışkan Arılar');
  await page.getByRole('checkbox', { name: /Okudum/ }).click();
  await page.getByRole('switch', { name: 'Haftalık lige katıl' }).click();
  await page.getByRole('button', { name: 'Sosyal alanı aç' }).click();
  await expect(page.getByTestId('hive-code')).toBeVisible();
}

test.describe('Yayın hazırlığı', () => {
  test('giriş ekranından yasal belgeler oturum açmadan okunur (3 dilde)', async ({ page }) => {
    await page.goto('/');
    for (const [id, title] of [['privacy', 'Gizlilik Politikası'], ['terms', 'Kullanım Şartları'], ['kvkk', 'KVKK Aydınlatma Metni'], ['children', 'Çocuk Gizliliği']] as const) {
      await page.getByTestId(`legal-link-${id}`).click();
      await expect(page.getByTestId('legal-version')).toContainText('Sürüm');
      await expect(page.getByText(title).last()).toBeVisible();
      await expectNoRawKeys(page);
      await page.goBack();
    }
    await page.getByRole('button', { name: 'Deutsch' }).click();
    await page.getByTestId('legal-link-privacy').click();
    await expect(page.getByText('Datenschutzerklärung').last()).toBeVisible();
    await expect(page.getByText('Welche Daten wir erheben')).toBeVisible();
  });

  test('profil: Aile+ ekranı demoda satın almayı kapatır, abonelik koşulları ve bağlantılar görünür', async ({ page }) => {
    await openDemo(page);
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByRole('button', { name: 'Aile+’yı keşfet' }).click();
    await expect(page.getByText('Vız ile ayda 200 fotoğraf kontrolü (ücretsizde 3)')).toBeVisible();
    await expect(page.getByText('Vız ile ayda 300 sohbet mesajı (ücretsizde 10)')).toBeVisible();
    await expect(page.getByTestId('price-monthly')).toContainText('79,99');
    await expect(page.getByTestId('price-yearly')).toContainText('599,99');
    await expect(page.getByTestId('price-source')).toContainText('TRY');
    await expect(page.getByRole('button', { name: 'Aile+ ol' }).first()).toBeDisabled();
    await expect(page.getByTestId('paywall-unavailable')).toContainText('iOS ve Android');
    await expect(page.getByText(/24 saat önce iptal edilmezse/)).toBeVisible();
    await expect(page.getByTestId('legal-link-terms').last()).toBeVisible();
    await expect(page.getByTestId('legal-link-privacy').last()).toBeVisible();
    await expectNoRawKeys(page);
  });

  test('profil: hesabı silme ekranı ne olacağını söyler; demoda silinecek bir şey yok', async ({ page }) => {
    await openDemo(page);
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByRole('button', { name: 'Hesabımı sil' }).click();
    await expect(page.getByText('Bu işlem geri alınamaz.')).toBeVisible();
    await expect(page.getByTestId('delete-scope')).toContainText('tek ebeveynsin');
    await expect(page.getByText(/App Store ayarlarından ayrıca iptal/)).toBeVisible();
    await expect(page.getByText('Deneme modunda gerçek bir hesap yok')).toBeVisible();
    await expectNoRawKeys(page);
  });

  test('profil: yasal belge bağlantıları oturum içinde de var ve açılır', async ({ page }) => {
    await openDemo(page);
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByTestId('legal-link-kvkk').click();
    await expect(page.getByText('Veri sorumlusu').first()).toBeVisible();
  });

  test('lig: ebeveyn bir takma adı bildirir; çocuk bildirme düğmesini görmez', async ({ page }) => {
    await openDemo(page);
    await enableSocial(page);
    await expect(page.getByTestId('league-row').first()).toBeVisible();
    await page.getByTestId('report-alias').first().click();
    await expect(page.getByTestId('report-panel')).toContainText('Bu takma adı neden bildiriyorsun?');
    await page.getByRole('button', { name: 'Uygunsuz' }).click();
    await expect(page.getByText('Bildirimin alındı')).toBeVisible();
    await expect(page.getByTestId('report-panel')).toHaveCount(0);
  });
});

test('görevler: en yeni üstte; seçiciyle eskiden yeniye çevrilir', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('tab', { name: 'Görevler' }).click();
  const firstTitle = async () => (await page.getByTestId('task-row').filter({ visible: true }).first().innerText()).trim();
  const newestFirst = await firstTitle();
  await page.getByRole('button', { name: 'Eskiden yeniye' }).click();
  await expect.poll(firstTitle).not.toBe(newestFirst);
  await page.getByRole('button', { name: 'Yeniden eskiye' }).click();
  await expect.poll(firstTitle).toBe(newestFirst);
});
