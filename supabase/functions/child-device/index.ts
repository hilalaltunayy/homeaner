// Çocuk cihazı bağlama: ebeveynin ürettiği 6 haneli kodu alır, çocuk için bir cihaz hesabı açar
// ve hesabı o çocuğun üyelik kaydına bağlar. Çocuktan e-posta ya da şifre istenmez.
//
// Akış: kod geçerli mi? → cihaz hesabı aç (rastgele, kimsenin bilmediği şifre) → kodu tüket ve bağla
//       → giriş bilgilerini cihaza tek seferlik döndür (cihaz bununla oturum açar ve saklar).
// Kod geçersizse hiçbir hesap açılmaz; bağlama başarısız olursa açılan hesap silinir.
import { adminClient, corsHeaders, json } from '../_shared/clients.ts';

const CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

function randomPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST bekleniyor' }, 405);

  let code = '';
  try {
    code = String((await req.json()).code ?? '').trim().toUpperCase();
  } catch {
    return json({ code: 'E_INVALID_DEVICE_CODE' }, 400);
  }
  if (!CODE_RE.test(code)) return json({ code: 'E_INVALID_DEVICE_CODE' }, 400);

  const admin = adminClient();
  const peek = await admin.rpc('peek_device_code', { p_code: code });
  if (peek.error) return json({ code: 'errorGeneric' }, 500);
  if (!peek.data) return json({ code: 'E_INVALID_DEVICE_CODE' }, 400);

  const email = `cihaz-${crypto.randomUUID()}@cihaz.homeaner.invalid`;
  const password = randomPassword();
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { kind: 'child_device' },
  });
  if (created.error || !created.data.user) {
    console.error('cihaz hesabı açılamadı', created.error?.message);
    return json({ code: 'errorGeneric' }, 500);
  }

  const redeem = await admin.rpc('redeem_device_code', { p_code: code, p_user_id: created.data.user.id });
  if (redeem.error) {
    await admin.auth.admin.deleteUser(created.data.user.id);
    const known = redeem.error.message.match(/E_[A-Z_]+/)?.[0];
    return json({ code: known ?? 'errorGeneric' }, 400);
  }

  return json({ email, password });
});
