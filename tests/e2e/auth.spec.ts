import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Gerçek giriş ekranları (demo değil). Uygulama sahte bir Supabase adresine bağlıdır; bütün istekler burada yanıtlanır.
 * Canlı veritabanına dokunulmaz ve e-posta gitmez.
 */
test.use({ baseURL: 'http://localhost:8091' });

const UID = '11111111-1111-4111-8111-111111111111';
const FID = '22222222-2222-4222-8222-222222222222';
const PASS = 'abc123'; // 6 harf: eski hesaplar da girebilmeli
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ayse@ornek.test', user_metadata: { lang: 'tr' } as Record<string, string>, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sessionBody = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.imza`, refresh_token: 'yenile', token_type: 'bearer', expires_in: 3600, expires_at: exp, user };
};
const family = { id: FID, name: 'Test Kovanı', bal_rate: 1, currency: 'TRY', penalties_enabled: true, owner_id: UID };
const member = { id: '33333333-3333-4333-8333-333333333333', family_id: FID, user_id: UID, display_name: 'Ayşe', role: 'owner', birth_year: null, avatar_color: '#FFC531', archived_at: null, created_at: '2026-01-01T00:00:00Z' };

type Backend = { calls: string[]; bodies: Record<string, any>; hive: boolean; restDown: boolean; allDown: boolean; delay: number };

async function backend(page: Page, init: Partial<Backend> = {}): Promise<Backend> {
  const b: Backend = { calls: [], bodies: {}, hive: true, restDown: false, allDown: false, delay: 0, ...init };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const send = (r: Route, body: unknown, status = 200) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('http://supabase.test/**', async (r) => {
    const req = r.request();
    const u = new URL(req.url());
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const key = `${req.method()} ${u.pathname}`;
    b.calls.push(key + u.search);
    if (req.postData()) b.bodies[key] = req.postDataJSON();
    if (b.allDown || (b.restDown && u.pathname.startsWith('/rest/'))) return r.abort('internetdisconnected');
    if (u.pathname === '/auth/v1/token') {
      if (b.bodies[key].password !== PASS) return send(r, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
      return send(r, sessionBody());
    }
    if (u.pathname === '/auth/v1/signup') return send(r, { ...user, confirmation_sent_at: new Date().toISOString() });
    if (u.pathname === '/auth/v1/user') return send(r, user);
    if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: cors });
    if (u.pathname.startsWith('/auth/')) return send(r, {});
    if (u.pathname === '/functions/v1/delete-account') return send(r, { ok: true });
    if (u.pathname === '/rest/v1/rpc/my_deletion_preview') return send(r, { sole_families: 1, families: 1 });
    if (u.pathname === '/rest/v1/family_members') {
      if (b.delay) await new Promise((x) => setTimeout(x, b.delay));
      return send(r, b.hive ? [u.search.includes('user_id=eq.') ? { ...member, families: family } : member] : []);
    }
    return send(r, []);
  });
  return b;
}

const greeting = (page: Page) => page.getByText(/(Günaydın|İyi günler|İyi akşamlar|İyi geceler), Ayşe/);
async function login(page: Page, pass = PASS) {
  await page.getByLabel('E-posta').fill('ayse@ornek.test');
  await page.getByLabel('Şifre', { exact: true }).fill(pass);
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click();
}

test.describe('Gerçek hesap akışı', () => {
  test('yanlış şifre anlaşılır hata verir; doğru şifreyle girilir; yenileyince oturum sürer; çıkış yapılır', async ({ page }) => {
    const b = await backend(page);
    await page.goto('/');
    await login(page, 'yanlis1');
    await expect(page.getByText('E-posta ya da şifre yanlış.')).toBeVisible();
    await login(page);
    await expect(greeting(page)).toBeVisible();
    await page.reload();
    await expect(greeting(page)).toBeVisible();
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByRole('button', { name: 'Çıkış yap' }).click();
    await expect(page.getByLabel('E-posta')).toBeVisible();
    expect(b.calls.some((c) => c.startsWith('POST /auth/v1/logout'))).toBe(true);
    await page.reload();
    await expect(page.getByLabel('E-posta')).toBeVisible();
  });

  test('kovanı olan kişi, bağlantı yavaşken "kovan kur" ekranını görmez', async ({ page }) => {
    await backend(page, { delay: 1500 });
    await page.goto('/');
    await login(page);
    const seen = await Promise.race([
      greeting(page).waitFor({ timeout: 20_000 }).then(() => 'ana'),
      page.getByLabel('Kovan adı').waitFor({ timeout: 20_000 }).then(() => 'kovan-kur'),
    ]);
    expect(seen).toBe('ana');
  });

  test('internet yokken açılırsa kovan kurdurmaz, yeniden dene çalışır; çevrimdışı çıkış yapılabilir', async ({ page }) => {
    const b = await backend(page);
    await page.goto('/');
    await login(page);
    await expect(greeting(page)).toBeVisible();
    b.restDown = true;
    await page.reload();
    await expect(page.getByText('Bağlantı kurulamadı')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel('Kovan adı')).toHaveCount(0);
    b.restDown = false;
    await page.getByRole('button', { name: 'Yeniden dene' }).click();
    await expect(greeting(page)).toBeVisible();
    b.allDown = true;
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByRole('button', { name: 'Çıkış yap' }).click();
    await expect(page.getByLabel('E-posta')).toBeVisible({ timeout: 30_000 });
    b.allDown = false;
    await page.reload();
    await expect(page.getByLabel('E-posta')).toBeVisible();
  });

  test('kayıt: onay kutusu ve 8 karakter şart; onay sürümü kaydedilir', async ({ page }) => {
    const b = await backend(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Hesabın yok mu? Kayıt ol' }).click();
    const save = page.getByRole('button', { name: 'Hesap oluştur', exact: true });
    await page.getByLabel('E-posta').fill('yeni@ornek.test');
    await page.getByLabel('Şifre', { exact: true }).fill('kisa12');
    await page.getByTestId('consent-check').click();
    await expect(save).toBeDisabled();
    await expect(page.getByText('En az 8 karakter kullan.')).toBeVisible();
    await page.getByLabel('Şifre', { exact: true }).fill('uzunsifre1');
    await page.getByTestId('consent-check').click();
    await expect(save).toBeDisabled();
    await page.getByTestId('consent-check').click();
    await save.click();
    await expect(page.getByText(/E-postana gelen bağlantıyla doğrulayıp/)).toBeVisible();
    expect(b.bodies['POST /auth/v1/signup'].data.consent_version).toMatch(/^\d{4}-/);
    // E-postalar bu dilde gider; onay bağlantısı aynı dildeki sayfayı açar
    expect(b.bodies['POST /auth/v1/signup'].data.lang).toBe('tr');
    expect(decodeURIComponent(b.calls.find((c) => c.includes('/signup')) ?? '')).toContain('/tr/confirmed.html');
  });

  test('uygulama dili değişince hesaba yazılır (e-postalar o dilde gelsin)', async ({ page }) => {
    const b = await backend(page);
    await page.goto('/');
    await login(page);
    await expect(greeting(page)).toBeVisible();
    expect(b.bodies['PUT /auth/v1/user']).toBeUndefined(); // dil aynıysa istek yok
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByRole('button', { name: 'Deutsch' }).click();
    await expect.poll(() => b.bodies['PUT /auth/v1/user']?.data?.lang).toBe('de');
    await page.waitForTimeout(1500);
    expect(b.calls.filter((c) => c.startsWith('PUT /auth/v1/user')).length).toBe(1);
  });

  test('kovanı olmayan yeni hesap "kovan kur" ekranına gider', async ({ page }) => {
    await backend(page, { hive: false });
    await page.goto('/');
    await login(page);
    await expect(page.getByLabel('Kovan adı')).toBeVisible();
  });

  test('şifremi unuttum: e-posta istenir; bağlantı yeni şifre ekranını açar ve şifre kaydedilir', async ({ page }) => {
    const b = await backend(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Şifremi unuttum' }).click();
    await expect(page.getByText('Önce e-posta adresini yaz.')).toBeVisible();
    await page.getByLabel('E-posta').fill('ayse@ornek.test');
    await page.getByRole('button', { name: 'Şifremi unuttum' }).click();
    await expect(page.getByText('Şifre yenileme bağlantısı e-postana gönderildi.')).toBeVisible();
    expect(decodeURIComponent(b.calls.find((c) => c.includes('/recover')) ?? '')).toContain('sifre-yenile');
    // E-postadaki bağlantı
    const s = sessionBody();
    await page.goto('about:blank');
    await page.goto(`/sifre-yenile#access_token=${s.access_token}&refresh_token=yenile&expires_in=3600&token_type=bearer&type=recovery`);
    await page.getByLabel('Yeni şifre').fill('yepyeni123');
    await page.getByRole('button', { name: 'Şifreyi kaydet' }).click();
    await expect(page.getByText(/Şifren yenilendi/)).toBeVisible();
    expect(b.bodies['PUT /auth/v1/user'].password).toBe('yepyeni123');
  });

  test('geçersiz şifre bağlantısı açıkça söylenir', async ({ page }) => {
    await backend(page);
    await page.goto('/sifre-yenile');
    await expect(page.getByText('Bağlantı geçersiz ya da süresi dolmuş. Yeniden iste.')).toBeVisible();
  });

  test('hesabı silme: sözcük yazılmadan kapalı; silince giriş ekranına döner', async ({ page }) => {
    const b = await backend(page);
    await page.goto('/');
    await login(page);
    await page.getByLabel('Profil', { exact: true }).click();
    await page.getByRole('button', { name: 'Hesabımı sil' }).click();
    const del = page.getByRole('button', { name: 'Hesabımı kalıcı olarak sil' });
    await expect(del).toBeDisabled();
    await page.getByLabel('Onaylamak için SİL yaz').fill('sil');
    await del.click();
    await expect(page.getByLabel('E-posta')).toBeVisible();
    expect(b.calls.some((c) => c.startsWith('POST /functions/v1/delete-account'))).toBe(true);
  });
});
