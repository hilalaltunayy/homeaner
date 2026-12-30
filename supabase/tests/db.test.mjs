// Veritabanı testleri: gerçek bir Postgres motorunda (PGlite, Docker gerektirmez) şemayı kurar,
// Supabase'in auth/storage parçalarını taklit eder ve güvenlik + iş akışı kurallarını sınar.
// Çalıştırma: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, '..', 'migrations');

// --- Supabase ortamının küçük bir taklidi ---------------------------------------------
const SUPABASE_SHIM = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;

create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;

grant usage on schema auth, storage, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;

-- Supabase'deki gibi: public şemasında oluşturulan her tablo ve fonksiyon bu rollere açık doğar,
-- asıl kapıyı RLS tutar. Migration içindeki "revoke" satırları bu varsayılanı geri alır.
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

// --- Küçük test çerçevesi ---------------------------------------------------------------
const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, err: e instanceof Error ? e.message : String(e) });
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function expectError(promise, pattern) {
  try {
    await promise;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (pattern && !new RegExp(pattern).test(msg)) throw new Error(`Beklenen hata "${pattern}", gelen: ${msg}`);
    return;
  }
  throw new Error(`Hata bekleniyordu${pattern ? ` (${pattern})` : ''} ama işlem başarılı oldu`);
}

// --- Kurulum ------------------------------------------------------------------------------
const db = await PGlite.create({ extensions: { pgcrypto } });
await db.exec(SUPABASE_SHIM);
for (const f of readdirSync(migrationsDir).filter((x) => x.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(path.join(migrationsDir, f), 'utf8'));
}

const U = {
  ayse: '00000000-0000-0000-0000-00000000000a',
  mehmet: '00000000-0000-0000-0000-00000000000b',
  burak: '00000000-0000-0000-0000-00000000000c', // başka aile
  tablet: '00000000-0000-0000-0000-00000000000d', // Ali'nin tableti (cihaz hesabı)
};
for (const [name, id] of Object.entries(U)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${name}@test.local`]);

/** Bir kullanıcının oturumuyla sorgu çalıştırır (RLS devrede). */
async function as(userId, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role authenticated`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true)`, [userId]);
    return tx.query(sql, params);
  });
}
/** Yönetici (Supabase service role / zamanlanmış iş) olarak çalıştırır. */
const admin = (sql, params = []) => db.query(sql, params);
const one = async (p) => (await p).rows[0];
const val = async (p) => Object.values((await p).rows[0] ?? {})[0];

// --- Testler ---------------------------------------------------------------------------------
let famA, famB, ali, ece, mehmetId, taskAli, openTask;

await test('Kovan kurma: Ayşe ve Burak kendi kovanlarını kurar', async () => {
  famA = await val(as(U.ayse, `select create_family('Yılmaz Kovanı', 'Ayşe')`));
  famB = await val(as(U.burak, `select create_family('Demir Kovanı', 'Burak')`));
  assert(famA && famB && famA !== famB, 'iki ayrı kovan oluşmalı');
});

await test('Ceza varsayılan olarak açık', async () => {
  const f = await one(admin(`select penalties_enabled from families where id = $1`, [famA]));
  assert(f.penalties_enabled === true, 'penalties_enabled true olmalı');
});

await test('Çocuk ekleme (e-postasız)', async () => {
  ali = await val(as(U.ayse, `select add_member($1, 'Ali', 'child', 2014)`, [famA]));
  assert(ali, 'Ali eklenmeli');
});

await test('Ücretsiz plan: 3. üye eklenemez (E_LIMIT_MEMBERS)', async () => {
  await expectError(as(U.ayse, `select add_member($1, 'Ece', 'child', 2018)`, [famA]), 'E_LIMIT_MEMBERS');
});

await test('Ücretsiz plan: davetle katılım da sınıra takılır', async () => {
  const code = await val(as(U.ayse, `select create_invite($1, 'parent')`, [famA]));
  await expectError(as(U.mehmet, `select join_family($1, 'Mehmet')`, [code]), 'E_LIMIT_MEMBERS');
});

await test('Aile+ ile sınır kalkar: Mehmet davetle katılır, Ece eklenir', async () => {
  await admin(`insert into entitlements (family_id, status, expires_at) values ($1, 'active', now() + interval '30 days')`, [famA]);
  const code = await val(as(U.ayse, `select create_invite($1, 'parent')`, [famA]));
  await as(U.mehmet, `select join_family($1, 'Mehmet')`, [code]);
  ece = await val(as(U.ayse, `select add_member($1, 'Ece', 'child', 2018)`, [famA]));
  mehmetId = await val(as(U.mehmet, `select private.my_member_id($1)`, [famA]));
  assert(ece && mehmetId, 'Ece ve Mehmet kovanda olmalı');
});

await test('İzolasyon: Burak, Yılmaz Kovanının hiçbir verisini göremez', async () => {
  const fams = (await as(U.burak, `select id from families`)).rows.map((r) => r.id);
  const members = (await as(U.burak, `select family_id from family_members`)).rows;
  assert(fams.length === 1 && fams[0] === famB, `Burak sadece kendi kovanını görmeli, gördü: ${fams.length}`);
  assert(members.every((m) => m.family_id === famB), 'Burak başka ailenin üyelerini görmemeli');
});

await test('İzolasyon: Burak başka kovana görev atayamaz', async () => {
  await expectError(
    as(U.burak, `select create_task($1, 'Sızma', null, 'task', $2, now() + interval '1 day', 10, 5, false)`, [famA, ali]),
    'E_NOT_PARENT',
  );
});

await test('İzolasyon: Burak başka kovana davet kodu üretemez', async () => {
  await expectError(as(U.burak, `select create_invite($1, 'parent')`, [famA]), 'E_NOT_PARENT');
});

await test('Görev atama: Ayşe, Ali\'ye görev atar', async () => {
  taskAli = await val(
    as(U.ayse, `select create_task($1, 'Odanı topla', null, 'bed', $2, now() + interval '1 day', 15, 7, true)`, [famA, ali]),
  );
  const a = await one(admin(`select status, assignee_id from task_assignments where id = $1`, [taskAli]));
  assert(a.status === 'assigned' && a.assignee_id === ali, 'durum assigned olmalı');
});

await test('Ortaya atma: kişisiz görev "open" durumunda başlar', async () => {
  openTask = await val(
    as(U.ayse, `select create_task($1, 'Çöpü çıkar', null, 'trash', null, now() + interval '1 day', 5, 2, false)`, [famA]),
  );
  const a = await one(admin(`select status, assignee_id from task_assignments where id = $1`, [openTask]));
  assert(a.status === 'open' && a.assignee_id === null, `open bekleniyordu, gelen ${a.status}`);
});

await test('Üstlenme: Mehmet ortadaki görevi alır', async () => {
  await as(U.mehmet, `select claim_assignment($1, $2)`, [openTask, mehmetId]);
  const a = await one(admin(`select status, assignee_id from task_assignments where id = $1`, [openTask]));
  assert(a.status === 'assigned' && a.assignee_id === mehmetId, 'Mehmet\'e geçmeli');
});

await test('Üstlenme: ikinci kişi aynı görevi alamaz (E_ALREADY_CLAIMED)', async () => {
  await expectError(as(U.ayse, `select claim_assignment($1, $2)`, [openTask, ali]), 'E_ALREADY_CLAIMED');
});

await test('Üstlenme: Burak başka ailenin görevini alamaz', async () => {
  const t = await val(as(U.ayse, `select create_task($1, 'Sofrayı kur', null, 'table', null, now() + interval '1 day', 5, 2, false)`, [famA]));
  const burakMember = await val(as(U.burak, `select private.my_member_id($1)`, [famB]));
  await expectError(as(U.burak, `select claim_assignment($1, $2)`, [t, burakMember]), 'E_NOT_ALLOWED');
});

await test('Geç deme: kaydedilir ve tekrar edilince hata vermez', async () => {
  const t = await val(as(U.ayse, `select create_task($1, 'Çiçekleri sula', null, 'plant', null, now() + interval '1 day', 5, 2, false)`, [famA]));
  await as(U.mehmet, `select pass_assignment($1, $2)`, [t, mehmetId]);
  await as(U.mehmet, `select pass_assignment($1, $2)`, [t, mehmetId]);
  const n = await val(as(U.mehmet, `select count(*)::int from task_passes where assignment_id = $1`, [t]));
  assert(n === 1, `1 kayıt bekleniyordu, ${n}`);
});

await test('Hile koruması: kullanıcı görev durumunu doğrudan değiştiremez', async () => {
  await as(U.ayse, `update task_assignments set status = 'approved' where id = $1`, [taskAli]);
  const a = await one(admin(`select status from task_assignments where id = $1`, [taskAli]));
  assert(a.status === 'assigned', `durum değişmemeliydi, oldu: ${a.status}`);
});

await test('Hile koruması: kullanıcı deftere kendine bal yazamaz', async () => {
  await expectError(
    as(U.ayse, `insert into ledger_entries (family_id, member_id, kind, bal_delta) values ($1, $2, 'bonus', 9999)`, [famA, ali]),
    'row-level security',
  );
});

await test('Kanıt: başka kovanın klasörüne fotoğraf yolu verilemez', async () => {
  await expectError(as(U.ayse, `select submit_proof($1, $2, null)`, [taskAli, `${famB}/${taskAli}/x.jpg`]), 'E_BAD_PHOTO_PATH');
});

let submissionId;
await test('Çocuk modu: ebeveyn, Ali adına kanıt gönderir', async () => {
  submissionId = await val(as(U.ayse, `select submit_proof($1, $2, null)`, [taskAli, `${famA}/${taskAli}/1.jpg`]));
  const a = await one(admin(`select status from task_assignments where id = $1`, [taskAli]));
  assert(a.status === 'submitted', 'submitted olmalı');
});

await test('Onay: Burak başka ailenin görevini onaylayamaz', async () => {
  await expectError(as(U.burak, `select decide_assignment($1, true, null)`, [taskAli]), 'E_NOT_PARENT');
});

await test('Onay: Ayşe onaylar, Ali\'nin kavanozuna 15 bal yazılır', async () => {
  await as(U.ayse, `select decide_assignment($1, true, null)`, [taskAli]);
  const bal = await val(as(U.ayse, `select bal from member_balances where member_id = $1`, [ali]));
  assert(bal === 15, `15 bekleniyordu, ${bal}`);
});

await test('Defter değiştirilemez: yönetici bile güncelleyemez/silemez', async () => {
  await expectError(admin(`update ledger_entries set bal_delta = 1000 where member_id = $1`, [ali]), 'değiştirilemez');
  await expectError(admin(`delete from ledger_entries where member_id = $1`, [ali]), 'değiştirilemez');
});

await test('Ücretsiz plan: aynı anda en fazla 8 açık görev (E_LIMIT_TASKS)', async () => {
  const burakMember = await val(as(U.burak, `select private.my_member_id($1)`, [famB]));
  for (let i = 0; i < 8; i++) {
    await as(U.burak, `select create_task($1, $2, null, 'task', $3, now() + interval '1 day', 5, 2, false)`, [famB, `Görev ${i}`, burakMember]);
  }
  await expectError(
    as(U.burak, `select create_task($1, '9. görev', null, 'task', $2, now() + interval '1 day', 5, 2, false)`, [famB, burakMember]),
    'E_LIMIT_TASKS',
  );
});

await test('Süre ve ceza: geç kalan görevde balın yarısı düşer, bakiye eksiye inmez', async () => {
  // Ali'nin 15 balı var; cezası 20 olan geç kalmış bir görev
  const t = await val(as(U.ayse, `select create_task($1, 'Geç kalan', null, 'trash', $2, now() + interval '1 day', 40, 20, false)`, [famA, ali]));
  await admin(`update task_assignments set due_at = now() - interval '3 hours' where id = $1`, [t]);
  await admin(`select process_overdue()`);
  const a = await one(admin(`select status from task_assignments where id = $1`, [t]));
  const bal = await val(admin(`select bal from member_balances where member_id = $1`, [ali]));
  assert(a.status === 'penalized', `penalized bekleniyordu, ${a.status}`);
  assert(bal === 0, `bakiye 0 olmalı (15 - en fazla 15), oldu ${bal}`);
});

await test('Süre: kimsenin almadığı ortadaki görev cezasız kapanır (unclaimed)', async () => {
  const t = await val(as(U.ayse, `select create_task($1, 'Kimse almaz', null, 'task', null, now() + interval '1 day', 5, 2, false)`, [famA]));
  await admin(`update task_assignments set due_at = now() - interval '1 hour' where id = $1`, [t]);
  await admin(`select process_overdue()`);
  const a = await one(admin(`select status from task_assignments where id = $1`, [t]));
  assert(a.status === 'unclaimed', `unclaimed bekleniyordu, ${a.status}`);
});

await test('Affetme: süre dolunca 2 saat içinde ebeveyn affedebilir', async () => {
  const t = await val(as(U.ayse, `select create_task($1, 'Affedilecek', null, 'task', $2, now() + interval '1 day', 10, 5, false)`, [famA, ece]));
  await admin(`update task_assignments set due_at = now() - interval '30 minutes' where id = $1`, [t]);
  await admin(`select process_overdue()`);
  await as(U.ayse, `select forgive_assignment($1)`, [t]);
  const a = await one(admin(`select status from task_assignments where id = $1`, [t]));
  assert(a.status === 'forgiven', `forgiven bekleniyordu, ${a.status}`);
});

await test('Zamanlanmış işler normal kullanıcıya kapalı', async () => {
  await expectError(as(U.ayse, `select process_overdue()`), 'permission denied');
  await expectError(as(U.ayse, `select * from expired_proof_paths(10)`), 'permission denied');
});

await test('Fotoğraf saklama: kararın üzerinden 7 gün geçince silinecekler listesine girer', async () => {
  let paths = (await admin(`select photo_path from expired_proof_paths(100)`)).rows;
  assert(paths.length === 0, 'henüz silinecek fotoğraf olmamalı');
  await admin(`update task_assignments set decided_at = now() - interval '8 days' where id = $1`, [taskAli]);
  paths = (await admin(`select photo_path from expired_proof_paths(100)`)).rows;
  assert(paths.length === 1 && paths[0].photo_path.startsWith(famA), 'Ali\'nin kanıtı listede olmalı');
  await admin(`select clear_proof_paths(array[$1]::uuid[])`, [submissionId]);
  paths = (await admin(`select photo_path from expired_proof_paths(100)`)).rows;
  assert(paths.length === 0, 'temizlikten sonra liste boş olmalı');
});

await test('Depolama: Burak başka ailenin klasörüne fotoğraf yükleyemez', async () => {
  await expectError(
    as(U.burak, `insert into storage.objects (bucket_id, name) values ('proofs', $1)`, [`${famA}/x/y.jpg`]),
    'row-level security',
  );
  await as(U.ayse, `insert into storage.objects (bucket_id, name) values ('proofs', $1)`, [`${famA}/x/y.jpg`]);
  const seen = (await as(U.burak, `select name from storage.objects`)).rows.length;
  assert(seen === 0, 'Burak Ayşe\'nin fotoğrafını görmemeli');
});

await test('Yapay zekâ tabloları istemciye kapalı (ai_daily)', async () => {
  const rows = (await as(U.ayse, `select * from ai_daily`)).rows;
  assert(rows.length === 0, 'kullanıcı ai_daily göremez');
  await expectError(as(U.ayse, `insert into ai_daily (day, free_cost_usd) values (current_date, 0)`), 'row-level security');
});

await test('Giriş yapmamış ziyaretçi hiçbir iş akışı fonksiyonunu çağıramaz', async () => {
  const asAnon = (sql, params = []) =>
    db.transaction(async (tx) => {
      await tx.exec(`set local role anon`);
      return tx.query(sql, params);
    });
  await expectError(asAnon(`select create_family('Saldırgan', 'X')`), 'permission denied');
  await expectError(asAnon(`select create_task($1, 'x', null, 'task', null, now(), 1, 0, false)`, [famA]), 'permission denied');
  await expectError(asAnon(`select private.is_member($1)`, [famA]), 'permission denied');
});

// --- 2. adım: üye yönetimi, PIN, çocuk tableti ------------------------------------------------
await test('Yetki: ebeveyn üyenin rolünü ya da hesabını doğrudan değiştiremez', async () => {
  await expectError(as(U.ayse, `update family_members set role = 'parent' where id = $1`, [ali]), 'permission denied');
  await expectError(as(U.ayse, `update family_members set user_id = $2 where id = $1`, [ali, U.burak]), 'permission denied');
  await as(U.ayse, `update family_members set display_name = 'Ali Can' where id = $1`, [ali]);
  const m = await one(admin(`select display_name, role from family_members where id = $1`, [ali]));
  assert(m.display_name === 'Ali Can' && m.role === 'child', 'sadece görünen ad değişmeli');
});

await test('Yetki: kovan sahibi (owner_id) değiştirilemez', async () => {
  await expectError(as(U.mehmet, `update families set owner_id = $2 where id = $1`, [famA, U.mehmet]), 'permission denied');
  await as(U.ayse, `update families set penalties_enabled = false where id = $1`, [famA]);
  const f = await one(admin(`select penalties_enabled from families where id = $1`, [famA]));
  assert(f.penalties_enabled === false, 'ceza ayarı ebeveyn tarafından değiştirilebilmeli');
  await as(U.ayse, `update families set penalties_enabled = true where id = $1`, [famA]);
});

await test('PIN: 4 haneli olmalı (E_PIN_FORMAT)', async () => {
  const me = await val(as(U.ayse, `select private.my_member_id($1)`, [famA]));
  await expectError(as(U.ayse, `select set_member_pin($1, '12')`, [me]), 'E_PIN_FORMAT');
  await expectError(as(U.ayse, `select set_member_pin($1, 'abcd')`, [me]), 'E_PIN_FORMAT');
});

await test('PIN: ebeveyn PIN koyar, doğrusu kabul, yanlışı ret', async () => {
  const me = await val(as(U.ayse, `select private.my_member_id($1)`, [famA]));
  await as(U.ayse, `select set_member_pin($1, '4821')`, [me]);
  assert((await val(as(U.ayse, `select verify_member_pin($1, '4821')`, [me]))) === true, 'doğru PIN kabul edilmeli');
  assert((await val(as(U.ayse, `select verify_member_pin($1, '0000')`, [me]))) === false, 'yanlış PIN reddedilmeli');
});

await test('PIN: özet istemciye hiç görünmez', async () => {
  await expectError(as(U.ayse, `select pin_hash from member_pins`), 'permission denied');
  const has = (await as(U.ayse, `select * from members_with_pin($1)`, [famA])).rows.length;
  assert(has === 1, 'sadece "PIN var" bilgisi dönmeli');
});

await test('PIN: 5 yanlış denemede kilitlenir (E_PIN_LOCKED)', async () => {
  const me = await val(as(U.ayse, `select private.my_member_id($1)`, [famA]));
  await admin(`update member_pins set failed_count = 0, locked_until = null where member_id = $1`, [me]);
  for (let i = 0; i < 4; i++) {
    assert((await val(as(U.ayse, `select verify_member_pin($1, '9999')`, [me]))) === false, 'yanlış PIN false dönmeli');
  }
  // 5. yanlış deneme kilidi başlatır; ardından doğru PIN bile kabul edilmez
  await as(U.ayse, `select verify_member_pin($1, '9999')`, [me]);
  await expectError(as(U.ayse, `select verify_member_pin($1, '4821')`, [me]), 'E_PIN_LOCKED');
  await admin(`update member_pins set locked_until = null, failed_count = 0 where member_id = $1`, [me]);
});

await test('PIN: başka aile PIN deneyemez', async () => {
  const me = await val(as(U.ayse, `select private.my_member_id($1)`, [famA]));
  await expectError(as(U.burak, `select verify_member_pin($1, '4821')`, [me]), 'E_NOT_ALLOWED');
});

let deviceCode;
await test('Tablet: ebeveyn çocuk için 6 haneli kod üretir', async () => {
  deviceCode = await val(as(U.ayse, `select create_device_code($1)`, [ali]));
  assert(/^[A-Z2-9]{6}$/.test(deviceCode), `kod biçimi yanlış: ${deviceCode}`);
});

await test('Tablet: başka aile ya da çocuk kod üretemez', async () => {
  await expectError(as(U.burak, `select create_device_code($1)`, [ali]), 'E_NOT_PARENT');
});

await test('Tablet: kodu kullanma fonksiyonu kullanıcılara kapalı', async () => {
  await expectError(as(U.ayse, `select redeem_device_code($1, $2)`, [deviceCode, U.ayse]), 'permission denied');
});

await test('Tablet: kod tableti Ali\'ye bağlar ve tek kullanımlıktır', async () => {
  assert((await val(admin(`select peek_device_code($1)`, [deviceCode]))) === true, 'kod geçerli görünmeli');
  await admin(`select redeem_device_code($1, $2)`, [deviceCode.toLowerCase(), U.tablet]);
  const m = await one(admin(`select user_id from family_members where id = $1`, [ali]));
  assert(m.user_id === U.tablet, 'Ali\'nin hesabı tablete bağlanmalı');
  await expectError(admin(`select redeem_device_code($1, $2)`, [deviceCode, U.burak]), 'E_INVALID_DEVICE_CODE');
});

await test('Tablet: Ali kendi görevlerini görür ama ebeveyn işlemi yapamaz', async () => {
  const seen = (await as(U.tablet, `select id from task_assignments`)).rows.length;
  assert(seen > 0, 'Ali kovanın görevlerini görmeli');
  await expectError(as(U.tablet, `select create_task($1, 'Kendime görev', null, 'task', null, now() + interval '1 day', 999, 0, false)`, [famA]), 'E_NOT_PARENT');
  await expectError(as(U.tablet, `select decide_assignment($1, true, null)`, [taskAli]), 'E_NOT_PARENT');
  await expectError(as(U.tablet, `select create_device_code($1)`, [ece]), 'E_NOT_PARENT');
});

await test('Tablet: zaten bağlı çocuğa yeni kod üretilemez (E_DEVICE_TAKEN), ayırınca üretilir', async () => {
  await expectError(as(U.ayse, `select create_device_code($1)`, [ali]), 'E_DEVICE_TAKEN');
  await as(U.ayse, `select unlink_device($1)`, [ali]);
  const code = await val(as(U.ayse, `select create_device_code($1)`, [ali]));
  assert(code, 'ayırdıktan sonra kod üretilebilmeli');
  const seen = (await as(U.tablet, `select id from families`)).rows.length;
  assert(seen === 0, 'ayrılan tablet artık kovanı görmemeli');
});

await test('Arşiv: kovan sahibi arşivlenemez (E_CANNOT_REMOVE)', async () => {
  const owner = await val(as(U.ayse, `select private.my_member_id($1)`, [famA]));
  await expectError(as(U.ayse, `select archive_member($1)`, [owner]), 'E_CANNOT_REMOVE');
});

await test('Arşiv: Ece arşivlenir, açık görevi ortaya döner, bal geçmişi korunur', async () => {
  const t = await val(as(U.ayse, `select create_task($1, 'Ece görevi', null, 'task', $2, now() + interval '1 day', 5, 2, false)`, [famA, ece]));
  await as(U.ayse, `select archive_member($1)`, [ece]);
  const a = await one(admin(`select status, assignee_id from task_assignments where id = $1`, [t]));
  assert(a.status === 'open' && a.assignee_id === null, `görev ortaya dönmeli, oldu ${a.status}`);
  const m = await one(admin(`select archived_at from family_members where id = $1`, [ece]));
  assert(m.archived_at !== null, 'Ece arşivlenmiş olmalı');
  await expectError(as(U.ayse, `select create_task($1, 'x', null, 'task', $2, now() + interval '1 day', 5, 2, false)`, [famA, ece]), 'E_NOT_IN_HIVE');
});

await test('Davet: geçersiz kod çevrilebilir hata verir (E_INVALID_INVITE)', async () => {
  await expectError(as(U.burak, `select join_family('BAL-0000', 'X')`), 'E_INVALID_INVITE');
});

// --- 3. adım: bildirimler, hatırlatma, tekrarlayan görevler ------------------------------------
const myNotes = async (user, kind) =>
  (await as(user, `select kind, params, read_at from notifications ${kind ? 'where kind = $1' : ''} order by created_at`, kind ? [kind] : [])).rows;

await test('Bildirim: görev atanınca kişiye gider, atayan kendine bildirim almaz', async () => {
  await admin(`delete from notifications`);
  await as(U.ayse, `select create_task($1, 'Bulaşıkları yıka', null, 'dishes', $2, now() + interval '1 day', 10, 5, false)`, [famA, mehmetId]);
  const m = await myNotes(U.mehmet, 'task_assigned');
  assert(m.length === 1 && m[0].params.title === 'Bulaşıkları yıka' && m[0].params.bal === 10, 'Mehmet bildirimi almalı');
  assert((await myNotes(U.ayse)).length === 0, 'Ayşe kendine bildirim almamalı');
});

let poolForNotes;
await test('Bildirim: ortaya atılan görev herkese, üstlenince ebeveynlere gider', async () => {
  poolForNotes = await val(as(U.ayse, `select create_task($1, 'Çiçekleri sula', null, 'plant', null, now() + interval '1 day', 5, 2, false)`, [famA]));
  assert((await myNotes(U.mehmet, 'task_open')).length === 1, 'Mehmet "ortada görev var" almalı');
  await as(U.mehmet, `select claim_assignment($1, $2)`, [poolForNotes, mehmetId]);
  const a = await myNotes(U.ayse, 'task_claimed');
  assert(a.length === 1 && a[0].params.name === 'Mehmet', 'Ayşe "Mehmet üstlendi" almalı');
  assert((await myNotes(U.mehmet, 'task_claimed')).length === 0, 'üstlenen kendine bildirim almamalı');
});

await test('Bildirim: kanıt → ebeveyne; tekrar dene ve onay → yapana', async () => {
  await as(U.mehmet, `select submit_proof($1, null, null)`, [poolForNotes]);
  assert((await myNotes(U.ayse, 'proof_submitted')).length === 1, 'Ayşe kanıt bildirimi almalı');
  await as(U.ayse, `select decide_assignment($1, false, 'Saksılar kuru')`, [poolForNotes]);
  const redo = await myNotes(U.mehmet, 'task_redo');
  assert(redo.length === 1 && redo[0].params.note === 'Saksılar kuru', 'Mehmet notlu "tekrar dene" almalı');
  await as(U.mehmet, `select submit_proof($1, null, null)`, [poolForNotes]);
  await as(U.ayse, `select decide_assignment($1, true, null)`, [poolForNotes]);
  assert((await myNotes(U.mehmet, 'task_approved')).length === 1, 'Mehmet onay bildirimi almalı');
});

await test('Bildirim gizliliği: başkasınınkini göremez, yazamaz; sadece okundu işaretleyebilir', async () => {
  assert((await myNotes(U.burak)).length === 0, 'Burak başka ailenin bildirimini görmemeli');
  await expectError(
    as(U.mehmet, `insert into notifications (family_id, recipient_user_id, kind) values ($1, $2, 'task_assigned')`, [famA, U.ayse]),
    'permission denied',
  );
  await expectError(as(U.mehmet, `update notifications set params = '{}'`), 'permission denied');
  await as(U.mehmet, `update notifications set read_at = now()`);
  const unread = (await as(U.mehmet, `select id from notifications where read_at is null`)).rows.length;
  assert(unread === 0, 'Mehmet kendi bildirimlerini okundu yapabilmeli');
  const ayseUnread = (await admin(`select id from notifications where recipient_user_id = $1 and read_at is null`, [U.ayse])).rows.length;
  assert(ayseUnread > 0, 'Mehmet Ayşe\'nin bildirimlerine dokunamamalı');
});

await test('Hatırlatma: son saate 1 saat kala bir kez gönderilir', async () => {
  const t = await val(as(U.ayse, `select create_task($1, 'Çöpü çıkar', null, 'trash', $2, now() + interval '40 minutes', 5, 2, false)`, [famA, mehmetId]));
  await admin(`select process_overdue()`);
  await admin(`select process_overdue()`);
  const n = (await admin(`select id from notifications where assignment_id = $1 and kind = 'due_soon'`, [t])).rows.length;
  assert(n === 1, `tam bir hatırlatma bekleniyordu, ${n}`);
});

await test('Tekrar: sonraki zaman doğru hesaplanır (saat dilimi ve haftanın günleri)', async () => {
  // 2 Aralık 2026 Çarşamba 10:00 İstanbul; günler Pzt(1) ve Çrş(3), saat 18:00
  const sameDay = await val(admin(`select private.next_occurrence(array[1,3]::smallint[], '18:00', 'Europe/Istanbul', '2026-12-02 10:00+03')`));
  assert(new Date(sameDay).toISOString() === '2026-12-02T15:00:00.000Z', `aynı gün 18:00 bekleniyordu, ${sameDay}`);
  const nextWeek = await val(admin(`select private.next_occurrence(array[1,3]::smallint[], '18:00', 'Europe/Istanbul', '2026-12-02 19:00+03')`));
  assert(new Date(nextWeek).toISOString() === '2026-12-07T15:00:00.000Z', `sonraki pazartesi 18:00 bekleniyordu, ${nextWeek}`);
  const berlin = await val(admin(`select private.next_occurrence(array[1,2,3,4,5,6,7]::smallint[], '08:00', 'Europe/Berlin', '2026-12-02 10:00+01')`));
  assert(new Date(berlin).toISOString() === '2026-12-03T07:00:00.000Z', `Berlin ertesi gün 08:00 bekleniyordu, ${berlin}`);
});

await test('Tekrar: ücretsiz planda kullanılamaz (E_PLUS_REQUIRED)', async () => {
  // Burak'ın kovanı ücretsiz; 8 açık görev sınırı dolu olduğu için birini kapatıyoruz
  await admin(`update task_assignments set status = 'forgiven' where id = (select id from task_assignments where family_id = $1 and status = 'assigned' limit 1)`, [famB]);
  const burakMember = await val(as(U.burak, `select private.my_member_id($1)`, [famB]));
  await expectError(
    as(U.burak, `select create_task($1, 'Her gün', null, 'task', $2, now() + interval '1 day', 5, 2, false, array[1,2,3,4,5]::smallint[], '18:00')`, [famB, burakMember]),
    'E_PLUS_REQUIRED',
  );
});

await test('Tekrar: onaylanınca bir sonraki otomatik gelir; durdurulunca gelmez', async () => {
  const first = await val(
    as(U.ayse, `select create_task($1, 'Sofrayı kur', null, 'table', $2, now() + interval '2 hours', 5, 2, false, array[1,2,3,4,5,6,7]::smallint[], '19:00')`, [famA, mehmetId]),
  );
  const taskId = await val(admin(`select task_id from task_assignments where id = $1`, [first]));
  await as(U.mehmet, `select submit_proof($1, null, null)`, [first]);
  await as(U.ayse, `select decide_assignment($1, true, null)`, [first]);
  const next = (await admin(`select id, status, assignee_id, due_at from task_assignments where task_id = $1 and id <> $2`, [taskId, first])).rows;
  assert(next.length === 1, `bir sonraki görev oluşmalıydı, ${next.length}`);
  assert(next[0].status === 'assigned' && next[0].assignee_id === mehmetId, 'yine Mehmet\'e atanmalı');
  assert(new Date(next[0].due_at) > new Date(), 'sonraki görev gelecekte olmalı');

  await as(U.ayse, `select stop_repeat($1)`, [taskId]);
  await as(U.mehmet, `select submit_proof($1, null, null)`, [next[0].id]);
  await as(U.ayse, `select decide_assignment($1, true, null)`, [next[0].id]);
  const after = (await admin(`select id from task_assignments where task_id = $1`, [taskId])).rows.length;
  assert(after === 2, `durdurulduktan sonra yeni görev gelmemeli, toplam ${after}`);
});

await test('Tekrar: başka aile durduramaz', async () => {
  const taskId = await val(admin(`select id from tasks where family_id = $1 and repeat_days is not null limit 1`, [famA]));
  await expectError(as(U.burak, `select stop_repeat($1)`, [taskId]), 'E_NOT_PARENT');
});

await test('Telefon bildirimi: sadece cihazı kayıtlı kişiler kuyruğa girer, gönderilenler işaretlenir', async () => {
  await as(U.mehmet, `select register_push_token('ExponentPushToken[test-mehmet]', 'ios', 'de')`);
  await admin(`update notifications set push_sent_at = null`);
  await admin(`select skip_unpushable()`);
  const pending = (await admin(`select * from pending_pushes(500)`)).rows;
  assert(pending.length > 0 && pending.every((p) => p.token === 'ExponentPushToken[test-mehmet]' && p.locale === 'de'), 'sadece Mehmet\'in Almanca bildirimleri kalmalı');
  await admin(`select mark_pushes_sent($1::uuid[])`, [pending.map((p) => p.notification_id)]);
  assert((await admin(`select * from pending_pushes(500)`)).rows.length === 0, 'gönderilenler tekrar gelmemeli');
  await expectError(as(U.mehmet, `select * from pending_pushes(10)`), 'permission denied');
});

// --- 4. adım: kavanoz, ödüller, hedefler, seri, rozetler --------------------------------------
let zeynep, kerem, rewardTablet, rewardCandy;
const notifs = (user, kind) => as(user, `select kind, params from notifications where kind = $1`, [kind]).then((r) => r.rows);

await test('Kavanoz kurulumu: Zeynep eklenir ve tablet ona bağlanır', async () => {
  zeynep = await val(as(U.ayse, `select add_member($1, 'Zeynep', 'child', 2016)`, [famA]));
  const code = await val(as(U.ayse, `select create_device_code($1)`, [zeynep]));
  await admin(`select redeem_device_code($1, $2)`, [code, U.tablet]);
  const m = await one(admin(`select user_id from family_members where id = $1`, [zeynep]));
  assert(m.user_id === U.tablet, 'tablet Zeynep\'e bağlanmalı');
});

await test('Ödül: ebeveyn ekler; çocuk, başka aile ve doğrudan yazma engellenir', async () => {
  rewardTablet = await val(as(U.ayse, `select save_reward($1, null, '30 dk tablet', 'homework', 20)`, [famA]));
  rewardCandy = await val(as(U.mehmet, `select save_reward($1, null, ' Dondurma ', 'cook', 5)`, [famA]));
  const r = await one(admin(`select title, cost_bal from rewards where id = $1`, [rewardCandy]));
  assert(r.title === 'Dondurma' && r.cost_bal === 5, 'başlık kırpılmalı');
  await expectError(as(U.tablet, `select save_reward($1, null, 'Bedava', 'cook', 1)`, [famA]), 'E_NOT_PARENT');
  await expectError(as(U.burak, `select save_reward($1, null, 'Sızma', 'cook', 1)`, [famA]), 'E_NOT_PARENT');
  await expectError(as(U.ayse, `insert into rewards (family_id, title, cost_bal) values ($1, 'x', 1)`, [famA]), 'permission denied');
  await expectError(as(U.ayse, `select save_reward($1, null, '   ', 'cook', 5)`, [famA]), 'E_BAD_TITLE');
  await expectError(as(U.ayse, `select save_reward($1, null, 'Bedava', 'cook', 0)`, [famA]), 'E_BAD_AMOUNT');
  await expectError(as(U.burak, `select save_reward($1, $2, 'Değiştir', 'cook', 1)`, [famB, rewardCandy]), 'E_NOT_FOUND');
});

await test('Ödül isteği: bal yetmezse istenemez (E_NOT_ENOUGH_BAL)', async () => {
  await expectError(as(U.tablet, `select request_reward($1, $2)`, [rewardTablet, zeynep]), 'E_NOT_ENOUGH_BAL');
});

await test('Ekstra bal: ebeveyn verir, çocuğa bildirim gider; çocuk kendine veremez', async () => {
  await as(U.ayse, `select give_bonus($1, 30, 'Doğum günü')`, [zeynep]);
  assert((await val(admin(`select private.member_balance($1)`, [zeynep]))) === 30, 'bakiye 30 olmalı');
  const n = await notifs(U.tablet, 'bonus_received');
  assert(n.length === 1 && n[0].params.bal === 30, 'Zeynep\'e ekstra bal bildirimi gitmeli');
  await expectError(as(U.tablet, `select give_bonus($1, 100, null)`, [zeynep]), 'E_NOT_PARENT');
  await expectError(as(U.burak, `select give_bonus($1, 100, null)`, [zeynep]), 'E_NOT_PARENT');
  await expectError(as(U.ayse, `select give_bonus($1, 0, null)`, [zeynep]), 'E_BAD_AMOUNT');
  await expectError(as(U.ayse, `select give_bonus($1, 5000, null)`, [zeynep]), 'E_BAD_AMOUNT');
  await expectError(as(U.ayse, `select give_bonus($1, -31, null)`, [zeynep]), 'E_NOT_ENOUGH_BAL');
  await expectError(as(U.ayse, `select give_bonus($1, 10, null)`, [mehmetId]), 'E_NOT_ALLOWED');
});

let redemption;
await test('Ödül isteği: çocuk ister, ebeveynlere bildirim gider, bal ayrılır', async () => {
  redemption = await val(as(U.tablet, `select request_reward($1, $2)`, [rewardTablet, zeynep]));
  const r = await one(admin(`select status, title, cost_bal from redemptions where id = $1`, [redemption]));
  assert(r.status === 'requested' && r.title === '30 dk tablet' && r.cost_bal === 20, 'istek kaydı doğru olmalı');
  assert((await notifs(U.ayse, 'reward_requested')).length === 1 && (await notifs(U.mehmet, 'reward_requested')).length === 1, 'iki ebeveyne de gitmeli');
  // 30 bal var, 20'si ayrıldı: ikinci 20'lik istek yapılamaz
  await expectError(as(U.tablet, `select request_reward($1, $2)`, [rewardTablet, zeynep]), 'E_NOT_ENOUGH_BAL');
  // Bal henüz düşmedi
  assert((await val(admin(`select private.member_balance($1)`, [zeynep]))) === 30, 'onaydan önce bal düşmemeli');
});

await test('Ödül isteği: başka aile göremez, başkası adına istenemez', async () => {
  assert((await as(U.burak, `select id from redemptions`)).rows.length === 0, 'Burak istekleri görmemeli');
  await expectError(as(U.burak, `select request_reward($1, $2)`, [rewardCandy, zeynep]), 'E_NOT_ALLOWED');
  await expectError(as(U.tablet, `select request_reward($1, $2)`, [rewardCandy, ali]), 'E_NOT_ALLOWED');
});

await test('Ödül onayı: çocuk onaylayamaz; ebeveyn onaylayınca bal düşer, rozet gelir', async () => {
  await expectError(as(U.tablet, `select decide_redemption($1, true)`, [redemption]), 'E_NOT_PARENT');
  await expectError(as(U.burak, `select decide_redemption($1, true)`, [redemption]), 'E_NOT_PARENT');
  await as(U.ayse, `select decide_redemption($1, true)`, [redemption]);
  assert((await val(admin(`select private.member_balance($1)`, [zeynep]))) === 10, 'bal 10 olmalı');
  const l = await one(admin(`select kind, bal_delta, ref_type from ledger_entries where ref_id = $1`, [redemption]));
  assert(l.kind === 'reward_redeem' && l.bal_delta === -20 && l.ref_type === 'redemption', 'deftere harcama yazılmalı');
  assert((await notifs(U.tablet, 'reward_approved')).length === 1, 'Zeynep\'e onay bildirimi gitmeli');
  assert((await val(admin(`select count(*)::int from member_badges where member_id = $1 and badge = 'first_reward'`, [zeynep]))) === 1, 'ilk ödül rozeti');
  await expectError(as(U.ayse, `select decide_redemption($1, true)`, [redemption]), 'E_WRONG_STATE');
});

await test('Ödül isteği: geri çekme ve reddetme bal düşürmez', async () => {
  const r1 = await val(as(U.tablet, `select request_reward($1, $2)`, [rewardCandy, zeynep]));
  await as(U.tablet, `select cancel_redemption($1)`, [r1]);
  await expectError(as(U.ayse, `select decide_redemption($1, true)`, [r1]), 'E_WRONG_STATE');
  const r2 = await val(as(U.tablet, `select request_reward($1, $2)`, [rewardCandy, zeynep]));
  await as(U.mehmet, `select decide_redemption($1, false)`, [r2]);
  assert((await val(admin(`select private.member_balance($1)`, [zeynep]))) === 10, 'bal değişmemeli');
  assert((await notifs(U.tablet, 'reward_rejected')).length === 1, 'red bildirimi gitmeli');
  await expectError(as(U.burak, `select cancel_redemption($1)`, [r2]), 'E_NOT_ALLOWED');
});

await test('Ödül kaldırma: mağazadan çıkar, istenemez', async () => {
  await as(U.ayse, `select archive_reward($1)`, [rewardCandy]);
  await expectError(as(U.tablet, `select request_reward($1, $2)`, [rewardCandy, zeynep]), 'E_NOT_FOUND');
  await expectError(as(U.tablet, `select archive_reward($1)`, [rewardTablet]), 'E_NOT_PARENT');
});

await test('Hedef: çocuk kendi hedefini koyar, yenisi eskisinin yerini alır, başka aile koyamaz', async () => {
  await as(U.tablet, `select set_goal($1, 'Kaykay', 200)`, [zeynep]);
  await as(U.tablet, `select set_goal($1, 'Bisiklet', 50)`, [zeynep]);
  const active = (await admin(`select title from goals where member_id = $1 and archived_at is null`, [zeynep])).rows;
  assert(active.length === 1 && active[0].title === 'Bisiklet', 'tek aktif hedef olmalı');
  await expectError(as(U.burak, `select set_goal($1, 'Sızma', 10)`, [zeynep]), 'E_NOT_ALLOWED');
  await expectError(as(U.tablet, `select set_goal($1, 'Babamın hedefi', 10)`, [mehmetId]), 'E_NOT_ALLOWED');
  await expectError(as(U.tablet, `insert into goals (family_id, member_id, title, target_bal) values ($1, $2, 'x', 1)`, [famA, zeynep]), 'permission denied');
});

await test('Hedef: bal hedefe ulaşınca işaretlenir, rozet ve bildirim gelir', async () => {
  await as(U.ayse, `select give_bonus($1, 40, null)`, [zeynep]);
  const g = await one(admin(`select reached_at from goals where member_id = $1 and archived_at is null`, [zeynep]));
  assert(g.reached_at, 'hedef ulaşıldı olarak işaretlenmeli');
  assert((await val(admin(`select count(*)::int from member_badges where member_id = $1 and badge = 'goal_reached'`, [zeynep]))) === 1, 'hedef rozeti');
  assert((await notifs(U.mehmet, 'goal_reached')).length === 1 && (await notifs(U.tablet, 'goal_reached')).length === 1, 'çocuğa ve ebeveyne bildirim');
});

await test('Seri: art arda günler sayılır, bugün yapılmadıysa dünden devam eder, boşlukta sıfırlanır', async () => {
  kerem = await val(as(U.ayse, `select add_member($1, 'Kerem', 'child', 2015)`, [famA]));
  const dayAgo = (n) => `(date_trunc('day', now() at time zone 'Europe/Istanbul') - interval '${n} days' + interval '12 hours') at time zone 'Europe/Istanbul'`;
  for (const n of [1, 2, 3, 5]) {
    await admin(`insert into ledger_entries (family_id, member_id, kind, bal_delta, created_at) values ($1, $2, 'task_reward', 5, ${dayAgo(n)})`, [famA, kerem]);
  }
  let s = await one(as(U.ayse, `select current_streak, best_streak, tasks_done from member_stats($1) where member_id = $2`, [famA, kerem]));
  assert(s.current_streak === 3 && s.best_streak === 3 && s.tasks_done === 4, `3 gün bekleniyordu: ${JSON.stringify(s)}`);
  await admin(`insert into ledger_entries (family_id, member_id, kind, bal_delta, created_at) values ($1, $2, 'task_reward', 5, ${dayAgo(4)})`, [famA, kerem]);
  s = await one(as(U.ayse, `select current_streak, best_streak from member_stats($1) where member_id = $2`, [famA, kerem]));
  assert(s.current_streak === 5 && s.best_streak === 5, `boşluk dolunca 5 olmalı: ${JSON.stringify(s)}`);
  // Aynı gün birden çok görev seriyi uzatmaz
  await admin(`insert into ledger_entries (family_id, member_id, kind, bal_delta, created_at) values ($1, $2, 'task_reward', 5, ${dayAgo(1)})`, [famA, kerem]);
  s = await one(as(U.ayse, `select current_streak from member_stats($1) where member_id = $2`, [famA, kerem]));
  assert(s.current_streak === 5, 'aynı gün ikinci görev seriyi değiştirmemeli');
  const badges = (await admin(`select badge from member_badges where member_id = $1 order by badge`, [kerem])).rows.map((r) => r.badge);
  assert(badges.includes('first_task') && badges.includes('streak_3') && !badges.includes('streak_7'), `rozetler: ${badges}`);
});

await test('Seri: iki gün boşluk kalınca güncel seri sıfır, en iyi seri kalır', async () => {
  const s = await one(as(U.ayse, `select current_streak, best_streak from member_stats($1) where member_id = $2`, [famA, ali]));
  // Ali'nin görevleri bugün onaylandı: seri en az 1
  assert(s.current_streak >= 1, `Ali bugün görev yaptı: ${JSON.stringify(s)}`);
  const tz = await val(admin(`select timezone from families where id = $1`, [famA]));
  assert(tz === 'Europe/Istanbul', 'varsayılan saat dilimi');
  const dayAgo = (n) => `(date_trunc('day', now() at time zone 'Europe/Istanbul') - interval '${n} days' + interval '12 hours') at time zone 'Europe/Istanbul'`;
  const lazy = await val(as(U.ayse, `select add_member($1, 'Can', 'child', 2013)`, [famA]));
  for (const n of [2, 3]) {
    await admin(`insert into ledger_entries (family_id, member_id, kind, bal_delta, created_at) values ($1, $2, 'task_reward', 5, ${dayAgo(n)})`, [famA, lazy]);
  }
  const l = await one(as(U.ayse, `select current_streak, best_streak from member_stats($1) where member_id = $2`, [famA, lazy]));
  assert(l.current_streak === 0 && l.best_streak === 2, `sıfırlanmalı: ${JSON.stringify(l)}`);
});

await test('Rozetler ve özet: üyeler görür, başka aile göremez, kimse elle rozet yazamaz', async () => {
  assert((await as(U.tablet, `select badge from member_badges`)).rows.length > 0, 'Zeynep kovanın rozetlerini görmeli');
  assert((await as(U.burak, `select badge from member_badges`)).rows.length === 0, 'Burak göremez');
  await expectError(as(U.tablet, `insert into member_badges (member_id, family_id, badge) values ($1, $2, 'tasks_100')`, [zeynep, famA]), 'permission denied');
  await expectError(as(U.burak, `select * from member_stats($1)`, [famA]), 'E_NOT_ALLOWED');
  const n = await notifs(U.tablet, 'badge_earned');
  assert(n.some((x) => x.params.badge === 'first_reward'), 'rozet bildirimi Zeynep\'e gitmeli');
});

await test('Güvenlik: cihazı olmayan çocuğun PIN koduna başka aile ya da başka çocuk dokunamaz', async () => {
  await expectError(as(U.burak, `select set_member_pin($1, '1234')`, [kerem]), 'E_NOT_ALLOWED');
  await expectError(as(U.tablet, `select set_member_pin($1, '1234')`, [kerem]), 'E_NOT_ALLOWED');
  await as(U.ayse, `select set_member_pin($1, '1234')`, [kerem]);
});

await test('Defter hâlâ değiştirilemez (ödül harcaması dahil)', async () => {
  await expectError(admin(`update ledger_entries set bal_delta = 999 where ref_id = $1`, [redemption]), 'değiştirilemez');
});

// --- Sosyal ağ: Kovan Puanı, sahte onaya karşı doğrulama, dost kovanlar, hedefler, etkinlik, lig ---
const S = { cem: '00000000-0000-0000-0000-00000000001a', deniz: '00000000-0000-0000-0000-00000000001b', kid: '00000000-0000-0000-0000-00000000001c' };
for (const [n, id] of Object.entries(S)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${n}@test.local`]);
let famC, cemM, su, efe, photoNo = 0;

/** Görev ver, (istenirse) fotoğrafla gönder, onayla. Varsayılan: doğrulanmış bir görev. */
async function finish(assignee, o = {}) {
  const { photo = true, upload = true, old = true, approver = S.cem, tag, verdict } = o;
  const aid = await val(as(S.cem, `select create_task($1, 'Sosyal görev', null, 'task', $2, now() + interval '1 day', 10, 0, true)`, [famC, assignee]));
  if (old) await admin(`update task_assignments set created_at = now() - interval '1 hour' where id = $1`, [aid]);
  const path = photo ? `${famC}/${aid}/p.jpg` : null;
  if (photo && upload) {
    await admin(`insert into storage.objects (bucket_id, name, metadata) values ('proofs', $1, jsonb_build_object('eTag', $2::text))`, [path, tag ?? `tag-${++photoNo}`]);
  }
  const sid = await val(as(S.cem, `select submit_proof($1, $2, null)`, [aid, path]));
  if (verdict) await admin(`insert into ai_checks (submission_id, family_id, model, verdict, confidence, explanation) values ($1, $2, 'test', $3, 90, '-')`, [sid, famC, verdict]);
  await as(approver, `select decide_assignment($1, true, null)`, [aid]);
  return one(admin(`select verified, verify_reason, approved_at from task_assignments where id = $1`, [aid]));
}
const score = (user = S.cem, fam = () => famC) => val(as(user, `select family_score($1)`, [typeof fam === 'function' ? fam() : fam]));

await test('Sosyal kurulum: yeni kovan, iki ebeveyn, iki çocuk', async () => {
  famC = await val(as(S.cem, `select create_family('Kaya Evi', 'Cem')`));
  await admin(`insert into entitlements (family_id, status, expires_at) values ($1, 'active', now() + interval '30 days')`, [famC]);
  const code = await val(as(S.cem, `select create_invite($1, 'parent')`, [famC]));
  await as(S.deniz, `select join_family($1, 'Deniz')`, [code]);
  su = await val(as(S.cem, `select add_member($1, 'Su', 'child', 2016)`, [famC]));
  efe = await val(as(S.cem, `select add_member($1, 'Efe', 'child', 2014)`, [famC]));
  const dev = await val(as(S.cem, `select create_device_code($1)`, [su]));
  await admin(`select redeem_device_code($1, $2)`, [dev, S.kid]);
  cemM = await val(as(S.cem, `select private.my_member_id($1)`, [famC]));
  const s = await score();
  assert(s.score === 0 && s.done === 0 && s.ranked === false, `boş kovanın puanı 0: ${JSON.stringify(s)}`);
});

await test('Sahte onay: fotoğrafsız görev doğrulanmaz', async () => {
  const a = await finish(su, { photo: false });
  assert(!a.verified && a.verify_reason === 'no_photo' && a.approved_at, JSON.stringify(a));
});

await test('Sahte onay: depoda olmayan fotoğraf yolu doğrulanmaz', async () => {
  const a = await finish(su, { upload: false });
  assert(a.verify_reason === 'no_photo', JSON.stringify(a));
});

await test('Sahte onay: görev verilir verilmez gönderilen kanıt doğrulanmaz', async () => {
  const a = await finish(su, { old: false });
  assert(a.verify_reason === 'too_fast', JSON.stringify(a));
});

await test('Sahte onay: ebeveyn kendi görevini onaylarsa doğrulanmaz; diğer ebeveyn onaylarsa doğrulanır', async () => {
  const self = await finish(cemM);
  assert(self.verify_reason === 'self_approved', JSON.stringify(self));
  const other = await finish(cemM, { approver: S.deniz });
  assert(other.verified, JSON.stringify(other));
});

await test('Sahte onay: aynı fotoğraf ikinci kez kullanılırsa doğrulanmaz', async () => {
  const first = await finish(efe, { tag: 'ayni-foto' });
  const second = await finish(efe, { tag: 'ayni-foto' });
  assert(first.verified && second.verify_reason === 'reused_photo', JSON.stringify([first, second]));
});

await test('Sahte onay: Vız "yapılmamış" dediyse ebeveyn onaylasa da doğrulanmaz', async () => {
  const a = await finish(efe, { verdict: 'not_done' });
  assert(a.verify_reason === 'ai_rejected', JSON.stringify(a));
  assert((await finish(efe, { verdict: 'done' })).verified, '"yapılmış" kararı doğrulanmalı');
});

await test('Sahte onay: kimse doğrulama alanlarını elle değiştiremez', async () => {
  const r = await as(S.cem, `update task_assignments set verified = true where family_id = $1 returning id`, [famC]).catch(() => ({ rows: [] }));
  assert(r.rows.length === 0, 'doğrudan güncelleme etkisiz olmalı');
});

await test('Kovan Puanı: formül, kişi başı günlük 3 sınırı ve sebep dökümü', async () => {
  for (let i = 0; i < 4; i++) await finish(su);
  const s = await score();
  const elapsed = await val(admin(`select (now() at time zone 'Europe/Istanbul')::date - private.week_start($1) + 1`, [famC]));
  // Bu hafta 13 onay; doğrulanmışlar: cem 1, efe 2, su 4 (günde 3'ü sayılır) = 6
  assert(s.done === 13 && s.verifiedDone === 6, JSON.stringify(s));
  const expected = Math.round(50 + 30 * (3 / 4) + 20 / Math.min(7, elapsed));
  assert(Math.abs(s.score - expected) <= 1, `beklenen ${expected}, gelen ${s.score}`);
  assert(s.completion === 100 && s.participation === 75 && s.ranked === true, JSON.stringify(s));
  assert(s.unverified.no_photo === 2 && s.unverified.self_approved === 1 && s.unverified.reused_photo === 1, JSON.stringify(s.unverified));
});

await test('Kovan Puanı: bal miktarı puanı değiştirmez, yapılmayan görev düşürür', async () => {
  const before = await score();
  const aid = await val(as(S.cem, `select create_task($1, 'Kaçan', null, 'task', $2, now() + interval '1 day', 500, 0, false)`, [famC, efe]));
  assert((await score()).score === before.score, 'açık görev puanı değiştirmemeli');
  await admin(`update task_assignments set status = 'penalized', due_at = now() - interval '1 second' where id = $1`, [aid]);
  const after = await score();
  assert(after.missed === 1 && after.score < before.score, JSON.stringify(after));
});

await test('Kovan Puanı: çocuk görür, başka aile göremez', async () => {
  assert((await score(S.kid)).done > 0, 'çocuk kendi kovanının puanını görmeli');
  await expectError(score(U.burak), 'E_NOT_ALLOWED');
});

await test('Sosyal alan kapalı başlar; çocuk açamaz, onaysız açılamaz, doğrudan yazılamaz', async () => {
  const o = await val(as(S.cem, `select social_overview($1)`, [famC]));
  assert(o.enabled === false && o.code === null, JSON.stringify(o));
  await expectError(as(S.kid, `select save_social($1, 'Arılar', true, true)`, [famC]), 'E_NOT_PARENT');
  await expectError(as(S.cem, `select save_social($1, 'Arılar', true, false)`, [famC]), 'E_CONSENT_REQUIRED');
  await expectError(as(S.cem, `update families set visibility = 'league', league_alias = 'x' where id = $1`, [famC]), 'permission denied');
  await expectError(as(S.cem, `select league_table($1)`, [famC]), 'E_SOCIAL_OFF');
  await expectError(as(S.cem, `select request_friend($1, 'ABCDEF')`, [famC]), 'E_SOCIAL_OFF');
});

await test('Takma ad: kişisel bilgi ve tekrar eden ad reddedilir', async () => {
  for (const bad of ['ab', 'cem@mail.com', 'Bizi ara 5321234567', 'www.kaya.com']) {
    await expectError(as(S.cem, `select save_social($1, $2, true, true)`, [famC, bad]), 'E_BAD_ALIAS');
  }
  await as(S.cem, `select save_social($1, 'Çalışkan Arılar', true, true)`, [famC]);
  await expectError(as(U.burak, `select save_social($1, 'Çalışkan Arılar', false, true)`, [famB]), 'E_ALIAS_TAKEN');
  await as(U.burak, `select save_social($1, 'Demir Peteği', false, true)`, [famB]);
});

let codeC, link;
await test('Dost kovan: davet kodu, iki tarafın onayı, kişi adı sızmaz', async () => {
  const mine = await val(as(S.cem, `select social_overview($1)`, [famC]));
  codeC = mine.code;
  assert(/^[A-Z2-9]{6}$/.test(codeC), 'kod üretilmeli');
  assert((await val(as(S.kid, `select social_overview($1)`, [famC]))).code === null, 'çocuk kodu göremez');
  await expectError(as(S.cem, `select request_friend($1, $2)`, [famC, codeC]), 'E_OWN_HIVE_CODE');
  await expectError(as(U.burak, `select request_friend($1, 'YOKYOK')`, [famB]), 'E_INVALID_HIVE_CODE');
  await as(U.burak, `select request_friend($1, $2)`, [famB, codeC.toLowerCase()]);
  await expectError(as(U.burak, `select request_friend($1, $2)`, [famB, codeC]), 'E_ALREADY_FRIENDS');
  assert((await notifs(S.deniz, 'friend_request')).length === 1, 'ebeveynlere istek bildirimi');
  const pending = await val(as(S.cem, `select social_overview($1)`, [famC]));
  assert(pending.friends.length === 1 && pending.friends[0].incoming && pending.friends[0].score === null, 'onaydan önce puan görünmez');
  assert((await val(as(S.kid, `select social_overview($1)`, [famC]))).friends.length === 0, 'çocuk bekleyen isteği görmez');
  link = pending.friends[0].linkId;
  await expectError(as(U.burak, `select respond_friend($1, true)`, [link]), 'E_NOT_ALLOWED');
  await expectError(as(S.kid, `select respond_friend($1, true)`, [link]), 'E_NOT_ALLOWED');
  await as(S.cem, `select respond_friend($1, true)`, [link]);
  const seen = await val(as(U.burak, `select social_overview($1)`, [famB]));
  assert(seen.friends[0].alias === 'Çalışkan Arılar' && typeof seen.friends[0].score === 'number', JSON.stringify(seen));
  const text = JSON.stringify(seen);
  assert(!['"Cem"', '"Deniz"', '"Su"', '"Efe"', 'Kaya Evi'].some((n) => text.includes(n)), `kişi / kovan adı sızmamalı: ${text}`);
  assert((await as(U.burak, `select id from family_members where family_id = $1`, [famC])).rows.length === 0, 'dost üyeleri göremez');
  assert((await as(U.burak, `select id from task_assignments where family_id = $1`, [famC])).rows.length === 0, 'dost görevleri göremez');
});

await test('Tebrik: yalnızca hazır tepkiler, haftada bir kez, yalnızca dostlara', async () => {
  await as(U.burak, `select send_cheer($1, $2, 'bravo')`, [famB, famC]);
  await as(U.burak, `select send_cheer($1, $2, 'bravo')`, [famB, famC]);
  assert((await notifs(S.cem, 'hive_cheer')).length === 1, 'tek bildirim');
  const o = await val(as(S.cem, `select social_overview($1)`, [famC]));
  assert(o.cheers.bravo === 1, JSON.stringify(o.cheers));
  await expectError(as(U.burak, `select send_cheer($1, $2, 'hakaret')`, [famB, famC]), 'check constraint');
  await expectError(as(U.burak, `select send_cheer($1, $2, 'bravo')`, [famB, famA]), 'E_NOT_ALLOWED');
  await expectError(as(S.kid, `select send_cheer($1, $2, 'heart')`, [famC, famB]), 'E_NOT_PARENT');
});

await test('Birlikte hedef: ortak hedefte yalnızca doğrulanmış görevler sayılır', async () => {
  const solo = await val(as(S.cem, `select create_challenge($1, 'kitchen', 10, 7, '{}')`, [famC]));
  const shared = await val(as(S.cem, `select create_challenge($1, 'teamwork', 20, 7, array[$2]::uuid[])`, [famC, famB]));
  assert((await notifs(U.burak, 'challenge_invite')).length === 1, 'davet bildirimi');
  await as(U.burak, `select respond_challenge($1, $2, true)`, [shared, famB]);
  await finish(efe);
  await finish(efe, { photo: false });
  const list = await val(as(S.cem, `select list_challenges($1)`, [famC]));
  const s1 = list.find((c) => c.id === solo);
  const s2 = list.find((c) => c.id === shared);
  assert(!s1.shared && s1.progress === 2, `tek ailede tüm onaylar: ${JSON.stringify(s1)}`);
  assert(s2.shared && s2.progress === 1 && s2.ours === 1 && s2.partners[0] === 'Demir Peteği', JSON.stringify(s2));
  await expectError(as(S.kid, `select create_challenge($1, 'green', 10, 7, '{}')`, [famC]), 'E_NOT_PARENT');
  await expectError(as(S.cem, `select create_challenge($1, 'serbest metin', 10, 7, '{}')`, [famC]), 'check constraint');
  await expectError(as(S.cem, `select create_challenge($1, 'green', 10, 7, array[$2]::uuid[])`, [famC, famA]), 'E_NOT_ALLOWED');
  await as(S.cem, `select create_challenge($1, 'green', 10, 7, '{}')`, [famC]);
  await expectError(as(S.cem, `select create_challenge($1, 'weekend', 10, 7, '{}')`, [famC]), 'E_LIMIT_CHALLENGES');
  await as(S.cem, `select respond_challenge($1, $2, false)`, [solo, famC]);
  await expectError(as(S.cem, `select * from challenges`), 'permission denied');
});

await test('Etkinlik: hedefe ulaşınca aile ödülü bir kez verilir', async () => {
  await admin(`insert into social_events (id, starts_on, ends_on, target) values ('test_event', current_date - 3, current_date + 3, 1)`);
  await finish(su);
  await finish(efe);
  const events = await val(as(S.kid, `select list_events($1)`, [famC]));
  const e = events.find((x) => x.id === 'test_event');
  assert(e.active && e.earned && e.progress >= 2, JSON.stringify(e));
  assert((await val(admin(`select count(*)::int from family_awards where family_id = $1 and event_id = 'test_event'`, [famC]))) === 1, 'tek ödül');
  assert((await notifs(S.deniz, 'event_completed')).filter((n) => n.params.event === 'test_event').length === 1, 'tek bildirim');
});

await test('Lig: ilk 10 + kendi sıran; yalnızca takma ad ve puan', async () => {
  for (let i = 1; i <= 12; i++) {
    const fid = await val(admin(`insert into families (name, owner_id, league_alias, visibility, social_consent_at) values ($1, $2, $3, 'league', now()) returning id`, [`Gizli ${i}`, S.cem, `Petek ${i}`]));
    await admin(`insert into family_week_scores (family_id, week_start, score, done, ranked) values ($1, private.week_start($1), $2, 9, true)`, [fid, 101 - i]);
  }
  const l = await val(as(S.kid, `select league_table($1)`, [famC]));
  assert(l.top.length === 10 && l.total === 13, JSON.stringify(l));
  assert(l.top[0].alias === 'Petek 1' && l.me && l.me.alias === 'Çalışkan Arılar' && l.me.position > 10, JSON.stringify(l));
  assert(Object.keys(l.top[0]).sort().join() === 'alias,me,position,score', 'başka alan sızmamalı');
  assert(!JSON.stringify(l).includes('Gizli'), 'gerçek kovan adı görünmemeli');
  await expectError(as(U.burak, `select league_table($1)`, [famB]), 'E_SOCIAL_OFF');
  await expectError(as(S.cem, `select * from family_week_scores`), 'permission denied');
  await expectError(as(S.cem, `select refresh_social_scores()`), 'permission denied');
  await admin(`select refresh_social_scores()`);
});

await test('Takma ad bildirme: yalnızca ebeveyn bildirir, aynı kişiyi iki kez saymaz, raporu kimse göremez', async () => {
  await as(S.cem, `select report_alias($1, 'petek 3', 'inappropriate')`, [famC]);
  await as(S.cem, `select report_alias($1, 'Petek 3', 'spam')`, [famC]);
  assert((await val(admin(`select count(*)::int from social_reports where reported_alias = 'Petek 3'`))) === 1, 'tek rapor sayılmalı');
  await expectError(as(S.kid, `select report_alias($1, 'Petek 4', 'spam')`, [famC]), 'E_NOT_PARENT');
  await expectError(as(S.cem, `select report_alias($1, 'Yok Böyle Biri', 'spam')`, [famC]), 'E_NOT_FOUND');
  await expectError(as(S.cem, `select report_alias($1, 'Çalışkan Arılar', 'spam')`, [famC]), 'E_NOT_ALLOWED');
  await expectError(as(S.cem, `select report_alias($1, 'Petek 5', 'kufur')`, [famC]), 'check constraint');
  let visible = 0;
  try { visible = (await as(S.cem, `select * from social_reports`)).rows.length; } catch { visible = 0; }
  assert(visible === 0, 'kullanıcı raporları göremez');
});

await test('Sosyal alanı kapatmak: dostluk, kod, takma ad ve lig kaydı silinir', async () => {
  await expectError(as(S.kid, `select disable_social($1)`, [famC]), 'E_NOT_PARENT');
  await as(S.cem, `select disable_social($1)`, [famC]);
  const o = await val(as(S.cem, `select social_overview($1)`, [famC]));
  assert(!o.enabled && o.alias === null && o.friends.length === 0, JSON.stringify(o));
  assert((await val(as(U.burak, `select social_overview($1)`, [famB]))).friends.length === 0, 'karşı taraftan da kalkmalı');
  assert((await val(admin(`select count(*)::int from family_week_scores where family_id = $1`, [famC]))) === 0, 'lig kaydı silinmeli');
  await expectError(as(U.burak, `select request_friend($1, $2)`, [famB, codeC]), 'E_INVALID_HIVE_CODE');
});

// --- Deneme (sandbox) aileleri: üretim, yalıtım, bağımsız doğrulama, temizlik ---------------
await test('Deneme aileleri: kullanıcılar üretemez, silemez, doğrulayamaz', async () => {
  await expectError(as(S.cem, `select seed_sandbox('deneme-sifresi-123')`), 'permission denied');
  await expectError(as(S.cem, `select purge_sandbox()`), 'permission denied');
  await expectError(as(S.cem, `select check_sandbox()`), 'permission denied');
  await expectError(as(S.cem, `update families set sandbox = true where id = $1`, [famC]), 'permission denied');
});

let sandboxSummary;
await test('Deneme aileleri: 10 aile, 2–5 kişi, 1–4 haftalık geçmişle üretilir', async () => {
  await expectError(admin(`select seed_sandbox('kisa')`), 'E_BAD_PASSWORD');
  sandboxSummary = await val(admin(`select seed_sandbox('deneme-sifresi-123')`));
  assert(sandboxSummary.length === 10, `10 aile bekleniyordu: ${sandboxSummary.length}`);
  const sizes = sandboxSummary.map((f) => Number(f.members));
  assert(Math.min(...sizes) === 2 && Math.max(...sizes) === 5, `aile büyüklükleri 2–5: ${sizes}`);
  assert(sandboxSummary.every((f) => Number(f.approved) > 0), 'her ailenin onaylanmış görevi olmalı');
  await expectError(admin(`select seed_sandbox('deneme-sifresi-123')`), 'E_SANDBOX_EXISTS');
});

await test('Deneme aileleri: bağımsız yeniden hesaplama her sayıyla birebir uyuşur', async () => {
  const r = await val(admin(`select check_sandbox()`));
  assert(r.families === 10 && r.checks > 200, `yeterli kontrol yapılmalı: ${JSON.stringify({ f: r.families, c: r.checks })}`);
  assert(r.failures.length === 0, `uyuşmayanlar: ${JSON.stringify(r.failures.slice(0, 5))}`);
});

await test('Deneme aileleri: gerçek, sahte onaya benzer durumlar içerir (doğrulanmayan görevler var)', async () => {
  const reasons = (await admin(`select verify_reason, count(*)::int n from task_assignments a join families f on f.id = a.family_id
    where f.sandbox and a.status = 'approved' group by 1`)).rows;
  const by = Object.fromEntries(reasons.map((x) => [x.verify_reason ?? 'ok', x.n]));
  assert(by.ok > 0 && by.no_photo > 0 && by.self_approved > 0, JSON.stringify(by));
  const sandboxLeague = await one(admin(`select count(*)::int n from family_week_scores s join families f on f.id = s.family_id where f.sandbox and s.ranked`));
  assert(sandboxLeague.n >= 5, `ligde yeterli demo aile olmalı: ${sandboxLeague.n}`);
});

await test('Yalıtım: gerçek kovan demo aileleri ligde, dost kodunda ve takma adda görmez', async () => {
  await as(S.cem, `select save_social($1, 'Güneş Kovanı', true, true)`, [famC]); // demo adıyla aynı ad gerçek dünyada serbest
  const l = await val(as(S.cem, `select league_table($1)`, [famC]));
  const sandboxAliases = (await admin(`select league_alias from families where sandbox`)).rows.map((x) => x.league_alias);
  assert(!l.top.some((x) => sandboxAliases.includes(x.alias) && !x.me), `gerçek lig demo aile içermemeli: ${JSON.stringify(l.top)}`);
  const demoCode = await val(admin(`select hive_code from families where sandbox order by created_at limit 1`));
  await expectError(as(S.cem, `select request_friend($1, $2)`, [famC, demoCode]), 'E_INVALID_HIVE_CODE');
});

await test('Yalıtım: demo kovanın ligi yalnızca demo aileleri içerir', async () => {
  const owner = await one(admin(`select m.user_id, f.id from families f join family_members m on m.family_id = f.id and m.role = 'owner'
    where f.sandbox and f.visibility = 'league' order by f.created_at limit 1`));
  const l = await val(as(owner.user_id, `select league_table($1)`, [owner.id]));
  const real = (await admin(`select league_alias from families where not sandbox and social_consent_at is not null`)).rows.map((x) => x.league_alias);
  assert(l.top.length > 0 && l.top.length <= 10, `ilk 10: ${l.top.length}`);
  assert(!l.top.some((x) => real.includes(x.alias) && !sandboxSummary.some((s) => s.alias === x.alias)), 'demo lig gerçek aile içermemeli');
  const demoMembers = (await as(owner.user_id, `select family_id from family_members`)).rows;
  assert(demoMembers.every((x) => x.family_id === owner.id), 'demo ebeveyn yalnızca kendi kovanını görür');
});

await test('Temizlik: tüm demo aileler, hesaplar ve kayıtlar silinir; defter kuralı geri gelir', async () => {
  const n = await val(admin(`select purge_sandbox()`));
  assert(n === 10, `10 aile silinmeli: ${n}`);
  assert((await val(admin(`select count(*)::int from families where sandbox`))) === 0, 'demo aile kalmamalı');
  assert((await val(admin(`select count(*)::int from auth.users where email like '%.homeaner.test'`))) === 0, 'demo hesap kalmamalı');
  const any = await val(admin(`select id from ledger_entries limit 1`));
  await expectError(admin(`update ledger_entries set bal_delta = 1 where id = $1`, [any]), 'değiştirilemez');
});

// --- Büyükler için: Adil Paylaşım, Aile Hayali, Evin Sağlığı, İyilik Kovanı, Beceri Yolu ---------
const cemMember = () => val(as(S.cem, `select private.my_member_id($1)`, [famC]));
const denizMember = () => val(as(S.deniz, `select private.my_member_id($1)`, [famC]));

await test('Adil Paylaşım: yetişkin görünmeyen iş yazar; çocuk yazamaz; başka aile yazamaz', async () => {
  const cem = await cemMember();
  await as(S.cem, `select log_invisible($1, 'appointments', 30)`, [cem]);
  await as(S.cem, `select log_invisible($1, 'planning', 45)`, [cem]);
  await as(S.deniz, `select log_invisible($1, 'shopping_list', 15)`, [await denizMember()]);
  await expectError(as(S.kid, `select log_invisible($1, 'planning', 15)`, [su]), 'E_ADULTS_ONLY');
  await expectError(as(S.cem, `select log_invisible($1, 'planning', 15)`, [su]), 'E_ADULTS_ONLY');
  await expectError(as(U.burak, `select log_invisible($1, 'planning', 15)`, [cem]), 'E_NOT_ALLOWED');
  await expectError(as(S.cem, `select log_invisible($1, 'planning', 2)`, [cem]), 'E_BAD_AMOUNT');
  await expectError(as(S.cem, `select log_invisible($1, 'hack', 15)`, [cem]), 'check constraint');
  await expectError(as(S.cem, `insert into invisible_work (family_id, member_id, kind, minutes) values ($1, $2, 'planning', 600)`, [famC, cem]), 'permission denied');
});

await test('Adil Paylaşım: karne görev (15 dk) + görünmeyen işi toplar, paylar 100 eder', async () => {
  const r = await val(as(S.cem, `select fair_share($1)`, [famC]));
  const cem = r.members.find((m) => m.memberId === cemMember && false) ?? r.members.find((m) => m.invisibleMinutes === 75);
  assert(cem && cem.kinds.appointments === 30 && cem.kinds.planning === 45, JSON.stringify(r.members));
  const sum = r.members.reduce((a, m) => a + m.taskMinutes + m.invisibleMinutes, 0);
  assert(sum === r.totalMinutes, `toplam tutarlı olmalı: ${sum} / ${r.totalMinutes}`);
  const shares = r.members.reduce((a, m) => a + m.share, 0);
  assert(Math.abs(shares - 100) <= r.members.length, `paylar ~100: ${shares}`);
  assert(r.members.every((m) => m.taskMinutes === m.tasks * 15), 'görev başı 15 dk');
  await expectError(as(U.burak, `select fair_share($1)`, [famC]), 'E_NOT_ALLOWED');
  assert((await val(as(S.kid, `select fair_share($1)`, [famC]))).members.length >= 4, 'çocuk karneyi görebilir');
});

await test('Adil Paylaşım: geri alma 24 saat içinde, haftalık toplantı yalnızca ebeveyn', async () => {
  const cem = await cemMember();
  const id = await val(as(S.cem, `select log_invisible($1, 'other', 10)`, [cem]));
  await expectError(as(S.deniz, `select undo_invisible($1)`, [id]), 'E_NOT_ALLOWED');
  await as(S.cem, `select undo_invisible($1)`, [id]);
  await expectError(as(S.kid, `select mark_meeting($1)`, [famC]), 'E_NOT_PARENT');
  await as(S.cem, `select mark_meeting($1)`, [famC]);
  assert((await val(as(S.cem, `select fair_share($1)`, [famC]))).meetingDone === true, 'toplantı işaretlenmeli');
});

let dreamId;
await test('Aile Hayali: ebeveyn kurar, herkes kendi kavanozundan katkı verir, hedefe ulaşınca herkese haber', async () => {
  await expectError(as(S.kid, `select create_dream($1, 'Tatil', 'heart', 100)`, [famC]), 'E_NOT_PARENT');
  dreamId = await val(as(S.cem, `select create_dream($1, 'Piknik', 'heart', 30)`, [famC]));
  await as(S.cem, `select give_bonus($1, 25, null)`, [su]);
  const before = await val(admin(`select private.member_balance($1)`, [su]));
  await as(S.kid, `select contribute_dream($1, $2, 20)`, [dreamId, su]);
  assert((await val(admin(`select private.member_balance($1)`, [su]))) === before - 20, 'bal kavanozdan düşmeli');
  await expectError(as(S.kid, `select contribute_dream($1, $2, 100000)`, [dreamId, su]), 'E_BAD_AMOUNT');
  await expectError(as(S.kid, `select contribute_dream($1, $2, 9999)`, [dreamId, su]), 'E_NOT_ENOUGH_BAL');
  await expectError(as(U.burak, `select contribute_dream($1, $2, 1)`, [dreamId, su]), 'E_NOT_ALLOWED');
  const st = await val(as(S.kid, `select dream_status($1)`, [famC]));
  assert(st.progress === 20 && st.contributors[0].bal === 20 && !st.reachedAt, JSON.stringify(st));
  await as(S.cem, `select give_bonus($1, 15, null)`, [efe]);
  await as(S.cem, `select contribute_dream($1, $2, 10)`, [dreamId, efe]);
  const done = await val(as(S.cem, `select dream_status($1)`, [famC]));
  assert(done.progress === 30 && done.reachedAt, 'hedefe ulaşmalı');
  assert((await notifs(S.kid, 'dream_reached')).length === 1 && (await notifs(S.deniz, 'dream_reached')).length === 1, 'herkese haber');
  await expectError(as(S.cem, `select contribute_dream($1, $2, 1)`, [dreamId, efe]), 'E_WRONG_STATE');
  assert((await val(admin(`select count(*)::int from ledger_entries where ref_id = $1 and kind = 'dream_contribution'`, [dreamId]))) === 2, 'deftere yazılmalı');
});

await test('Evin Sağlığı: ebeveyn ekler, yetişkin "yapıldı" der, sonraki tarih kayar, 3 gün kala bir kez hatırlatılır', async () => {
  await expectError(as(S.kid, `select add_home_care($1, 'Kombi', 'tools', 365, current_date)`, [famC]), 'E_NOT_PARENT');
  const h = await val(as(S.cem, `select add_home_care($1, 'Kombi bakımı', 'tools', 365, current_date + 2)`, [famC]));
  assert((await val(admin(`select home_care_reminders()`))) >= 1, 'hatırlatma gitmeli');
  assert((await val(admin(`select home_care_reminders()`))) === 0, 'ikinci kez gitmemeli');
  assert((await notifs(S.deniz, 'home_care_due')).length === 1, 'ebeveyne bildirim');
  await expectError(as(S.kid, `select done_home_care($1)`, [h]), 'E_ADULTS_ONLY');
  const next = await val(as(S.deniz, `select done_home_care($1)`, [h]));
  const row = await one(admin(`select last_done_on, next_due_on, reminded_for from home_care where id = $1`, [h]));
  assert(String(next) === String(row.next_due_on) && row.reminded_for === null, JSON.stringify(row));
  await expectError(as(U.burak, `select done_home_care($1)`, [h]), 'E_NOT_ALLOWED');
  await expectError(as(S.cem, `select * from home_care_reminders()`), 'permission denied');
  await as(S.cem, `select remove_home_care($1)`, [h]);
});

await test('İyilik Kovanı: herkes (çocuk dahil) iyilik yazar; aile toplamı; günlük sınır; ortak iyilik hedefi', async () => {
  await as(S.kid, `select log_kindness($1, 'recycle')`, [su]);
  await as(S.cem, `select log_kindness($1, 'donate')`, [await cemMember()]);
  await expectError(as(S.kid, `select log_kindness($1, 'kotu')`, [su]), 'check constraint');
  await expectError(as(U.burak, `select log_kindness($1, 'recycle')`, [su]), 'E_NOT_ALLOWED');
  for (let i = 0; i < 9; i++) await as(S.kid, `select log_kindness($1, 'nature')`, [su]);
  await expectError(as(S.kid, `select log_kindness($1, 'nature')`, [su]), 'E_LIMIT_DAILY');
  const s = await val(as(S.kid, `select kindness_summary($1)`, [famC]));
  assert(s.month === 11 && s.kinds.nature === 9 && s.recent.length === 11, JSON.stringify({ m: s.month, k: s.kinds }));
  const c = await val(as(S.cem, `select create_challenge($1, 'kindness', 10, 7, '{}')`, [famC]).catch(async () => {
    // Önceki testlerden kalan hedefler sınırı doldurmuş olabilir
    await admin(`delete from challenges where creator_id = $1`, [famC]);
    return as(S.cem, `select create_challenge($1, 'kindness', 10, 7, '{}')`, [famC]);
  }));
  await as(S.kid, `select 1`);
  await admin(`update challenges set starts_at = now() - interval '1 hour' where id = $1`, [c]);
  const list = await val(as(S.cem, `select list_challenges($1)`, [famC]));
  const k = list.find((x) => x.id === c);
  assert(k && k.progress === 11, `iyilikler hedefe sayılmalı: ${JSON.stringify(k)}`);
});

await test('Beceri Yolu: çocuk "öğreniyorum" der; "öğrendi"yi yalnızca ebeveyn işaretler ve çocuğa haber gider', async () => {
  await as(S.kid, `select set_skill($1, 'make_bed', 'learning')`, [su]);
  await expectError(as(S.kid, `select set_skill($1, 'make_bed', 'mastered')`, [su]), 'E_NOT_PARENT');
  await as(S.cem, `select set_skill($1, 'make_bed', 'mastered')`, [su]);
  assert((await notifs(S.kid, 'skill_mastered')).length === 1, 'çocuğa haber');
  await as(S.cem, `select set_skill($1, 'make_bed', 'mastered')`, [su]);
  assert((await notifs(S.kid, 'skill_mastered')).length === 1, 'aynı beceri iki kez haber vermez');
  await expectError(as(S.kid, `select set_skill($1, 'make_bed', null)`, [su]), 'E_NOT_PARENT');
  await expectError(as(S.cem, `select set_skill($1, 'fly', 'learning')`, [su]), 'check constraint');
  await expectError(as(U.burak, `select set_skill($1, 'make_bed', 'learning')`, [su]), 'E_NOT_ALLOWED');
  assert((await as(U.burak, `select * from member_skills`)).rows.length === 0, 'başka aile göremez');
  assert((await as(S.kid, `select * from member_skills where member_id = $1`, [su])).rows.length === 1, 'çocuk kendi becerisini görür');
});

await test('Demo aileler: aile özellikleri verisiyle üretilir ve doğrulama yine kusursuz', async () => {
  await admin(`select seed_sandbox('deneme-sifresi-123')`);
  assert((await val(admin(`select seed_sandbox_family_life()`))) === 10, '10 aile doldurulmalı');
  assert((await val(admin(`select seed_sandbox_family_life()`))) === 0, 'ikinci kez çalışınca tekrar eklememeli');
  const counts = await one(admin(`select (select count(*)::int from family_dreams d join families f on f.id = d.family_id where f.sandbox) dreams,
    (select count(*)::int from home_care h join families f on f.id = h.family_id where f.sandbox) care,
    (select count(*)::int from member_skills s join families f on f.id = s.family_id where f.sandbox) skills,
    (select count(*)::int from invisible_work w join families f on f.id = w.family_id where f.sandbox) invisible`));
  assert(counts.dreams === 10 && counts.care === 40 && counts.skills > 20 && counts.invisible > 50, JSON.stringify(counts));
  const r = await val(admin(`select check_sandbox()`));
  assert(r.failures.length === 0, JSON.stringify(r.failures.slice(0, 3)));
  // 7 gün sonra fotoğraflar silinir; doğrulanmış görevler doğrulanmış kalır
  await admin(`update submissions s set photo_path = null from families f where f.id = s.family_id and f.sandbox`);
  const later = await val(admin(`select check_sandbox()`));
  assert(later.failures.length === 0, JSON.stringify(later.failures.slice(0, 3)));
  await admin(`select purge_sandbox()`);
  assert((await val(admin(`select count(*)::int from family_dreams d join families f on f.id = d.family_id where f.sandbox`))) === 0, 'temizlenmeli');
});


// --- Hesabı silme (App Store zorunluluğu) ----------------------------------------------------
const D = {
  sole: '00000000-0000-0000-0000-0000000000e1',
  dev: '00000000-0000-0000-0000-0000000000e2',
  p1: '00000000-0000-0000-0000-0000000000e3',
  p2: '00000000-0000-0000-0000-0000000000e4',
};
for (const [n, id] of Object.entries(D)) {
  await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)', [id, `${n}@test.local`, n === 'dev' ? '{"kind":"child_device"}' : '{}']);
}

await test('Hesap silme: tek ebeveyn silince kovan, defter, fotoğraf ve çocuk cihaz hesabı gider; başka kovana dokunulmaz', async () => {
  const fam = await val(as(D.sole, `select create_family('Silinecek Kovan', 'Sena')`));
  const kid = await val(admin(`insert into family_members (family_id, user_id, display_name, role) values ($1, $2, 'Can', 'child') returning id`, [fam, D.dev]));
  await as(D.sole, `select give_bonus($1, 25, 'deneme')`, [kid]);
  await admin(`insert into storage.objects (bucket_id, name) values ('proofs', $1)`, [`${fam}/x/y.jpg`]);
  const pre = await val(as(D.sole, `select my_deletion_preview()`));
  assert(pre.sole_families === 1 && pre.families === 1, 'önizleme: tek ebeveyn');
  await expectError(as(U.ayse, `select delete_account_data($1)`, [D.sole]), 'permission denied');
  const r = await val(admin(`select delete_account_data($1)`, [D.sole]));
  assert(r.families_deleted.length === 1 && r.families_deleted[0] === fam, 'kovan silinmeli');
  assert(r.child_users.length === 1 && r.child_users[0] === D.dev, 'çocuk cihaz hesabı silinecekler arasında olmalı');
  assert(r.proof_paths.length === 1, 'fotoğraf yolu dönmeli');
  assert((await val(admin(`select count(*)::int from families where id = $1`, [fam]))) === 0, 'kovan kalmamalı');
  assert((await val(admin(`select count(*)::int from ledger_entries where family_id = $1`, [fam]))) === 0, 'defter kayıtları kalmamalı');
  assert((await val(admin(`select count(*)::int from families where id = $1`, [famB]))) === 1, 'başka kovana dokunulmamalı');
  await expectError(admin(`delete from ledger_entries where family_id = $1`, [famA]));
});

await test('Hesap silme: başka ebeveyn varsa kovan sürer, ayrılan anonimleşir, sahiplik devredilir, geçmiş korunur', async () => {
  const fam = await val(as(D.p1, `select create_family('Ortak Kovan', 'Pınar')`));
  await admin(`insert into entitlements (family_id, status) values ($1, 'active')`, [fam]);
  await as(D.p2, `select join_family($1, 'Pelin')`, [await val(as(D.p1, `select create_invite($1, 'parent')`, [fam]))]);
  const kid = await val(as(D.p1, `select add_member($1, 'Kıvanç', 'child', 2018, '#FFC531')`, [fam]));
  await as(D.p1, `select give_bonus($1, 10, 'x')`, [kid]);
  assert((await val(as(D.p1, `select my_deletion_preview()`))).sole_families === 0, 'önizleme: tek ebeveyn değil');
  const r = await val(admin(`select delete_account_data($1)`, [D.p1]));
  assert(r.families_kept.length === 1 && r.families_deleted.length === 0, 'kovan kalmalı');
  assert((await one(admin(`select owner_id from families where id = $1`, [fam]))).owner_id === D.p2, 'sahiplik Pelin devralmalı');
  assert((await val(admin(`select role::text from family_members where family_id = $1 and user_id = $2`, [fam, D.p2]))) === 'owner', 'Pelin sahip olmalı');
  const left = await one(admin(`select display_name, user_id, archived_at from family_members where family_id = $1 and display_name = 'Eski üye'`, [fam]));
  assert(left && left.user_id === null && left.archived_at, 'ayrılan kişi anonimleşmeli');
  assert((await val(admin(`select count(*)::int from ledger_entries where family_id = $1`, [fam]))) === 1, 'geçmiş defter korunmalı');
  const r2 = await val(admin(`select delete_account_data($1)`, [D.p2]));
  assert(r2.families_deleted.length === 1, 'son ebeveyn de silince kovan gitmeli');
});

// --- Rapor ----------------------------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : `\n    → ${r.err}`}`);
console.log(`\n${results.length - failed.length}/${results.length} test geçti`);
await db.close();
process.exit(failed.length ? 1 : 0);
