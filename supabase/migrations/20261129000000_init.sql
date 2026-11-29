-- Her Yer Her Yerde — ilk şema
-- İlkeler:
--   * Her satır bir kovana (family_id) bağlıdır; RLS sadece o kovanın üyelerine gösterir.
--   * Görev durumu ve bal hareketleri istemciden doğrudan yazılmaz; aşağıdaki security definer
--     fonksiyonlarından geçer. Böylece "kendine bal yazma" gibi hileler veritabanı seviyesinde engellenir.
--   * ledger_entries değiştirilemez bir defterdir: güncelleme ve silme yoktur, düzeltme ters kayıtla yapılır.
--   * Gerçek para tutulmaz; money alanları ebeveynin elle girdiği kayıtlardır.

create extension if not exists pgcrypto;

-- ============================================================ Tipler
create type public.member_role as enum ('owner', 'parent', 'teen', 'child', 'helper');
create type public.assignment_status as enum ('open', 'assigned', 'in_progress', 'submitted', 'approved', 'expired', 'penalized', 'forgiven', 'unclaimed');
create type public.ledger_kind as enum ('task_reward', 'task_penalty', 'reward_redeem', 'deposit', 'bonus', 'adjustment');

-- ============================================================ Tablolar
create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  owner_id uuid not null references auth.users (id) on delete cascade,
  currency text not null default 'TRY',
  bal_rate numeric(10, 2) not null default 1 check (bal_rate >= 0),
  penalties_enabled boolean not null default true, -- karar: ceza varsayılan açık, ebeveyn kapatabilir
  visibility text not null default 'private' check (visibility in ('private', 'league')),
  league_alias text,
  created_at timestamptz not null default now()
);

-- Kovandaki her kişi. Çocuklarda user_id boş olabilir (ebeveynin cihazında "çocuk modu").
create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 40),
  role public.member_role not null,
  birth_year int check (birth_year between 1900 and 2100),
  avatar_color text not null default '#FFC531',
  pin_hash text,
  created_at timestamptz not null default now(),
  unique (family_id, user_id)
);
create index on public.family_members (user_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  code text not null unique,
  role public.member_role not null default 'parent' check (role in ('parent', 'teen', 'helper')),
  created_by uuid not null references public.family_members (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);

create table public.task_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  icon text not null,
  min_age int not null default 3,
  default_bal int not null default 5,
  proof_required boolean not null default true,
  locale text not null default 'tr'
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text,
  icon text not null default 'task', -- src/components/icons.tsx anahtarları
  bal_value int not null default 5 check (bal_value between 0 and 1000),
  penalty_value int not null default 0 check (penalty_value between 0 and 1000),
  proof_required boolean not null default true,
  recurrence_rule text, -- RFC 5545 RRULE, ör. FREQ=WEEKLY;BYDAY=MO,WE
  created_by uuid references public.family_members (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.task_assignments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  assignee_id uuid references public.family_members (id) on delete cascade, -- null = ortada, kim isterse üstlenir
  due_at timestamptz not null,
  status public.assignment_status not null default 'assigned',
  check ((status = 'open') = (assignee_id is null) or status = 'unclaimed'),
  parent_note text,
  decided_by uuid references public.family_members (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.task_assignments (family_id, due_at);
create index on public.task_assignments (status, due_at);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.task_assignments (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  photo_path text,
  before_photo_path text,
  note text,
  submitted_by uuid references public.family_members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.submissions (assignment_id);

create table public.ai_checks (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  model text not null,
  verdict text not null check (verdict in ('done', 'partial', 'not_done', 'unclear')),
  confidence int not null check (confidence between 0 and 100),
  explanation text not null,
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  created_at timestamptz not null default now()
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  kind public.ledger_kind not null,
  bal_delta int not null,
  money_delta numeric(12, 2) not null default 0,
  ref_type text,
  ref_id uuid,
  note text,
  created_by uuid references public.family_members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.ledger_entries (family_id, created_at desc);
create index on public.ledger_entries (member_id);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null,
  icon text not null default 'gift-outline',
  cost_bal int not null check (cost_bal > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  reward_id uuid not null references public.rewards (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  title text not null,
  target_bal int not null check (target_bal > 0),
  image_path text,
  created_at timestamptz not null default now()
);

-- RevenueCat webhook'u yazar (service role). Abonelik kovan seviyesindedir: appUserID = family_id.
create table public.entitlements (
  family_id uuid not null references public.families (id) on delete cascade,
  product text not null default 'aile_plus',
  status text not null check (status in ('active', 'expired', 'billing_issue')),
  expires_at timestamptz,
  will_renew boolean not null default true,
  is_trial boolean not null default false, -- deneme süresinde AI hakkı daha sınırlı
  source text not null default 'revenuecat',
  updated_at timestamptz not null default now(),
  primary key (family_id, product)
);

create table public.ai_usage (
  family_id uuid not null references public.families (id) on delete cascade,
  month date not null,
  photo_checks int not null default 0,
  messages int not null default 0,
  cost_usd numeric(10, 5) not null default 0,
  primary key (family_id, month)
);

-- Ücretsiz kullanıcıların toplam günlük AI harcaması. Tavanı aşınca Vız ücretsizlere ertesi güne kadar ara verir.
-- Sadece service role yazar/okur (RLS açık, politika yok).
create table public.ai_daily (
  day date primary key,
  free_cost_usd numeric(10, 5) not null default 0
);

-- Ortadaki görevde "geç" diyen üyeler; kaydırma destesinde bir daha gösterilmez.
create table public.task_passes (
  assignment_id uuid not null references public.task_assignments (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (assignment_id, member_id)
);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);

-- Faz 3: Kovan Ligi. Sadece rumuz ve toplam puan, çocuk bilgisi yok.
create table public.league_entries (
  family_id uuid not null references public.families (id) on delete cascade,
  season text not null,
  alias text not null,
  region_code text,
  score int not null default 0,
  primary key (family_id, season)
);

-- ============================================================ Yardımcı fonksiyonlar
create or replace function public.is_member(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members where family_id = fid and user_id = auth.uid());
$$;

create or replace function public.is_parent(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from family_members
    where family_id = fid and user_id = auth.uid() and role in ('owner', 'parent')
  );
$$;

create or replace function public.my_member_id(fid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from family_members where family_id = fid and user_id = auth.uid() limit 1;
$$;

create or replace function public.has_family_plus(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from entitlements
    where family_id = fid and product = 'aile_plus' and status = 'active'
      and (expires_at is null or expires_at > now())
  );
$$;

-- Bakiye: defterdeki hareketlerin toplamı.
create view public.member_balances with (security_invoker = true) as
  select family_id, member_id, coalesce(sum(bal_delta), 0)::int as bal, coalesce(sum(money_delta), 0) as money
  from public.ledger_entries
  group by family_id, member_id;

-- Defter değiştirilemez.
create or replace function public.ledger_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'ledger_entries değiştirilemez; düzeltme için ters kayıt ekleyin';
end;
$$;
create trigger ledger_no_update before update or delete on public.ledger_entries
  for each row execute function public.ledger_immutable();

-- ============================================================ RLS
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.invites enable row level security;
alter table public.task_templates enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.ai_checks enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.rewards enable row level security;
alter table public.redemptions enable row level security;
alter table public.goals enable row level security;
alter table public.entitlements enable row level security;
alter table public.ai_usage enable row level security;
alter table public.push_tokens enable row level security;
alter table public.league_entries enable row level security;
alter table public.ai_daily enable row level security;
alter table public.task_passes enable row level security;

-- Okuma: kovan üyeleri
create policy "uyeler kovani gorur" on public.families for select using (public.is_member(id));
create policy "uyeler uyeleri gorur" on public.family_members for select using (public.is_member(family_id));
create policy "uyeler gorevleri gorur" on public.tasks for select using (public.is_member(family_id));
create policy "uyeler atamalari gorur" on public.task_assignments for select using (public.is_member(family_id));
create policy "uyeler kanitlari gorur" on public.submissions for select using (public.is_member(family_id));
create policy "uyeler ai notlarini gorur" on public.ai_checks for select using (public.is_member(family_id));
create policy "uyeler defteri gorur" on public.ledger_entries for select using (public.is_member(family_id));
create policy "uyeler odulleri gorur" on public.rewards for select using (public.is_member(family_id));
create policy "uyeler talepleri gorur" on public.redemptions for select using (public.is_member(family_id));
create policy "uyeler hedefleri gorur" on public.goals for select using (public.is_member(family_id));
create policy "uyeler aboneligi gorur" on public.entitlements for select using (public.is_member(family_id));
create policy "uyeler kullanimi gorur" on public.ai_usage for select using (public.is_member(family_id));
create policy "ebeveyn davetleri gorur" on public.invites for select using (public.is_parent(family_id));
create policy "herkes sablonlari gorur" on public.task_templates for select using (auth.role() = 'authenticated');
create policy "lig herkese acik" on public.league_entries for select using (auth.role() = 'authenticated');
create policy "uyeler gecmeleri gorur" on public.task_passes for select using (public.is_member(family_id));

-- Yazma: sadece ebeveynler, ve sadece durum/bal içermeyen alanlar
create policy "ebeveyn kovani gunceller" on public.families for update using (public.is_parent(id)) with check (public.is_parent(id));
-- Üye ekleme add_member() fonksiyonundan geçer (ücretsiz plan sınırı orada kontrol edilir).
create policy "ebeveyn uye gunceller" on public.family_members for update using (public.is_parent(family_id)) with check (public.is_parent(family_id));
create policy "ebeveyn gorev gunceller" on public.tasks for update using (public.is_parent(family_id)) with check (public.is_parent(family_id));
create policy "ebeveyn gorev siler" on public.tasks for delete using (public.is_parent(family_id));
create policy "ebeveyn odul yonetir" on public.rewards for all using (public.is_parent(family_id)) with check (public.is_parent(family_id));
create policy "uye hedef yonetir" on public.goals for all using (public.is_member(family_id)) with check (public.is_member(family_id));
create policy "kendi push tokeni" on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- task_assignments, submissions, ai_checks, ledger_entries, entitlements, ai_usage, ai_daily, task_passes için
-- istemci yazma politikası YOK: yazımlar aşağıdaki fonksiyonlar veya service role üzerinden.

-- ============================================================ Plan sınırları
-- Hata mesajları E_ ile başlayan kodlardır; uygulama bunları kullanıcının diline çevirir (src/i18n/strings.ts).
create or replace function public.free_member_limit() returns int language sql immutable as $$ select 2 $$;
create or replace function public.free_open_task_limit() returns int language sql immutable as $$ select 8 $$;

create or replace function public.assert_member_slot(fid uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not has_family_plus(fid) and (select count(*) from family_members where family_id = fid) >= free_member_limit() then
    raise exception 'E_LIMIT_MEMBERS';
  end if;
end;
$$;

create or replace function public.assert_task_slot(fid uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not has_family_plus(fid) and (
    select count(*) from task_assignments
    where family_id = fid and status in ('open', 'assigned', 'in_progress', 'submitted')
  ) >= free_open_task_limit() then
    raise exception 'E_LIMIT_TASKS';
  end if;
end;
$$;

-- ============================================================ İş akışı fonksiyonları
-- Telefonu olmayan çocuk, genç ya da yardımcıyı kovana ekler (e-posta gerekmez).
create or replace function public.add_member(p_family_id uuid, p_display_name text, p_role public.member_role, p_birth_year int, p_avatar_color text default '#FFC531')
returns uuid language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  if not is_parent(p_family_id) then raise exception 'Sadece ebeveynler üye ekleyebilir'; end if;
  if p_role not in ('child', 'teen', 'helper') then raise exception 'Bu rol davetle eklenir'; end if;
  perform assert_member_slot(p_family_id);
  insert into family_members (family_id, display_name, role, birth_year, avatar_color)
    values (p_family_id, p_display_name, p_role, p_birth_year, p_avatar_color) returning id into mid;
  return mid;
end;
$$;

create or replace function public.create_family(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın'; end if;
  insert into families (name, owner_id) values (p_name, auth.uid()) returning id into fid;
  insert into family_members (family_id, user_id, display_name, role) values (fid, auth.uid(), p_display_name, 'owner');
  return fid;
end;
$$;

create or replace function public.create_invite(p_family_id uuid, p_role public.member_role default 'parent')
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not is_parent(p_family_id) then raise exception 'Sadece ebeveynler davet oluşturabilir'; end if;
  v_code := 'BAL-' || lpad((floor(random() * 10000))::int::text, 4, '0');
  while exists (select 1 from invites where code = v_code) loop
    v_code := 'BAL-' || lpad((floor(random() * 10000))::int::text, 4, '0');
  end loop;
  insert into invites (family_id, code, role, created_by) values (p_family_id, v_code, p_role, my_member_id(p_family_id));
  return v_code;
end;
$$;

create or replace function public.join_family(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın'; end if;
  select * into inv from invites where code = upper(p_code) and used_at is null and expires_at > now() for update;
  if not found then raise exception 'Davet kodu geçersiz veya süresi dolmuş'; end if;
  perform assert_member_slot(inv.family_id);
  insert into family_members (family_id, user_id, display_name, role) values (inv.family_id, auth.uid(), p_display_name, inv.role);
  update invites set used_at = now() where id = inv.id;
  return inv.family_id;
end;
$$;

create or replace function public.create_task(
  p_family_id uuid, p_title text, p_description text, p_icon text, p_assignee_id uuid,
  p_due_at timestamptz, p_bal_value int, p_penalty_value int, p_proof_required boolean
) returns uuid language plpgsql security definer set search_path = public as $$
declare tid uuid; aid uuid;
begin
  if not is_parent(p_family_id) then raise exception 'Sadece ebeveynler görev atayabilir'; end if;
  -- p_assignee_id boşsa görev "ortaya" atılır: kim isterse üstlenir.
  if p_assignee_id is not null and not exists (select 1 from family_members where id = p_assignee_id and family_id = p_family_id) then
    raise exception 'Bu kişi kovanda değil';
  end if;
  perform assert_task_slot(p_family_id);
  insert into tasks (family_id, title, description, icon, bal_value, penalty_value, proof_required, created_by)
    values (p_family_id, p_title, p_description, coalesce(p_icon, 'task'), p_bal_value, p_penalty_value, p_proof_required, my_member_id(p_family_id))
    returning id into tid;
  insert into task_assignments (task_id, family_id, assignee_id, due_at, status)
    values (tid, p_family_id, p_assignee_id, p_due_at, case when p_assignee_id is null then 'open' else 'assigned' end::assignment_status)
    returning id into aid;
  return aid;
end;
$$;

-- Bir üye adına işlem yapabilir mi: üyenin kendi hesabı ya da (çocuk modu için) kovandaki bir ebeveyn.
create or replace function public.can_act_as(p_member_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from family_members m
    where m.id = p_member_id and (m.user_id = auth.uid() or is_parent(m.family_id))
  );
$$;

-- Görevi yapabilecek kişi: atanan kişinin kendi hesabı veya (çocuk modu için) kovandaki bir ebeveyn.
create or replace function public.can_act_on(a public.task_assignments)
returns boolean language sql stable security definer set search_path = public as $$
  select is_parent(a.family_id)
      or (a.assignee_id is not null and exists (select 1 from family_members where id = a.assignee_id and user_id = auth.uid()));
$$;

-- Ortadaki görevi üstlenme. Satır kilitlendiği için aynı anda kaydıran iki kişiden yalnızca ilki alır.
create or replace function public.claim_assignment(p_assignment_id uuid, p_member_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not can_act_as(p_member_id)
     or not exists (select 1 from family_members where id = p_member_id and family_id = a.family_id) then
    raise exception 'Bu görev üzerinde yetkin yok';
  end if;
  if a.status <> 'open' then raise exception 'E_ALREADY_CLAIMED'; end if;
  update task_assignments set assignee_id = p_member_id, status = 'assigned' where id = a.id;
end;
$$;

-- Ortadaki görevi "geç": o üyenin destesinde bir daha görünmez.
create or replace function public.pass_assignment(p_assignment_id uuid, p_member_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id;
  if not found or not can_act_as(p_member_id)
     or not exists (select 1 from family_members where id = p_member_id and family_id = a.family_id) then
    raise exception 'Bu görev üzerinde yetkin yok';
  end if;
  insert into task_passes (assignment_id, member_id, family_id) values (a.id, p_member_id, a.family_id)
    on conflict do nothing;
end;
$$;

create or replace function public.start_assignment(p_assignment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not can_act_on(a) then raise exception 'Bu görev üzerinde yetkin yok'; end if;
  if a.status <> 'assigned' then raise exception 'Görev başlatılabilir durumda değil'; end if;
  update task_assignments set status = 'in_progress' where id = a.id;
end;
$$;

create or replace function public.submit_proof(p_assignment_id uuid, p_photo_path text, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare a task_assignments; sid uuid;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not can_act_on(a) then raise exception 'Bu görev üzerinde yetkin yok'; end if;
  if a.status not in ('assigned', 'in_progress') then raise exception 'Bu görev için kanıt gönderilemez'; end if;
  if p_photo_path is not null and split_part(p_photo_path, '/', 1) <> a.family_id::text then
    raise exception 'Fotoğraf yolu bu kovana ait değil';
  end if;
  insert into submissions (assignment_id, family_id, photo_path, note, submitted_by)
    values (a.id, a.family_id, p_photo_path, p_note, a.assignee_id) returning id into sid;
  update task_assignments set status = 'submitted', parent_note = null where id = a.id;
  return sid;
end;
$$;

create or replace function public.decide_assignment(p_assignment_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare a task_assignments; t tasks; f families; me uuid;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not is_parent(a.family_id) then raise exception 'Sadece ebeveynler onaylayabilir'; end if;
  if a.status <> 'submitted' then raise exception 'Görev onay beklemiyor'; end if;
  me := my_member_id(a.family_id);
  if p_approve then
    select * into t from tasks where id = a.task_id;
    select * into f from families where id = a.family_id;
    update task_assignments set status = 'approved', parent_note = p_note, decided_by = me, decided_at = now() where id = a.id;
    insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_by)
      values (a.family_id, a.assignee_id, 'task_reward', t.bal_value, t.bal_value * f.bal_rate, 'assignment', a.id, t.title, me);
  else
    update task_assignments set status = 'in_progress', parent_note = coalesce(p_note, 'Bir daha bakar mısın?') where id = a.id;
  end if;
end;
$$;

create or replace function public.forgive_assignment(p_assignment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not is_parent(a.family_id) then raise exception 'Sadece ebeveynler affedebilir'; end if;
  if a.status <> 'expired' then raise exception 'Sadece süresi dolan görev affedilebilir'; end if;
  update task_assignments set status = 'forgiven', decided_by = my_member_id(a.family_id), decided_at = now() where id = a.id;
end;
$$;

-- Zamanlanmış iş: süresi dolanları işaretler; 2 saat içinde affedilmeyenlerde (ceza açıksa) bal düşer.
-- Bakiye eksiye düşmez. pg_cron ile 10 dakikada bir:
--   select cron.schedule('gorev-suresi', '*/10 * * * *', $$select public.process_overdue()$$);
create or replace function public.process_overdue()
returns void language plpgsql security definer set search_path = public as $$
declare r record; current_bal int; penalty int;
begin
  -- Kimsenin üstlenmediği ortadaki görevler: ceza yok, sadece kapanır.
  update task_assignments set status = 'unclaimed'
    where status = 'open' and due_at < now();

  update task_assignments set status = 'expired'
    where status in ('assigned', 'in_progress') and due_at < now();

  for r in
    select a.id, a.family_id, a.assignee_id, t.penalty_value, t.title, f.penalties_enabled, f.bal_rate
    from task_assignments a join tasks t on t.id = a.task_id join families f on f.id = a.family_id
    where a.status = 'expired' and a.due_at < now() - interval '2 hours'
    for update of a
  loop
    if r.penalties_enabled and r.penalty_value > 0 then
      select coalesce(sum(bal_delta), 0) into current_bal from ledger_entries where member_id = r.assignee_id;
      penalty := least(r.penalty_value, greatest(current_bal, 0));
      if penalty > 0 then
        insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note)
          values (r.family_id, r.assignee_id, 'task_penalty', -penalty, -penalty * r.bal_rate, 'assignment', r.id, r.title);
      end if;
      update task_assignments set status = 'penalized' where id = r.id;
    else
      update task_assignments set status = 'forgiven', parent_note = 'Ceza kapalı olduğu için bal düşmedi' where id = r.id;
    end if;
  end loop;
end;
$$;
revoke execute on function public.process_overdue() from public, anon, authenticated;

-- Silinme zamanı gelen kanıt fotoğrafları: ebeveyn karar verdikten 7 gün sonra,
-- karar verilmediyse yüklendikten 14 gün sonra. proof-cleanup Edge Function'ı kullanır.
create or replace function public.expired_proof_paths(p_limit int default 200)
returns table (submission_id uuid, photo_path text) language sql stable security definer set search_path = public as $$
  select s.id, s.photo_path
  from submissions s join task_assignments a on a.id = s.assignment_id
  where s.photo_path is not null
    and ((a.decided_at is not null and a.decided_at < now() - interval '7 days')
         or s.created_at < now() - interval '14 days')
  limit p_limit;
$$;
revoke execute on function public.expired_proof_paths(int) from public, anon, authenticated;

create or replace function public.clear_proof_paths(p_ids uuid[])
returns void language sql security definer set search_path = public as $$
  update submissions set photo_path = null where id = any (p_ids);
$$;
revoke execute on function public.clear_proof_paths(uuid[]) from public, anon, authenticated;

-- ============================================================ Depolama: kanıt fotoğrafları
-- Yol düzeni: {family_id}/{assignment_id}/{zaman}.jpg — kurallara göre 7–14 gün içinde silinir (yukarıda).
insert into storage.buckets (id, name, public) values ('proofs', 'proofs', false) on conflict (id) do nothing;

create policy "uyeler kanit fotolarini gorur" on storage.objects for select
  using (bucket_id = 'proofs' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "uyeler kanit fotosu yukler" on storage.objects for insert
  with check (bucket_id = 'proofs' and public.is_member(((storage.foldername(name))[1])::uuid));

-- ============================================================ Hazır görev şablonları
insert into public.task_templates (title, icon, min_age, default_bal, proof_required) values
  ('Oyuncaklarını topla', 'toys', 3, 5, true),
  ('Odanı topla', 'bed', 6, 15, true),
  ('Çöpü çıkar', 'trash', 8, 5, false),
  ('Sofrayı kur', 'table', 6, 5, true),
  ('Salonu süpür', 'sweep', 9, 15, true),
  ('Çamaşırları makineye at', 'laundry', 10, 10, true),
  ('Çiçekleri sula', 'plant', 5, 5, false),
  ('Bulaşık makinesini boşalt', 'dishwasher', 9, 10, true);
