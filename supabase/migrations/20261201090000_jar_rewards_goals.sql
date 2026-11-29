-- 4. adım: kavanoz, ödül mağazası (istek → ebeveyn onayı), ekstra bal, birikim hedefi, seri ve rozetler.
-- Bal sadece defterdir (ledger_entries); gerçek para hareketi yoktur.

-- ============================================================ Yeni bildirim türleri
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'task_assigned', 'task_open', 'task_claimed', 'proof_submitted', 'task_approved',
  'task_redo', 'due_soon', 'task_penalized', 'member_joined',
  'reward_requested', 'reward_approved', 'reward_rejected', 'bonus_received', 'badge_earned', 'goal_reached'
));

-- ============================================================ Ödül istekleri: ödülün o anki adı ve fiyatı saklanır
alter table public.redemptions
  add column title text,
  add column cost_bal int,
  add column requested_by uuid references public.family_members (id) on delete set null,
  add column decided_by uuid references public.family_members (id) on delete set null,
  add column decided_at timestamptz;
update public.redemptions r set title = w.title, cost_bal = w.cost_bal from public.rewards w where w.id = r.reward_id;
alter table public.redemptions alter column title set not null, alter column cost_bal set not null;
alter table public.redemptions drop constraint redemptions_status_check;
alter table public.redemptions add constraint redemptions_status_check
  check (status in ('requested', 'approved', 'rejected', 'cancelled'));
create index on public.redemptions (family_id, status, created_at desc);
create index on public.redemptions (member_id) where status = 'requested';

-- ============================================================ Yardımcılar
-- Kavanozdaki bal: defterin toplamı
create or replace function private.member_balance(p_member_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(bal_delta), 0)::int from ledger_entries where member_id = p_member_id;
$$;

-- Onay bekleyen ödül isteklerine ayrılmış bal (aynı balla iki ödül istenemesin)
create or replace function private.reserved_balance(p_member_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(cost_bal), 0)::int from redemptions where member_id = p_member_id and status = 'requested';
$$;

-- Doğrudan tablo yazımı kapalı: her şey aşağıdaki fonksiyonlardan geçer
drop policy if exists "ebeveyn odul yonetir" on public.rewards;
drop policy if exists "uye hedef yonetir" on public.goals;
revoke insert, update, delete on public.rewards, public.redemptions, public.goals from anon, authenticated;

-- ============================================================ Ödül mağazası
create or replace function public.save_reward(p_family_id uuid, p_reward_id uuid, p_title text, p_icon text, p_cost int)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare rid uuid; t text := btrim(coalesce(p_title, ''));
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if char_length(t) not between 1 and 60 then raise exception 'E_BAD_TITLE'; end if;
  if p_cost is null or p_cost not between 1 and 100000 then raise exception 'E_BAD_AMOUNT'; end if;
  if p_reward_id is null then
    if (select count(*) from rewards where family_id = p_family_id and active) >= 50 then raise exception 'E_LIMIT_REWARDS'; end if;
    insert into rewards (family_id, title, icon, cost_bal) values (p_family_id, t, coalesce(p_icon, 'gift'), p_cost)
      returning id into rid;
  else
    update rewards set title = t, icon = coalesce(p_icon, icon), cost_bal = p_cost
      where id = p_reward_id and family_id = p_family_id and active
      returning id into rid;
    if rid is null then raise exception 'E_NOT_FOUND'; end if;
  end if;
  return rid;
end;
$$;

-- Ödülü mağazadan kaldır (bekleyen istekler yine karara bağlanabilir)
create or replace function public.archive_reward(p_reward_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare fid uuid;
begin
  select family_id into fid from rewards where id = p_reward_id;
  if fid is null or not private.is_parent(fid) then raise exception 'E_NOT_PARENT'; end if;
  update rewards set active = false where id = p_reward_id;
end;
$$;

-- ============================================================ Ödül istekleri

create or replace function public.request_reward(p_reward_id uuid, p_member_id uuid)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare w rewards; m family_members; rid uuid; available int;
begin
  if auth.uid() is null then raise exception 'E_NOT_SIGNED_IN'; end if;
  select * into w from rewards where id = p_reward_id and active;
  -- Aynı kişinin eşzamanlı isteklerini sıraya sok
  select * into m from family_members where id = p_member_id and archived_at is null for update;
  if w.id is null or m.id is null or m.family_id <> w.family_id then raise exception 'E_NOT_FOUND'; end if;
  if not private.can_act_as(m.id) then raise exception 'E_NOT_ALLOWED'; end if;
  available := private.member_balance(m.id) - private.reserved_balance(m.id);
  if available < w.cost_bal then raise exception 'E_NOT_ENOUGH_BAL'; end if;
  insert into redemptions (family_id, reward_id, member_id, title, cost_bal, requested_by)
    values (m.family_id, w.id, m.id, w.title, w.cost_bal, private.my_member_id(m.family_id))
    returning id into rid;
  perform private.notify_parents(m.family_id, 'reward_requested',
    jsonb_build_object('title', w.title, 'bal', w.cost_bal, 'name', m.display_name), null);
  return rid;
end;
$$;

create or replace function public.decide_redemption(p_redemption_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public, private as $$
declare r redemptions; f families; params jsonb;
begin
  select * into r from redemptions where id = p_redemption_id for update;
  if r.id is null or not private.is_parent(r.family_id) then raise exception 'E_NOT_PARENT'; end if;
  if r.status <> 'requested' then raise exception 'E_WRONG_STATE'; end if;
  params := jsonb_build_object('title', r.title, 'bal', r.cost_bal);
  if p_approve then
    perform 1 from family_members where id = r.member_id for update;
    if private.member_balance(r.member_id) < r.cost_bal then raise exception 'E_NOT_ENOUGH_BAL'; end if;
    select * into f from families where id = r.family_id;
    insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_by)
      values (r.family_id, r.member_id, 'reward_redeem', -r.cost_bal, -r.cost_bal * f.bal_rate, 'redemption', r.id, r.title,
              private.my_member_id(r.family_id));
    update redemptions set status = 'approved', decided_at = now(), decided_by = private.my_member_id(r.family_id) where id = r.id;
    perform private.notify_member(r.member_id, 'reward_approved', params, null);
  else
    update redemptions set status = 'rejected', decided_at = now(), decided_by = private.my_member_id(r.family_id) where id = r.id;
    perform private.notify_member(r.member_id, 'reward_rejected', params, null);
  end if;
end;
$$;

-- İsteyen kişi (ya da ebeveyn) bekleyen isteği geri çeker
create or replace function public.cancel_redemption(p_redemption_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare r redemptions;
begin
  select * into r from redemptions where id = p_redemption_id for update;
  if r.id is null or not private.can_act_as(r.member_id) then raise exception 'E_NOT_ALLOWED'; end if;
  if r.status <> 'requested' then raise exception 'E_WRONG_STATE'; end if;
  update redemptions set status = 'cancelled', decided_at = now() where id = r.id;
end;
$$;

-- ============================================================ Ekstra bal / düzeltme
create or replace function public.give_bonus(p_member_id uuid, p_bal int, p_note text)
returns void language plpgsql security definer set search_path = public, private as $$
declare m family_members; f families; n text := nullif(left(btrim(coalesce(p_note, '')), 80), '');
begin
  select * into m from family_members where id = p_member_id and archived_at is null for update;
  if m.id is null or not private.is_parent(m.family_id) then raise exception 'E_NOT_PARENT'; end if;
  if m.role in ('owner', 'parent') then raise exception 'E_NOT_ALLOWED'; end if;
  if p_bal is null or p_bal = 0 or p_bal not between -1000 and 1000 then raise exception 'E_BAD_AMOUNT'; end if;
  if p_bal < 0 and private.member_balance(m.id) + p_bal < 0 then raise exception 'E_NOT_ENOUGH_BAL'; end if;
  select * into f from families where id = m.family_id;
  insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, note, created_by)
    values (m.family_id, m.id, case when p_bal > 0 then 'bonus' else 'adjustment' end::ledger_kind,
            p_bal, p_bal * f.bal_rate, 'manual', n, private.my_member_id(m.family_id));
  if p_bal > 0 then
    perform private.notify_member(m.id, 'bonus_received', jsonb_build_object('bal', p_bal, 'note', coalesce(n, '')), null);
  end if;
end;
$$;

-- ============================================================ Birikim hedefi (kişi başına bir aktif hedef)
alter table public.goals add column reached_at timestamptz, add column archived_at timestamptz;
create unique index goals_one_active on public.goals (member_id) where archived_at is null;

create or replace function public.set_goal(p_member_id uuid, p_title text, p_target int)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare m family_members; gid uuid; t text := btrim(coalesce(p_title, ''));
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if m.id is null or not private.can_act_as(m.id) then raise exception 'E_NOT_ALLOWED'; end if;
  if char_length(t) not between 1 and 60 then raise exception 'E_BAD_TITLE'; end if;
  if p_target is null or p_target not between 1 and 100000 then raise exception 'E_BAD_AMOUNT'; end if;
  update goals set archived_at = now() where member_id = m.id and archived_at is null;
  insert into goals (family_id, member_id, title, target_bal) values (m.family_id, m.id, t, p_target) returning id into gid;
  perform private.check_progress(m.id);
  return gid;
end;
$$;

create or replace function public.remove_goal(p_goal_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare g goals;
begin
  select * into g from goals where id = p_goal_id;
  if g.id is null or not private.can_act_as(g.member_id) then raise exception 'E_NOT_ALLOWED'; end if;
  update goals set archived_at = now() where id = g.id and archived_at is null;
end;
$$;

-- ============================================================ Seri (art arda görev yapılan günler)
-- Gün, görevin yapıldığı gündür (kanıt gönderildiği an; kanıtsızsa onay anı), kovanın saat diliminde.
-- Bugün henüz görev yapılmadıysa seri dünden devam eder; bir gün atlanınca sıfırlanır.
create or replace function private.member_streak(p_member_id uuid, out current_streak int, out best_streak int)
language plpgsql stable security definer set search_path = public as $$
declare tz text; today date;
begin
  select f.timezone into tz from family_members m join families f on f.id = m.family_id where m.id = p_member_id;
  today := (now() at time zone coalesce(tz, 'Europe/Istanbul'))::date;
  with days as (
    select distinct (coalesce(
      (select max(s.created_at) from submissions s where s.assignment_id = l.ref_id), l.created_at
    ) at time zone coalesce(tz, 'Europe/Istanbul'))::date as d
    from ledger_entries l where l.member_id = p_member_id and l.kind = 'task_reward'
  ), islands as (
    select d, d - (row_number() over (order by d))::int as grp from days
  ), runs as (
    select count(*)::int as n, max(d) as last_day from islands group by grp
  )
  select coalesce(max(n) filter (where last_day >= today - 1), 0), coalesce(max(n), 0)
    into current_streak, best_streak from runs;
end;
$$;

-- ============================================================ Rozetler
create table public.member_badges (
  member_id uuid not null references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  badge text not null check (badge in (
    'first_task', 'tasks_10', 'tasks_50', 'tasks_100', 'streak_3', 'streak_7', 'streak_30',
    'saver_100', 'saver_500', 'first_reward', 'goal_reached'
  )),
  earned_at timestamptz not null default now(),
  primary key (member_id, badge)
);
create index on public.member_badges (family_id);
alter table public.member_badges enable row level security;
create policy "uyeler rozetleri gorur" on public.member_badges for select using (private.is_member(family_id));
revoke insert, update, delete on public.member_badges from anon, authenticated;

create or replace function private.award_badge(p_member_id uuid, p_badge text)
returns void language plpgsql security definer set search_path = public, private as $$
declare fid uuid; inserted int;
begin
  select family_id into fid from family_members where id = p_member_id;
  insert into member_badges (member_id, family_id, badge) values (p_member_id, fid, p_badge) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted > 0 then
    perform private.notify_member(p_member_id, 'badge_earned', jsonb_build_object('badge', p_badge), null);
  end if;
end;
$$;

-- Bal hareketinden sonra: rozetler ve hedef
create or replace function private.check_progress(p_member_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare done int; bal int; s record; g goals; m family_members;
begin
  select * into m from family_members where id = p_member_id;
  if m.id is null then return; end if;
  select count(*) into done from ledger_entries where member_id = p_member_id and kind = 'task_reward';
  bal := private.member_balance(p_member_id);
  select * into s from private.member_streak(p_member_id);

  if done >= 1 then perform private.award_badge(p_member_id, 'first_task'); end if;
  if done >= 10 then perform private.award_badge(p_member_id, 'tasks_10'); end if;
  if done >= 50 then perform private.award_badge(p_member_id, 'tasks_50'); end if;
  if done >= 100 then perform private.award_badge(p_member_id, 'tasks_100'); end if;
  if s.current_streak >= 3 then perform private.award_badge(p_member_id, 'streak_3'); end if;
  if s.current_streak >= 7 then perform private.award_badge(p_member_id, 'streak_7'); end if;
  if s.current_streak >= 30 then perform private.award_badge(p_member_id, 'streak_30'); end if;
  if bal >= 100 then perform private.award_badge(p_member_id, 'saver_100'); end if;
  if bal >= 500 then perform private.award_badge(p_member_id, 'saver_500'); end if;
  if exists (select 1 from ledger_entries where member_id = p_member_id and kind = 'reward_redeem') then
    perform private.award_badge(p_member_id, 'first_reward');
  end if;

  select * into g from goals where member_id = p_member_id and archived_at is null and reached_at is null for update;
  if g.id is not null and bal >= g.target_bal then
    update goals set reached_at = now() where id = g.id;
    perform private.award_badge(p_member_id, 'goal_reached');
    perform private.notify_member(p_member_id, 'goal_reached', jsonb_build_object('title', g.title, 'name', m.display_name), null);
    perform private.notify_parents(m.family_id, 'goal_reached', jsonb_build_object('title', g.title, 'name', m.display_name), null);
  end if;
end;
$$;

create or replace function private.on_ledger_insert()
returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  perform private.check_progress(new.member_id);
  return new;
end;
$$;
create trigger ledger_progress after insert on public.ledger_entries
  for each row execute function private.on_ledger_insert();

-- ============================================================ Kavanoz özeti (ekran tek istekle dolar)
create or replace function public.member_stats(p_family_id uuid)
returns table (member_id uuid, balance int, reserved int, tasks_done int, tasks_week int, current_streak int, best_streak int)
language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  return query
    select m.id,
           private.member_balance(m.id),
           private.reserved_balance(m.id),
           (select count(*)::int from ledger_entries l where l.member_id = m.id and l.kind = 'task_reward'),
           (select count(*)::int from ledger_entries l where l.member_id = m.id and l.kind = 'task_reward'
              and l.created_at > now() - interval '7 days'),
           s.current_streak, s.best_streak
    from family_members m
    cross join lateral private.member_streak(m.id) s
    where m.family_id = p_family_id and m.archived_at is null;
end;
$$;

-- ============================================================ İzinler
revoke execute on function private.member_balance(uuid), private.reserved_balance(uuid), private.member_streak(uuid),
  private.award_badge(uuid, text), private.check_progress(uuid), private.on_ledger_insert() from public, anon, authenticated;
revoke execute on function public.save_reward(uuid, uuid, text, text, int), public.archive_reward(uuid),
  public.request_reward(uuid, uuid), public.decide_redemption(uuid, boolean), public.cancel_redemption(uuid),
  public.give_bonus(uuid, int, text), public.set_goal(uuid, text, int), public.remove_goal(uuid),
  public.member_stats(uuid) from public, anon;
grant execute on function public.save_reward(uuid, uuid, text, text, int), public.archive_reward(uuid),
  public.request_reward(uuid, uuid), public.decide_redemption(uuid, boolean), public.cancel_redemption(uuid),
  public.give_bonus(uuid, int, text), public.set_goal(uuid, text, int), public.remove_goal(uuid),
  public.member_stats(uuid) to authenticated;

-- ============================================================ Canlı güncelleme
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.rewards, public.redemptions, public.goals, public.member_badges;
  end if;
end;
$$;

-- ============================================================ Düzeltme: PIN yetkisi
-- Cihazı olmayan üyede user_id boş; "user_id = auth.uid()" NULL döndüğü için kontrol atlanıyordu.
create or replace function public.set_member_pin(p_member_id uuid, p_pin text)
returns void language plpgsql security definer set search_path = public, private, extensions as $$
declare m family_members;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if not found then raise exception 'E_NOT_ALLOWED'; end if;
  -- Kendi PIN'ini herkes, başkasınınkini sadece ebeveyn değiştirebilir
  if not private.can_act_as(m.id) then raise exception 'E_NOT_ALLOWED'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'E_PIN_FORMAT'; end if;
  insert into member_pins (member_id, pin_hash) values (m.id, crypt(p_pin, gen_salt('bf', 8)))
    on conflict (member_id) do update set pin_hash = excluded.pin_hash, failed_count = 0, locked_until = null, updated_at = now();
end;
$$;
