import { expect, test, type Page } from '@playwright/test';

import { enterPin, expectNoRawKeys, openDemo } from './helpers';

async function open(page: Page, feature: 'fair' | 'dream' | 'care' | 'kindness' | 'skills') {
  await page.getByRole('tab', { name: 'Sosyal' }).click();
  await page.getByTestId(`feature-${feature}`).click();
}

test.describe('Ailece özellikleri', () => {
  test('Sosyal sekmesinde 5 özellik "Yeni" etiketiyle görünür; açılınca tanıtım çıkar ve etiket kalkar', async ({ page }) => {
    await openDemo(page);
    await page.getByRole('tab', { name: 'Sosyal' }).click();
    for (const f of ['fair', 'dream', 'care', 'kindness', 'skills']) {
      await expect(page.getByTestId(`feature-${f}`)).toContainText('Yeni');
    }
    await page.getByTestId('feature-care').click();
    await expect(page.getByTestId('feature-help')).toContainText('kombi');
    await page.getByTestId('feature-info-toggle').click();
    await expect(page.getByTestId('feature-help')).toHaveCount(0);
    await page.goBack();
    await expect(page.getByTestId('feature-care')).not.toContainText('Yeni');
    await expectNoRawKeys(page);
  });

  test('Adil Paylaşım: görünmeyen iş eklenir, karne güncellenir, geri alınır; toplantı işaretlenir', async ({ page }) => {
    await openDemo(page);
    await open(page, 'fair');
    const card = page.getByTestId('fair-share');
    await expect(card).toContainText('Ayşe');
    await page.getByRole('button', { name: 'Okul işleri' }).click();
    await page.getByRole('button', { name: '60 dk' }).click();
    await page.getByRole('button', { name: 'Görünmeyen iş ekle' }).click();
    await expect(page.getByText('Eklendi.')).toBeVisible();
    await expect(card).toContainText('135 dk görünmeyen iş');
    await expect(page.getByText('Okul işleri · 60 dk')).toBeVisible();
    await page.getByRole('button', { name: 'Geri al' }).first().click();
    await expect(card).toContainText('75 dk görünmeyen iş');
    await page.getByRole('button', { name: 'Toplantıyı yaptık' }).click();
    await expect(page.getByText('Bu haftanın toplantısı yapıldı ✓')).toBeVisible();
  });

  test('Aile Hayali: katkı kavanozdan düşer, ilerleme artar, bal yetmezse katkı verilemez', async ({ page }) => {
    await openDemo(page);
    await open(page, 'dream');
    await expect(page.getByTestId('dream')).toContainText('40 / 200 bal');
    await page.getByRole('button', { name: 'Ali', exact: true }).click();
    await page.getByRole('button', { name: '20 bal', exact: true }).click();
    await page.getByRole('button', { name: 'Katkı ver' }).last().click();
    await expect(page.getByText('Katkın eklendi. Teşekkürler!')).toBeVisible();
    await expect(page.getByTestId('dream')).toContainText('60 / 200 bal');
    // Yeni, küçük bir hayal kur ve tamamla
    await page.getByRole('button', { name: 'Yeni hayal kur' }).click();
    await page.getByLabel('Hayalimiz').fill('Sinema gecesi');
    await page.getByRole('button', { name: '100 bal', exact: true }).click();
    await page.getByRole('button', { name: 'Hayali başlat' }).click();
    await expect(page.getByTestId('dream')).toContainText('Sinema gecesi');
    await page.getByRole('button', { name: 'Ali', exact: true }).click();
    await page.getByRole('button', { name: '20 bal', exact: true }).click();
    await page.getByRole('button', { name: 'Katkı ver' }).last().click();
    await expect(page.getByTestId('dream')).toContainText('20 / 100 bal');
    // Ali'nin kalan balı (5) 20'ye yetmez: düğme kapanır
    await expect(page.getByText('5 bal kullanılabilir')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Katkı ver' }).last()).toBeDisabled();
  });

  test('Evin Sağlığı: gecikmiş bakım yapıldı denince ileri kayar; hazır bakım eklenir', async ({ page }) => {
    await openDemo(page);
    await open(page, 'care');
    await expect(page.getByText('2 gün gecikti')).toBeVisible();
    const filter = page.getByTestId('care-h2');
    await filter.getByRole('button', { name: 'Yapıldı' }).click();
    await expect(filter).toContainText('90 gün sonra');
    await page.getByRole('button', { name: 'Duman dedektörü pili' }).click();
    await expect(page.getByText('Duman dedektörü pili').first()).toBeVisible();
    await expect(page.getByText('7 gün sonra')).toBeVisible();
  });

  test('İyilik Kovanı: tek dokunuşla iyilik yazılır, ay toplamı artar', async ({ page }) => {
    await openDemo(page);
    await open(page, 'kindness');
    const month = page.getByTestId('kindness-month');
    const before = Number((await month.locator('text=/^\\d+$/').first().innerText()).trim());
    await page.getByRole('button', { name: 'Geri dönüşüm' }).click();
    await expect(page.getByText('İyilik kaydedildi 💛')).toBeVisible();
    await expect(month).toContainText(`Bu ay ${before + 1} iyilik`);
  });

  test('Beceri Yolu: ebeveyn "öğrendi" işaretler; çocuk modunda "öğrendi" seçeneği yok', async ({ page }) => {
    await openDemo(page);
    await open(page, 'skills');
    await page.getByRole('button', { name: 'Ece', exact: true }).click();
    const dress = page.getByTestId('skill-dress_self');
    await dress.getByRole('button', { name: 'Öğrendi' }).click();
    await expect(page.getByTestId('skills-progress')).toContainText('2/');
    await page.goBack();
    await page.goBack();
    // Çocuk modu: Ali
    await page.getByRole('tab', { name: 'Kovan' }).click();
    await page.getByText('Ali', { exact: true }).click();
    await page.getByText('Ali olarak kullan').click();
    await expect(page.getByText("Ebeveyn PIN'ini belirle")).toBeVisible();
    await enterPin(page, '1234');
    await expect(page.getByText("PIN'i tekrar gir")).toBeVisible();
    await enterPin(page, '1234');
    await open(page, 'skills');
    await expect(page.getByText('"Öğrendi"yi yalnızca ebeveyn işaretler.')).toBeVisible();
    await expect(page.getByTestId('skill-load_dishwasher').getByRole('button', { name: 'Öğrendi' })).toHaveCount(0);
    await page.getByTestId('skill-load_dishwasher').getByRole('button', { name: 'Henüz değil' }).isVisible();
  });

  test('İngilizce ve Almanca: özellik ekranlarında ham anahtar yok', async ({ page }) => {
    await openDemo(page);
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByText('Deutsch', { exact: true }).click();
    await page.goBack();
    for (const f of ['fair', 'dream', 'care', 'kindness', 'skills'] as const) {
      await page.getByRole('tab', { name: 'Soziales' }).click();
      await page.getByTestId(`feature-${f}`).click();
      await expect(page.getByText('Wofür ist das?')).toBeVisible();
      await expectNoRawKeys(page);
      await page.goBack();
    }
  });
});
