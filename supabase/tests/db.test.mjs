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
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;

create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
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
    'ebeveyn',
  );
});

await test('İzolasyon: Burak başka kovana davet kodu üretemez', async () => {
  await expectError(as(U.burak, `select create_invite($1, 'parent')`, [famA]), 'ebeveyn');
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
  await expectError(as(U.burak, `select claim_assignment($1, $2)`, [t, burakMember]), 'yetkin yok');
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
  await expectError(as(U.ayse, `select submit_proof($1, $2, null)`, [taskAli, `${famB}/${taskAli}/x.jpg`]), 'kovana ait değil');
});

let submissionId;
await test('Çocuk modu: ebeveyn, Ali adına kanıt gönderir', async () => {
  submissionId = await val(as(U.ayse, `select submit_proof($1, $2, null)`, [taskAli, `${famA}/${taskAli}/1.jpg`]));
  const a = await one(admin(`select status from task_assignments where id = $1`, [taskAli]));
  assert(a.status === 'submitted', 'submitted olmalı');
});

await test('Onay: Burak başka ailenin görevini onaylayamaz', async () => {
  await expectError(as(U.burak, `select decide_assignment($1, true, null)`, [taskAli]), 'ebeveyn');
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

// --- Rapor ----------------------------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : `\n    → ${r.err}`}`);
console.log(`\n${results.length - failed.length}/${results.length} test geçti`);
await db.close();
process.exit(failed.length ? 1 : 0);
