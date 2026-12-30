import { expect, test, type Page } from '@playwright/test';

import { enterPin, expectNoRawKeys, openDemo } from './helpers';

const social = (page: Page, name = 'Sosyal') => page.getByRole('tab', { name }).click();

async function enable(page: Page, league = true) {
  await page.getByRole('button', { name: 'Kovan Sözü’nü oku' }).click();
  const save = page.getByRole('button', { name: 'Sosyal alanı aç' });
  await page.getByLabel('Kovan takma adı').fill('Çalışkan Arılar');
  await expect(save).toBeDisabled(); // söz kabul edilmeden açılamaz
  await page.getByRole('checkbox', { name: /Okudum/ }).click();
  if (league) await page.getByRole('switch', { name: 'Haftalık lige katıl' }).click();
  await save.click();
  await expect(page.getByTestId('hive-code')).toBeVisible();
}

test.describe('Sosyal sekmesi', () => {
  test('Kovan Puanı, doğrulama açıklaması, etkinlik ve hedef; sosyal alan kapalı başlar', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-10T10:00:00+03:00')); // Aralık Kovanı etkinliği 1–19 Aralık arası
    await openDemo(page);
    await social(page);
    await expect(page.getByTestId('score-card')).toContainText('Kovan Puanı');
    await expect(page.getByTestId('score-value')).toHaveText(/^\d{1,3}$/);
    await page.getByText(/Doğrulanmış puan/).click();
    await expect(page.getByText(/verilişinden en az 15 dakika/)).toBeVisible();
    await expect(page.getByText('Aralık Kovanı')).toBeVisible();
    await expect(page.getByText('Mutfak ekibi')).toBeVisible();
    await expect(page.getByText('Dost kovanlar ve lig kapalı')).toBeVisible();
    await expect(page.getByTestId('league')).toHaveCount(0);
    await expectNoRawKeys(page);
  });

  test('ebeveyn Kovan Sözü’nü kabul edip açar: uyarı, kod, ilk 10 ve kendi sırası', async ({ page }) => {
    await openDemo(page);
    await social(page);
    await page.getByRole('button', { name: 'Kovan Sözü’nü oku' }).click();
    await expect(page.getByText(/Puan bir başarı notu değildir/)).toBeVisible();
    await page.getByLabel('Kovan takma adı').fill('ev@mail.com');
    await page.getByRole('checkbox', { name: /Okudum/ }).click();
    await expect(page.getByRole('button', { name: 'Sosyal alanı aç' })).toBeDisabled();
    await page.getByRole('button', { name: 'Kapat' }).click();

    await enable(page);
    const league = page.getByTestId('league');
    await expect(league).toContainText('Güneş Kovanı');
    const rows = await page.getByTestId('league-row').count();
    expect(rows).toBeLessThanOrEqual(10);
    await expect(league.getByText('1.', { exact: true })).toBeVisible();
    await expectNoRawKeys(page);
  });

  test('dost kovan: istek kabul edilir, tebrik gönderilir, koda istek atılır', async ({ page }) => {
    await openDemo(page);
    await social(page);
    await enable(page, false);
    await expect(page.getByText('Lige katılmıyorsunuz. İsterseniz sosyal ayarlardan açın.')).toBeVisible();
    await page.getByRole('button', { name: 'Kabul et' }).click();
    await expect(page.getByText('Kovan Puanı 74')).toBeVisible();
    const cheer = page.getByLabel('Bravo!: Güneş Kovanı');
    await cheer.click();
    await expect(cheer).toBeDisabled();
    await page.getByLabel('Dost kovanın kodu').fill('abc234');
    await page.getByRole('button', { name: 'İstek gönder' }).click();
    await expect(page.getByText('İstek gönderildi. Onlar kabul edince görünecek.')).toBeVisible();
    await expect(page.getByText('Kovan ABC234')).toBeVisible();
  });

  test('dostlarla birlikte hedef başlatılır; paylaşım kartında kişi adı yok', async ({ page }) => {
    await openDemo(page);
    await social(page);
    await enable(page, false);
    await page.getByText('Hedef başlat', { exact: true }).click();
    await page.getByRole('button', { name: 'Yeşil ev' }).click();
    await page.getByRole('button', { name: 'Güneş Kovanı' }).click();
    await expect(page.getByText('Dostlarla hedefte yalnızca doğrulanmış görevler sayılır.')).toBeVisible();
    await page.getByRole('button', { name: 'Hedef başlat' }).last().click();
    await expect(page.getByText('Yeşil ev')).toBeVisible();
    await expect(page.getByText('Birlikte: Güneş Kovanı')).toBeVisible();

    await page.getByRole('button', { name: /^\W*Paylaş$/ }).click();
    const card = page.getByTestId('share-card');
    await expect(card).toContainText('Çalışkan Arılar');
    for (const name of ['Ayşe', 'Mehmet', 'Ali', 'Ece']) await expect(card).not.toContainText(name);
  });

  test('sosyal alan kapatılınca dostlar ve lig kalkar', async ({ page }) => {
    await openDemo(page);
    await social(page);
    await enable(page);
    await page.getByText('Sosyal ayarlar').click();
    await page.getByRole('button', { name: 'Sosyal alanı kapat' }).click();
    await expect(page.getByText(/silinecek\. Emin misin/)).toBeVisible();
    await page.getByRole('button', { name: 'Sosyal alanı kapat' }).click();
    await expect(page.getByText('Dost kovanlar ve lig kapalı')).toBeVisible();
    await expect(page.getByTestId('league')).toHaveCount(0);
  });

  test('çocuk modunda sosyal ayar, hedef ve dost işlemleri yok', async ({ page }) => {
    await openDemo(page);
    await page.getByRole('tab', { name: 'Kovan' }).click();
    await page.getByText('Ali', { exact: true }).click();
    await page.getByText('Ali olarak kullan').click();
    await expect(page.getByText("Ebeveyn PIN'ini belirle")).toBeVisible();
    await enterPin(page, '1234');
    await expect(page.getByText("PIN'i tekrar gir")).toBeVisible();
    await enterPin(page, '1234');
    await expect(page.getByTestId('child-mode-banner')).toBeVisible();
    await social(page);
    await expect(page.getByTestId('score-card')).toBeVisible();
    await expect(page.getByText('Bunu yalnızca bir ebeveyn açabilir.')).toBeVisible();
    await expect(page.getByText('Kovan Sözü’nü oku')).toHaveCount(0);
    await expect(page.getByText('Hedef başlat')).toHaveCount(0);
  });

  test('İngilizce ve Almanca sosyal sayfada ham anahtar yok', async ({ page }) => {
    await openDemo(page);
    for (const [lang, tabName, profile, today, heading] of [
      ['English', 'Social', 'Profil', 'Bugün', 'Hive Score'],
      ['Deutsch', 'Soziales', 'Profile', 'Today', 'Stock-Punkte'],
    ] as const) {
      await page.getByRole('tab', { name: today }).click();
      await page.getByLabel(profile, { exact: true }).click();
      await page.getByText(lang, { exact: true }).click();
      await page.goBack();
      await social(page, tabName);
      await expect(page.getByTestId('score-card')).toContainText(heading);
      await expectNoRawKeys(page);
    }
  });
});
