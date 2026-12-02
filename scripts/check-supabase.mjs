// Supabase bağlantısını ve veritabanı kurulumunu kontrol eder.
// Kullanım: npm run check:supabase
// Sadece .env içindeki herkese açık anahtarı kullanır; hiçbir şey yazmaz.
import { readFileSync } from 'node:fs';

function loadEnv() {
  let raw = '';
  try {
    raw = readFileSync('.env', 'utf8');
  } catch {
    return {};
  }
  return Object.fromEntries(
    raw
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
  );
}

const env = { ...loadEnv(), ...process.env };
const url = env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

const ok = (m) => console.log(`✓ ${m}`);
const fail = (m) => {
  console.log(`✗ ${m}`);
  process.exitCode = 1;
};

if (!url || !key) {
  fail('.env içinde EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_ANON_KEY dolu olmalı.');
  process.exit(1);
}
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) fail(`URL beklenen biçimde değil: ${url} (örnek: https://abcd1234.supabase.co)`);
else ok(`URL biçimi doğru (${url})`);
if (/service_role|sb_secret_/.test(key) || (() => {
  try {
    return JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64').toString()).role === 'service_role';
  } catch {
    return false;
  }
})()) {
  fail('Bu anahtar GİZLİ (service_role / secret) anahtar! .env içine anon / publishable anahtarı koy ve bu anahtarı Supabase panelinden yenile.');
  process.exit(1);
}

const headers = { apikey: key, Authorization: `Bearer ${key}` };
const get = async (p) => {
  const r = await fetch(`${url}${p}`, { headers });
  return { status: r.status, body: await r.text() };
};

try {
  const health = await get('/auth/v1/health');
  if (health.status === 200) ok('Supabase projesine ulaşıldı ve anahtar kabul edildi');
  else fail(`Projeye ulaşılamadı ya da anahtar reddedildi (HTTP ${health.status}). URL ve anahtarı kontrol et.`);

  // Uygulamanın kovanı yüklediği sorgu: iki tablo arasında birden çok bağ varsa PostgREST hata verir (PGRST201)
  const embed = await get('/rest/v1/family_members?select=*,families!family_members_family_id_fkey(*)&limit=1');
  // Giriş yapmamışken 401 / 42501 beklenir (kurallar çalışıyor); önemli olan sorgunun çözülmesi (PGRST2xx olmaması)
  if (embed.status === 200 || (!embed.body.includes('PGRST2') && /42501|permission denied/.test(embed.body))) ok('Kovan yükleme sorgusu çözülüyor');
  else fail(`Kovan yükleme sorgusu bozuk (HTTP ${embed.status}): ${embed.body.slice(0, 160)}`);

  // Tablolar mevcut mu? (RLS yüzünden satır dönmeyebilir; önemli olan tablonun bulunması)
  for (const table of ['families', 'family_members', 'task_assignments', 'ledger_entries', 'task_passes']) {
    const r = await get(`/rest/v1/${table}?select=*&limit=1`);
    // 200 = boş liste; 401 + 42501 = tablo var ama giriş yapmamış ziyaretçiye kapalı (beklenen)
    if (r.status === 200 || (r.status === 401 && r.body.includes('42501'))) ok(`Tablo hazır: ${table}`);
    else fail(`Tablo bulunamadı: ${table} (HTTP ${r.status}). Veritabanı kurulumu (migration) yapılmamış olabilir.`);
  }

  // Güvenlik: giriş yapmamış biri hiçbir aile verisi görememeli
  const leak = await get('/rest/v1/families?select=id&limit=1');
  if ((leak.status === 200 && leak.body.trim() === '[]') || leak.status === 401 || leak.status === 403)
    ok('Giriş yapmamış kullanıcı aile verisi göremiyor (RLS çalışıyor)');
  else if (leak.status === 200) fail('DİKKAT: giriş yapmamış kullanıcı aile verisi görebiliyor! RLS kontrol edilmeli.');

  // Giriş yapmamış kullanıcı iş akışı fonksiyonlarını çağıramamalı
  const rpc = await fetch(`${url}/rest/v1/rpc/create_family`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_name: 'test', p_display_name: 'test' }),
  });
  if (rpc.status === 401 || rpc.status === 403 || rpc.status === 404) ok('Giriş yapmamış kullanıcı fonksiyon çağıramıyor');
  else fail(`DİKKAT: giriş yapmamış kullanıcı create_family çağırabildi (HTTP ${rpc.status})`);

  // İç yardımcılar internetten görünmemeli
  const priv = await fetch(`${url}/rest/v1/rpc/is_member`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fid: '00000000-0000-0000-0000-000000000000' }),
  });
  if (priv.status === 404) ok('İç yardımcı fonksiyonlar internete kapalı');
  else fail(`İç yardımcı fonksiyon beklenmedik şekilde erişilebilir (HTTP ${priv.status})`);
} catch (e) {
  fail(`Bağlantı hatası: ${e instanceof Error ? e.message : String(e)}`);
}

if (!process.exitCode) console.log('\nHer şey hazır. Uygulamayı yeniden başlat: npx expo start --web');
