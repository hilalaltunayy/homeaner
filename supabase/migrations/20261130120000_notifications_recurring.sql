-- 3. adım: bildirimler (uygulama içi kutu + telefon bildirimi kuyruğu), son saat hatırlatması,
-- tekrarlayan görevler ve canlı güncelleme.

-- ============================================================ Bildirimler
-- Her satır bir kişinin bildirim kutusundaki bir bildirimdir. Metin burada tutulmaz: `kind` + `params`
-- saklanır, uygulama (ve telefon bildirimi gönderen fonksiyon) alıcının diline çevirir.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  recipient_user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'task_assigned', 'task_open', 'task_claimed', 'proof_submitted', 'task_approved',
    'task_redo', 'due_soon', 'task_penalized', 'member_joined'
  )),
  params jsonb not null default '{}',
  assignment_id uuid references public.task_assignments (id) on delete cascade,
  read_at timestamptz,
  push_sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (recipient_user_id, created_at desc);
create index on public.notifications (push_sent_at) where push_sent_at is null;

alter table public.notifications enable row level security;
create policy "kendi bildirimlerini gorur" on public.notifications for select using (recipient_user_id = auth.uid());
-- Sadece "okundu" işaretlenebilir
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "kendi bildirimini okundu yapar" on public.notifications for update
  using (recipient_user_id = auth.uid()) with check (recipient_user_id = auth.uid());

-- Telefon bildirimi metni alıcının dilinde gitsin
alter table public.push_tokens add column locale text not null default 'tr' check (locale in ('tr', 'en', 'de'));

-- Bir kişiye bildirim bırakır (hesabı olmayan çocuklar ve işlemi yapan kişinin kendisi atlanır)
create or replace function private.notify_member(p_member_id uuid, p_kind text, p_params jsonb, p_assignment_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare m family_members;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if not found or m.user_id is null or m.user_id = auth.uid() then return; end if;
  insert into notifications (family_id, recipient_user_id, kind, params, assignment_id)
    values (m.family_id, m.user_id, p_kind, p_params, p_assignment_id);
end;
$$;

-- Kovandaki ebeveynlere (işlemi yapan hariç)
create or replace function private.notify_parents(p_family_id uuid, p_kind text, p_params jsonb, p_assignment_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare r record;
begin
  for r in select id from family_members where family_id = p_family_id and role in ('owner', 'parent') and archived_at is null loop
    perform private.notify_member(r.id, p_kind, p_params, p_assignment_id);
  end loop;
end;
$$;

-- Görev olaylarından bildirim üretir
create or replace function private.on_assignment_change()
returns trigger language plpgsql security definer set search_path = public, private as $$
declare t tasks; params jsonb; who text; r record;
begin
  select * into t from tasks where id = new.task_id;
  select display_name into who from family_members where id = new.assignee_id;
  params := jsonb_build_object('title', t.title, 'bal', t.bal_value, 'name', coalesce(who, ''), 'note', coalesce(new.parent_note, ''));

  if tg_op = 'INSERT' then
    if new.status = 'assigned' then
      perform private.notify_member(new.assignee_id, 'task_assigned', params, new.id);
    elsif new.status = 'open' then
      for r in select id from family_members where family_id = new.family_id and archived_at is null loop
        perform private.notify_member(r.id, 'task_open', params, new.id);
      end loop;
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if old.status = 'open' and new.status = 'assigned' then
      perform private.notify_parents(new.family_id, 'task_claimed', params, new.id);
    elsif new.status = 'submitted' then
      perform private.notify_parents(new.family_id, 'proof_submitted', params, new.id);
    elsif new.status = 'approved' then
      perform private.notify_member(new.assignee_id, 'task_approved', params, new.id);
    elsif old.status = 'submitted' and new.status = 'in_progress' then
      perform private.notify_member(new.assignee_id, 'task_redo', params, new.id);
    elsif new.status = 'penalized' then
      perform private.notify_member(new.assignee_id, 'task_penalized', params || jsonb_build_object('bal', t.penalty_value), new.id);
    end if;
  end if;
  return new;
end;
$$;
create trigger assignment_notify after insert or update of status on public.task_assignments
  for each row execute function private.on_assignment_change();

-- Yeni bir yetişkin / genç davetle katılınca ebeveynlere haber ver
create or replace function private.on_member_join()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.user_id is not null and new.role in ('parent', 'teen', 'helper') then
    perform private.notify_parents(new.family_id, 'member_joined', jsonb_build_object('name', new.display_name), null);
  end if;
  return new;
end;
$$;
create trigger member_join_notify after insert on public.family_members
  for each row execute function private.on_member_join();

-- ============================================================ Tekrarlayan görevler
alter table public.families add column timezone text not null default 'Europe/Istanbul';
grant update (timezone) on public.families to authenticated;

-- repeat_days: ISO haftanın günleri (1 = Pazartesi … 7 = Pazar). Boşsa görev bir kerelik.
alter table public.tasks add column repeat_days smallint[] check (repeat_days is null or (cardinality(repeat_days) between 1 and 7 and repeat_days <@ array[1,2,3,4,5,6,7]::smallint[]));
alter table public.tasks add column due_time time;
-- Tekrarlayan görevde kime gidecek: boşsa her seferinde ortaya atılır
alter table public.tasks add column default_assignee_id uuid references public.family_members (id) on delete set null;
alter table public.tasks add column active boolean not null default true;

alter table public.task_assignments add column reminded_at timestamptz;

-- Verilen andan sonraki ilk tekrar zamanı (kovanın saat diliminde)
create or replace function private.next_occurrence(p_days smallint[], p_time time, p_tz text, p_after timestamptz)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare local_day date := (p_after at time zone p_tz)::date; d date; candidate timestamptz; i int;
begin
  for i in 0..7 loop
    d := local_day + i;
    if extract(isodow from d)::smallint = any (p_days) then
      candidate := (d + p_time) at time zone p_tz;
      if candidate > p_after then return candidate; end if;
    end if;
  end loop;
  return null;
end;
$$;

-- Tekrarlayan görevin açıkta işi yoksa bir sonrakini üretir
create or replace function private.generate_for_task(p_task_id uuid)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare t tasks; f families; last_due timestamptz; next_due timestamptz; aid uuid; assignee uuid;
begin
  select * into t from tasks where id = p_task_id for update;
  if not found or t.repeat_days is null or not t.active or t.due_time is null then return null; end if;
  if exists (select 1 from task_assignments where task_id = t.id and status in ('open', 'assigned', 'in_progress', 'submitted')) then
    return null;
  end if;
  select * into f from families where id = t.family_id;
  select max(due_at) into last_due from task_assignments where task_id = t.id;
  next_due := private.next_occurrence(t.repeat_days, t.due_time, f.timezone, greatest(now(), coalesce(last_due, now())));
  if next_due is null then return null; end if;
  -- Varsayılan kişi kovandan ayrıldıysa görev ortaya atılır
  select id into assignee from family_members where id = t.default_assignee_id and archived_at is null;
  insert into task_assignments (task_id, family_id, assignee_id, due_at, status)
    values (t.id, t.family_id, assignee, next_due, case when assignee is null then 'open' else 'assigned' end::assignment_status)
    returning id into aid;
  return aid;
end;
$$;

-- Bir görev kapanınca (onay, ceza, af, kimse almadı) tekrarı hemen üret
create or replace function private.on_assignment_closed()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.status in ('approved', 'penalized', 'forgiven', 'unclaimed') and old.status is distinct from new.status then
    perform private.generate_for_task(new.task_id);
  end if;
  return new;
end;
$$;
create trigger assignment_closed_repeat after update of status on public.task_assignments
  for each row execute function private.on_assignment_closed();

-- Görev oluşturma: tekrar seçenekleriyle (tekrar Aile+ özelliği)
drop function public.create_task(uuid, text, text, text, uuid, timestamptz, int, int, boolean);
create function public.create_task(
  p_family_id uuid, p_title text, p_description text, p_icon text, p_assignee_id uuid,
  p_due_at timestamptz, p_bal_value int, p_penalty_value int, p_proof_required boolean,
  p_repeat_days smallint[] default null, p_due_time time default null
) returns uuid language plpgsql security definer set search_path = public, private as $$
declare tid uuid; aid uuid;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if p_assignee_id is not null and not exists (
    select 1 from family_members where id = p_assignee_id and family_id = p_family_id and archived_at is null
  ) then
    raise exception 'E_NOT_IN_HIVE';
  end if;
  if p_repeat_days is not null then
    if not private.has_family_plus(p_family_id) then raise exception 'E_PLUS_REQUIRED'; end if;
    if p_due_time is null then raise exception 'E_BAD_REPEAT'; end if;
  end if;
  perform private.assert_task_slot(p_family_id);
  insert into tasks (family_id, title, description, icon, bal_value, penalty_value, proof_required, created_by,
                     repeat_days, due_time, default_assignee_id)
    values (p_family_id, p_title, p_description, coalesce(p_icon, 'task'), p_bal_value, p_penalty_value, p_proof_required,
            private.my_member_id(p_family_id), p_repeat_days, p_due_time, p_assignee_id)
    returning id into tid;
  insert into task_assignments (task_id, family_id, assignee_id, due_at, status)
    values (tid, p_family_id, p_assignee_id, p_due_at, case when p_assignee_id is null then 'open' else 'assigned' end::assignment_status)
    returning id into aid;
  return aid;
end;
$$;
revoke execute on function public.create_task(uuid, text, text, text, uuid, timestamptz, int, int, boolean, smallint[], time) from public, anon;
grant execute on function public.create_task(uuid, text, text, text, uuid, timestamptz, int, int, boolean, smallint[], time) to authenticated;

-- Tekrarı durdur (mevcut açık iş kalır, yenisi üretilmez)
create or replace function public.stop_repeat(p_task_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare t tasks;
begin
  select * into t from tasks where id = p_task_id for update;
  if not found or not private.is_parent(t.family_id) then raise exception 'E_NOT_PARENT'; end if;
  update tasks set active = false where id = t.id;
end;
$$;
revoke execute on function public.stop_repeat(uuid) from public, anon;
grant execute on function public.stop_repeat(uuid) to authenticated;

-- ============================================================ Zamanlanmış iş: hatırlatma + süre + tekrar
create or replace function public.process_overdue()
returns void language plpgsql security definer set search_path = public, private as $$
declare r record; current_bal int; penalty int;
begin
  -- Son saate 1 saatten az kala bir kez hatırlat
  for r in
    select a.id from task_assignments a
    where a.status in ('assigned', 'in_progress') and a.reminded_at is null
      and a.due_at > now() and a.due_at <= now() + interval '1 hour'
    for update of a
  loop
    update task_assignments set reminded_at = now() where id = r.id;
    perform private.notify_member(a.assignee_id, 'due_soon',
      jsonb_build_object('title', t.title, 'bal', t.bal_value), a.id)
      from task_assignments a join tasks t on t.id = a.task_id where a.id = r.id;
  end loop;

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
      update task_assignments set status = 'forgiven', parent_note = null where id = r.id;
    end if;
  end loop;

  -- Güvenlik ağı: herhangi bir sebeple üretilmemiş tekrarlar
  perform private.generate_for_task(t.id) from tasks t
    where t.repeat_days is not null and t.active
      and not exists (select 1 from task_assignments a where a.task_id = t.id and a.status in ('open', 'assigned', 'in_progress', 'submitted'));
end;
$$;
revoke execute on function public.process_overdue() from public, anon, authenticated;

-- ============================================================ Telefon bildirimi kuyruğu (send-push fonksiyonu kullanır)
create or replace function public.pending_pushes(p_limit int default 100)
returns table (notification_id uuid, token text, locale text, kind text, params jsonb, assignment_id uuid)
language sql stable security definer set search_path = public, private as $$
  select n.id, pt.token, pt.locale, n.kind, n.params, n.assignment_id
  from notifications n join push_tokens pt on pt.user_id = n.recipient_user_id
  where n.push_sent_at is null and n.created_at > now() - interval '1 day'
  order by n.created_at
  limit p_limit;
$$;

create or replace function public.mark_pushes_sent(p_ids uuid[])
returns void language sql security definer set search_path = public, private as $$
  update notifications set push_sent_at = now() where id = any (p_ids);
$$;

-- Telefon bildirimi alacak cihaz yoksa bekleyen satırları "gönderildi" say (kuyruk şişmesin)
create or replace function public.skip_unpushable()
returns void language sql security definer set search_path = public, private as $$
  update notifications n set push_sent_at = now()
  where n.push_sent_at is null
    and not exists (select 1 from push_tokens pt where pt.user_id = n.recipient_user_id);
$$;

revoke execute on function public.pending_pushes(int), public.mark_pushes_sent(uuid[]), public.skip_unpushable() from public, anon, authenticated;
grant execute on function public.pending_pushes(int), public.mark_pushes_sent(uuid[]), public.skip_unpushable() to service_role;

-- Cihaz kendi bildirim anahtarını kaydeder (aynı anahtar başka hesaba geçtiyse taşınır)
create or replace function public.register_push_token(p_token text, p_platform text, p_locale text)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if auth.uid() is null then raise exception 'E_NOT_SIGNED_IN'; end if;
  insert into push_tokens (token, user_id, platform, locale, updated_at)
    values (p_token, auth.uid(), p_platform, coalesce(p_locale, 'tr'), now())
    on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, locale = excluded.locale, updated_at = now();
end;
$$;
revoke execute on function public.register_push_token(text, text, text) from public, anon;
grant execute on function public.register_push_token(text, text, text) to authenticated;

-- ============================================================ Canlı güncelleme (Supabase Realtime)
-- Bir aile üyesi görev ekleyince / onaylayınca diğerlerinin ekranı kendiliğinden yenilensin.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.task_assignments, public.notifications, public.ledger_entries, public.family_members;
  end if;
end;
$$;

-- ============================================================ Zamanlanmış işlerin kimlik doğrulaması
-- Gizli anahtar Supabase Vault'ta durur (koda ve GitHub'a girmez). Zamanlanmış iş anahtarı Vault'tan
-- okuyup sunucu fonksiyonuna gönderir; fonksiyon da bu fonksiyonla doğrular.
create or replace function public.check_cron_secret(p_secret text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  return s is not null and p_secret is not null and s = p_secret;
end;
$$;
revoke execute on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;
