-- 2. adım: çocuk yönetimi, PIN'li çocuk modu, çocuk tableti bağlama ve çok dilli hata kodları.
--
-- Hata kodları (E_...) uygulamada kullanıcının diline çevrilir (src/i18n/strings.ts):
--   E_NOT_SIGNED_IN, E_NOT_PARENT, E_NOT_ALLOWED, E_INVALID_INVITE, E_NOT_IN_HIVE, E_BAD_ROLE,
--   E_WRONG_STATE, E_BAD_PHOTO_PATH, E_PIN_FORMAT, E_PIN_WRONG, E_PIN_LOCKED, E_PIN_NOT_SET,
--   E_INVALID_DEVICE_CODE, E_DEVICE_TAKEN, E_CANNOT_REMOVE, E_LIMIT_MEMBERS, E_LIMIT_TASKS, E_ALREADY_CLAIMED

-- ============================================================ Üye arşivleme ve sütun yetkileri
alter table public.family_members add column archived_at timestamptz;

-- PIN artık ayrı ve istemciye tamamen kapalı bir tabloda (özetin bile okunmaması için).
alter table public.family_members drop column pin_hash;

create table public.member_pins (
  member_id uuid primary key references public.family_members (id) on delete cascade,
  pin_hash text not null,
  failed_count int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.member_pins enable row level security; -- politika yok: sadece fonksiyonlar erişir
revoke all on public.member_pins from anon, authenticated; -- RLS'e ek olarak tabloya erişim de kapalı
comment on table public.member_pins is 'PIN özetleri; istemciye kapalı, sadece set/verify fonksiyonları kullanır.';

-- Çocuk tableti bağlama kodları (15 dakika, tek kullanımlık)
create table public.device_codes (
  code text primary key,
  member_id uuid not null references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  created_by uuid references public.family_members (id) on delete set null,
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at timestamptz
);
alter table public.device_codes enable row level security;
create policy "ebeveyn cihaz kodlarini gorur" on public.device_codes for select using (private.is_parent(family_id));

-- Ebeveynler üyelerin sadece görünen bilgilerini değiştirebilir (rol, hesap, kovan değiştirilemez)
revoke update on public.family_members from anon, authenticated;
grant update (display_name, birth_year, avatar_color) on public.family_members to authenticated;
-- Kovan sahibi değiştirilemez
revoke update on public.families from anon, authenticated;
grant update (name, currency, bal_rate, penalties_enabled, visibility, league_alias) on public.families to authenticated;

-- ============================================================ Sınır: arşivlenen üyeler sayılmaz
create or replace function private.assert_member_slot(fid uuid)
returns void language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.has_family_plus(fid)
     and (select count(*) from family_members where family_id = fid and archived_at is null) >= private.free_member_limit() then
    raise exception 'E_LIMIT_MEMBERS';
  end if;
end;
$$;

-- Arşivlenmiş üye kovanın parçası sayılmaz
create or replace function private.is_member(fid uuid)
returns boolean language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from family_members where family_id = fid and user_id = auth.uid() and archived_at is null);
$$;
create or replace function private.is_parent(fid uuid)
returns boolean language sql stable security definer set search_path = public, private as $$
  select exists (
    select 1 from family_members
    where family_id = fid and user_id = auth.uid() and role in ('owner', 'parent') and archived_at is null
  );
$$;

-- ============================================================ İş akışı fonksiyonları (hata kodlarıyla)
create or replace function public.add_member(p_family_id uuid, p_display_name text, p_role public.member_role, p_birth_year int, p_avatar_color text default '#FFC531')
returns uuid language plpgsql security definer set search_path = public, private as $$
declare mid uuid;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if p_role not in ('child', 'teen', 'helper') then raise exception 'E_BAD_ROLE'; end if;
  perform private.assert_member_slot(p_family_id);
  insert into family_members (family_id, display_name, role, birth_year, avatar_color)
    values (p_family_id, p_display_name, p_role, p_birth_year, coalesce(p_avatar_color, '#FFC531')) returning id into mid;
  return mid;
end;
$$;

create or replace function public.create_family(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'E_NOT_SIGNED_IN'; end if;
  insert into families (name, owner_id) values (p_name, auth.uid()) returning id into fid;
  insert into family_members (family_id, user_id, display_name, role) values (fid, auth.uid(), p_display_name, 'owner');
  return fid;
end;
$$;

create or replace function public.create_invite(p_family_id uuid, p_role public.member_role default 'parent')
returns text language plpgsql security definer set search_path = public, private as $$
declare v_code text;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  loop
    v_code := 'BAL-' || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from invites where code = v_code);
  end loop;
  insert into invites (family_id, code, role, created_by) values (p_family_id, v_code, p_role, private.my_member_id(p_family_id));
  return v_code;
end;
$$;

create or replace function public.join_family(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare inv invites;
begin
  if auth.uid() is null then raise exception 'E_NOT_SIGNED_IN'; end if;
  select * into inv from invites where code = upper(trim(p_code)) and used_at is null and expires_at > now() for update;
  if not found then raise exception 'E_INVALID_INVITE'; end if;
  perform private.assert_member_slot(inv.family_id);
  insert into family_members (family_id, user_id, display_name, role) values (inv.family_id, auth.uid(), p_display_name, inv.role);
  update invites set used_at = now() where id = inv.id;
  return inv.family_id;
end;
$$;

create or replace function public.create_task(
  p_family_id uuid, p_title text, p_description text, p_icon text, p_assignee_id uuid,
  p_due_at timestamptz, p_bal_value int, p_penalty_value int, p_proof_required boolean
) returns uuid language plpgsql security definer set search_path = public, private as $$
declare tid uuid; aid uuid;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if p_assignee_id is not null and not exists (
    select 1 from family_members where id = p_assignee_id and family_id = p_family_id and archived_at is null
  ) then
    raise exception 'E_NOT_IN_HIVE';
  end if;
  perform private.assert_task_slot(p_family_id);
  insert into tasks (family_id, title, description, icon, bal_value, penalty_value, proof_required, created_by)
    values (p_family_id, p_title, p_description, coalesce(p_icon, 'task'), p_bal_value, p_penalty_value, p_proof_required, private.my_member_id(p_family_id))
    returning id into tid;
  insert into task_assignments (task_id, family_id, assignee_id, due_at, status)
    values (tid, p_family_id, p_assignee_id, p_due_at, case when p_assignee_id is null then 'open' else 'assigned' end::assignment_status)
    returning id into aid;
  return aid;
end;
$$;

create or replace function public.claim_assignment(p_assignment_id uuid, p_member_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not private.can_act_as(p_member_id)
     or not exists (select 1 from family_members where id = p_member_id and family_id = a.family_id and archived_at is null) then
    raise exception 'E_NOT_ALLOWED';
  end if;
  if a.status <> 'open' then raise exception 'E_ALREADY_CLAIMED'; end if;
  update task_assignments set assignee_id = p_member_id, status = 'assigned' where id = a.id;
end;
$$;

create or replace function public.pass_assignment(p_assignment_id uuid, p_member_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id;
  if not found or not private.can_act_as(p_member_id)
     or not exists (select 1 from family_members where id = p_member_id and family_id = a.family_id) then
    raise exception 'E_NOT_ALLOWED';
  end if;
  insert into task_passes (assignment_id, member_id, family_id) values (a.id, p_member_id, a.family_id)
    on conflict do nothing;
end;
$$;

create or replace function public.start_assignment(p_assignment_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not private.can_act_on(a) then raise exception 'E_NOT_ALLOWED'; end if;
  if a.status <> 'assigned' then raise exception 'E_WRONG_STATE'; end if;
  update task_assignments set status = 'in_progress' where id = a.id;
end;
$$;

create or replace function public.submit_proof(p_assignment_id uuid, p_photo_path text, p_note text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare a task_assignments; sid uuid;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not private.can_act_on(a) then raise exception 'E_NOT_ALLOWED'; end if;
  if a.status not in ('assigned', 'in_progress') then raise exception 'E_WRONG_STATE'; end if;
  if p_photo_path is not null and split_part(p_photo_path, '/', 1) <> a.family_id::text then
    raise exception 'E_BAD_PHOTO_PATH';
  end if;
  insert into submissions (assignment_id, family_id, photo_path, note, submitted_by)
    values (a.id, a.family_id, p_photo_path, p_note, a.assignee_id) returning id into sid;
  update task_assignments set status = 'submitted', parent_note = null where id = a.id;
  return sid;
end;
$$;

create or replace function public.decide_assignment(p_assignment_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public, private as $$
declare a task_assignments; t tasks; f families; me uuid;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not private.is_parent(a.family_id) then raise exception 'E_NOT_PARENT'; end if;
  if a.status <> 'submitted' then raise exception 'E_WRONG_STATE'; end if;
  me := private.my_member_id(a.family_id);
  if p_approve then
    select * into t from tasks where id = a.task_id;
    select * into f from families where id = a.family_id;
    update task_assignments set status = 'approved', parent_note = p_note, decided_by = me, decided_at = now() where id = a.id;
    insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_by)
      values (a.family_id, a.assignee_id, 'task_reward', t.bal_value, t.bal_value * f.bal_rate, 'assignment', a.id, t.title, me);
  else
    update task_assignments set status = 'in_progress', parent_note = p_note where id = a.id;
  end if;
end;
$$;

create or replace function public.forgive_assignment(p_assignment_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare a task_assignments;
begin
  select * into a from task_assignments where id = p_assignment_id for update;
  if not found or not private.is_parent(a.family_id) then raise exception 'E_NOT_PARENT'; end if;
  if a.status <> 'expired' then raise exception 'E_WRONG_STATE'; end if;
  update task_assignments set status = 'forgiven', decided_by = private.my_member_id(a.family_id), decided_at = now() where id = a.id;
end;
$$;

-- ============================================================ Üye arşivleme
-- Geçmişi (bal defteri) korumak için üye silinmez, arşivlenir. Kovan sahibi ve kendin arşivlenemez.
create or replace function public.archive_member(p_member_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare m family_members;
begin
  select * into m from family_members where id = p_member_id for update;
  if not found or not private.is_parent(m.family_id) then raise exception 'E_NOT_PARENT'; end if;
  if m.role = 'owner' or m.user_id = auth.uid() then raise exception 'E_CANNOT_REMOVE'; end if;
  update family_members set archived_at = now(), user_id = null where id = m.id;
  -- Açık görevleri ortaya geri at
  update task_assignments set assignee_id = null, status = 'open'
    where assignee_id = m.id and status in ('assigned', 'in_progress');
  delete from member_pins where member_id = m.id;
end;
$$;

-- ============================================================ PIN (çocuk modu kilidi)
-- Ebeveyn kendi PIN'ini koyar; çocuk modundan çıkarken bu PIN sorulur.
create or replace function public.set_member_pin(p_member_id uuid, p_pin text)
returns void language plpgsql security definer set search_path = public, private, extensions as $$
declare m family_members;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if not found then raise exception 'E_NOT_ALLOWED'; end if;
  -- Kendi PIN'ini herkes, başkasınınkini sadece ebeveyn değiştirebilir
  if not (m.user_id = auth.uid() or private.is_parent(m.family_id)) then raise exception 'E_NOT_ALLOWED'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'E_PIN_FORMAT'; end if;
  insert into member_pins (member_id, pin_hash) values (m.id, crypt(p_pin, gen_salt('bf', 8)))
    on conflict (member_id) do update set pin_hash = excluded.pin_hash, failed_count = 0, locked_until = null, updated_at = now();
end;
$$;

-- 5 yanlış denemede 5 dakika kilit. Sadece aynı kovandaki biri deneyebilir.
create or replace function public.verify_member_pin(p_member_id uuid, p_pin text)
returns boolean language plpgsql security definer set search_path = public, private, extensions as $$
declare m family_members; p member_pins;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if not found or not private.is_member(m.family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  select * into p from member_pins where member_id = m.id for update;
  if not found then raise exception 'E_PIN_NOT_SET'; end if;
  if p.locked_until is not null and p.locked_until > now() then raise exception 'E_PIN_LOCKED'; end if;
  if p.pin_hash = crypt(p_pin, p.pin_hash) then
    update member_pins set failed_count = 0, locked_until = null where member_id = m.id;
    return true;
  end if;
  update member_pins
    set failed_count = failed_count + 1,
        locked_until = case when failed_count + 1 >= 5 then now() + interval '5 minutes' else null end
    where member_id = m.id;
  return false;
end;
$$;

-- Kovanda hangi üyelerin PIN'i var (özet değil, sadece var/yok)
create or replace function public.members_with_pin(p_family_id uuid)
returns setof uuid language sql stable security definer set search_path = public, private as $$
  select mp.member_id from member_pins mp join family_members m on m.id = mp.member_id
  where m.family_id = p_family_id and private.is_member(p_family_id);
$$;

-- ============================================================ Çocuk tableti bağlama
-- Ebeveyn bir çocuk için 15 dakikalık kod üretir; çocuk tableti bu kodla (QR ya da elle) bağlanır.
create or replace function public.create_device_code(p_member_id uuid)
returns text language plpgsql security definer set search_path = public, private, extensions as $$
declare m family_members; v_code text; alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea; i int;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if not found or not private.is_parent(m.family_id) then raise exception 'E_NOT_PARENT'; end if;
  if m.role not in ('child', 'teen') then raise exception 'E_BAD_ROLE'; end if;
  if m.user_id is not null then raise exception 'E_DEVICE_TAKEN'; end if;
  loop
    b := gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from device_codes where code = v_code);
  end loop;
  -- Önceki kullanılmamış kodlar geçersiz olsun
  update device_codes set expires_at = now() where member_id = m.id and used_at is null and expires_at > now();
  insert into device_codes (code, member_id, family_id, created_by) values (v_code, m.id, m.family_id, private.my_member_id(m.family_id));
  return v_code;
end;
$$;

-- Sadece child-device Edge Function'ı (service role) çağırır: kodu tüketir ve cihaz hesabını çocuğa bağlar.
create or replace function public.redeem_device_code(p_code text, p_user_id uuid)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare d device_codes; m family_members;
begin
  select * into d from device_codes where code = upper(trim(p_code)) for update;
  if not found or d.used_at is not null or d.expires_at < now() then raise exception 'E_INVALID_DEVICE_CODE'; end if;
  select * into m from family_members where id = d.member_id for update;
  if m.user_id is not null or m.archived_at is not null then raise exception 'E_DEVICE_TAKEN'; end if;
  update family_members set user_id = p_user_id where id = m.id;
  update device_codes set used_at = now() where code = d.code;
  return m.family_id;
end;
$$;

-- Kod hâlâ geçerli mi (Edge Function hesap açmadan önce bakar)
create or replace function public.peek_device_code(p_code text)
returns boolean language sql stable security definer set search_path = public, private as $$
  select exists (
    select 1 from device_codes d join family_members m on m.id = d.member_id
    where d.code = upper(trim(p_code)) and d.used_at is null and d.expires_at > now()
      and m.user_id is null and m.archived_at is null
  );
$$;

-- Ebeveyn, kaybolan / değişen tableti çocuktan ayırır
create or replace function public.unlink_device(p_member_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare m family_members;
begin
  select * into m from family_members where id = p_member_id for update;
  if not found or not private.is_parent(m.family_id) then raise exception 'E_NOT_PARENT'; end if;
  if m.role not in ('child', 'teen') then raise exception 'E_BAD_ROLE'; end if;
  update family_members set user_id = null where id = m.id;
end;
$$;

-- ============================================================ Yetkiler
revoke execute on function
  public.archive_member(uuid), public.set_member_pin(uuid, text), public.verify_member_pin(uuid, text),
  public.members_with_pin(uuid), public.create_device_code(uuid), public.unlink_device(uuid),
  public.redeem_device_code(text, uuid), public.peek_device_code(text)
from public, anon;

grant execute on function
  public.archive_member(uuid), public.set_member_pin(uuid, text), public.verify_member_pin(uuid, text),
  public.members_with_pin(uuid), public.create_device_code(uuid), public.unlink_device(uuid)
to authenticated;

revoke execute on function public.redeem_device_code(text, uuid), public.peek_device_code(text) from authenticated;
grant execute on function public.redeem_device_code(text, uuid), public.peek_device_code(text) to service_role;
