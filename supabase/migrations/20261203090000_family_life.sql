-- Büyükleri de bağlayan aile özellikleri:
--   1) Adil Paylaşım Karnesi: görevler + görünmeyen işler (planlama, randevu, liste...), haftalık aile toplantısı
--   2) Aile Hayali: herkesin kavanozundan katkı verdiği ortak hayal (piknik, tatil...)
--   3) Evin Sağlığı: bakım takvimi (kombi, filtre, muayene...) ve hatırlatma
--   4) İyilik Kovanı: geri dönüşüm, bağış, yardım; dost kovanlarla ortak iyilik hedefi
--   5) Beceri Yolu: yaşa göre beceri haritası; ebeveyn "öğrendi" der

alter type public.ledger_kind add value if not exists 'dream_contribution';

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'task_assigned', 'task_open', 'task_claimed', 'proof_submitted', 'task_approved',
  'task_redo', 'due_soon', 'task_penalized', 'member_joined',
  'reward_requested', 'reward_approved', 'reward_rejected', 'bonus_received', 'badge_earned', 'goal_reached',
  'friend_request', 'friend_accepted', 'hive_cheer', 'challenge_invite', 'event_completed',
  'dream_reached', 'home_care_due', 'skill_mastered'
));

-- Kovandaki yetişkinler (görünmeyen iş yazabilenler)
create or replace function private.is_adult_member(p_member_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members where id = p_member_id and archived_at is null and role in ('owner', 'parent', 'teen', 'helper'));
$$;

-- ============================================================ 1) Adil Paylaşım Karnesi
create table public.invisible_work (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  kind text not null check (kind in ('planning', 'appointments', 'shopping_list', 'school', 'meal_plan', 'care', 'finance', 'other')),
  minutes int not null check (minutes between 5 and 600),
  created_by uuid references public.family_members (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.invisible_work (family_id, created_at desc);

create table public.family_meetings (
  family_id uuid not null references public.families (id) on delete cascade,
  week_start date not null,
  done_by uuid references public.family_members (id) on delete set null,
  done_at timestamptz not null default now(),
  primary key (family_id, week_start)
);

create or replace function public.log_invisible(p_member_id uuid, p_kind text, p_minutes int)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare m family_members; wid uuid;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if m.id is null or not private.can_act_as(m.id) then raise exception 'E_NOT_ALLOWED'; end if;
  if not private.is_adult_member(m.id) then raise exception 'E_ADULTS_ONLY'; end if;
  if p_minutes is null or p_minutes not between 5 and 600 then raise exception 'E_BAD_AMOUNT'; end if;
  if (select coalesce(sum(minutes), 0) from invisible_work where member_id = m.id and created_at > now() - interval '1 day') + p_minutes > 960 then
    raise exception 'E_LIMIT_DAILY';
  end if;
  insert into invisible_work (family_id, member_id, kind, minutes, created_by)
    values (m.family_id, m.id, p_kind, p_minutes, private.my_member_id(m.family_id)) returning id into wid;
  return wid;
end;
$$;

-- Yanlış yazılanı 24 saat içinde geri al
create or replace function public.undo_invisible(p_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare w invisible_work;
begin
  select * into w from invisible_work where id = p_id;
  -- Yalnızca yazan kişi geri alır (eşin emeğini silmek yok)
  if w.id is null or w.created_by is distinct from private.my_member_id(w.family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  if w.created_at < now() - interval '1 day' then raise exception 'E_WRONG_STATE'; end if;
  delete from invisible_work where id = w.id;
end;
$$;

create or replace function public.mark_meeting(p_family_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  insert into family_meetings (family_id, week_start, done_by) values (p_family_id, private.week_start(p_family_id), private.my_member_id(p_family_id))
    on conflict do nothing;
end;
$$;

-- Haftalık karne: kişi başı görev sayısı (görev başı 15 dk sayılır) + görünmeyen iş dakikası ve pay yüzdesi
create or replace function public.fair_share(p_family_id uuid, p_week_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare w date; tz text; t_from timestamptz; t_to timestamptz; rows jsonb; total int;
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  if p_week_offset not between 0 and 12 then raise exception 'E_BAD_AMOUNT'; end if;
  select timezone into tz from families where id = p_family_id;
  w := private.week_start(p_family_id) - 7 * p_week_offset;
  t_from := w::timestamp at time zone tz;
  t_to := (w + 7)::timestamp at time zone tz;
  with per as (
    select m.id, m.display_name, m.role, m.avatar_color,
      (select count(*)::int from task_assignments a where a.assignee_id = m.id and a.status = 'approved'
         and a.approved_at >= t_from and a.approved_at < t_to) as tasks,
      (select coalesce(sum(iw.minutes), 0)::int from invisible_work iw where iw.member_id = m.id
         and iw.created_at >= t_from and iw.created_at < t_to) as invisible,
      (select coalesce(jsonb_object_agg(k, n), '{}') from (select iw.kind as k, sum(iw.minutes)::int as n from invisible_work iw
         where iw.member_id = m.id and iw.created_at >= t_from and iw.created_at < t_to group by iw.kind) x) as kinds
    from family_members m where m.family_id = p_family_id and m.archived_at is null
  )
  select coalesce(sum(tasks * 15 + invisible), 0)::int into total from per;
  with per as (
    select m.id, m.display_name, m.role, m.avatar_color,
      (select count(*)::int from task_assignments a where a.assignee_id = m.id and a.status = 'approved'
         and a.approved_at >= t_from and a.approved_at < t_to) as tasks,
      (select coalesce(sum(iw.minutes), 0)::int from invisible_work iw where iw.member_id = m.id
         and iw.created_at >= t_from and iw.created_at < t_to) as invisible,
      (select coalesce(jsonb_object_agg(k, n), '{}') from (select iw.kind as k, sum(iw.minutes)::int as n from invisible_work iw
         where iw.member_id = m.id and iw.created_at >= t_from and iw.created_at < t_to group by iw.kind) x) as kinds
    from family_members m where m.family_id = p_family_id and m.archived_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'memberId', id, 'tasks', tasks, 'taskMinutes', tasks * 15, 'invisibleMinutes', invisible, 'kinds', kinds,
      'share', case when total = 0 then 0 else round(100.0 * (tasks * 15 + invisible) / total)::int end)
      order by (tasks * 15 + invisible) desc), '[]')
    into rows from per;
  return jsonb_build_object('weekStart', w, 'totalMinutes', total, 'members', rows,
    'meetingDone', exists (select 1 from family_meetings fm where fm.family_id = p_family_id and fm.week_start = w));
end;
$$;

-- ============================================================ 2) Aile Hayali
create table public.family_dreams (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  icon text not null default 'heart',
  target int not null check (target between 10 and 100000),
  created_by uuid references public.family_members (id) on delete set null,
  created_at timestamptz not null default now(),
  reached_at timestamptz,
  archived_at timestamptz
);
create unique index family_dreams_one_active on public.family_dreams (family_id) where archived_at is null;

create table public.dream_contributions (
  id uuid primary key default gen_random_uuid(),
  dream_id uuid not null references public.family_dreams (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  bal int not null check (bal > 0),
  created_at timestamptz not null default now()
);
create index on public.dream_contributions (dream_id);

create or replace function public.create_dream(p_family_id uuid, p_title text, p_icon text, p_target int)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare t text := btrim(coalesce(p_title, '')); did uuid;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if char_length(t) not between 1 and 60 then raise exception 'E_BAD_TITLE'; end if;
  if p_target is null or p_target not between 10 and 100000 then raise exception 'E_BAD_AMOUNT'; end if;
  update family_dreams set archived_at = now() where family_id = p_family_id and archived_at is null;
  insert into family_dreams (family_id, title, icon, target, created_by)
    values (p_family_id, t, coalesce(p_icon, 'heart'), p_target, private.my_member_id(p_family_id)) returning id into did;
  return did;
end;
$$;

create or replace function public.archive_dream(p_dream_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare fid uuid;
begin
  select family_id into fid from family_dreams where id = p_dream_id;
  if fid is null or not private.is_parent(fid) then raise exception 'E_NOT_PARENT'; end if;
  update family_dreams set archived_at = now() where id = p_dream_id and archived_at is null;
end;
$$;

-- Herkes kendi kavanozundan katkı verir (ebeveyn çocuk adına da verebilir: çocuk modu)
create or replace function public.contribute_dream(p_dream_id uuid, p_member_id uuid, p_bal int)
returns void language plpgsql security definer set search_path = public, private as $$
declare d family_dreams; m family_members; f families; sum_now int; r record;
begin
  select * into d from family_dreams where id = p_dream_id and archived_at is null for update;
  select * into m from family_members where id = p_member_id and archived_at is null for update;
  if d.id is null or m.id is null or m.family_id <> d.family_id then raise exception 'E_NOT_FOUND'; end if;
  if not private.can_act_as(m.id) then raise exception 'E_NOT_ALLOWED'; end if;
  if d.reached_at is not null then raise exception 'E_WRONG_STATE'; end if;
  if p_bal is null or p_bal < 1 or p_bal > 10000 then raise exception 'E_BAD_AMOUNT'; end if;
  if private.member_balance(m.id) - private.reserved_balance(m.id) < p_bal then raise exception 'E_NOT_ENOUGH_BAL'; end if;
  select * into f from families where id = m.family_id;
  insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_by)
    values (m.family_id, m.id, 'dream_contribution', -p_bal, -p_bal * f.bal_rate, 'dream', d.id, d.title, private.my_member_id(m.family_id));
  insert into dream_contributions (dream_id, family_id, member_id, bal) values (d.id, d.family_id, m.id, p_bal);
  select coalesce(sum(bal), 0)::int into sum_now from dream_contributions where dream_id = d.id;
  if sum_now >= d.target then
    update family_dreams set reached_at = now() where id = d.id;
    for r in select id from family_members where family_id = d.family_id and archived_at is null loop
      perform private.notify_member(r.id, 'dream_reached', jsonb_build_object('title', d.title), null);
    end loop;
  end if;
end;
$$;

create or replace function public.dream_status(p_family_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare d family_dreams;
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  select * into d from family_dreams where family_id = p_family_id and archived_at is null;
  if d.id is null then return null; end if;
  return jsonb_build_object('id', d.id, 'title', d.title, 'icon', d.icon, 'target', d.target, 'reachedAt', d.reached_at,
    'progress', (select coalesce(sum(bal), 0)::int from dream_contributions where dream_id = d.id),
    'contributors', coalesce((select jsonb_agg(jsonb_build_object('memberId', member_id, 'bal', s) order by s desc)
       from (select member_id, sum(bal)::int s from dream_contributions where dream_id = d.id group by member_id) x), '[]'));
end;
$$;

-- ============================================================ 3) Evin Sağlığı
create table public.home_care (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  icon text not null default 'tools',
  every_days int not null check (every_days between 1 and 1095),
  next_due_on date not null,
  last_done_on date,
  last_done_by uuid references public.family_members (id) on delete set null,
  reminded_for date,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index on public.home_care (family_id, next_due_on) where archived_at is null;

create or replace function public.add_home_care(p_family_id uuid, p_title text, p_icon text, p_every_days int, p_next_due_on date)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare t text := btrim(coalesce(p_title, '')); hid uuid;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if char_length(t) not between 1 and 60 then raise exception 'E_BAD_TITLE'; end if;
  if p_every_days is null or p_every_days not between 1 and 1095 or p_next_due_on is null then raise exception 'E_BAD_AMOUNT'; end if;
  if (select count(*) from home_care where family_id = p_family_id and archived_at is null) >= 40 then raise exception 'E_LIMIT_REWARDS'; end if;
  insert into home_care (family_id, title, icon, every_days, next_due_on) values (p_family_id, t, coalesce(p_icon, 'tools'), p_every_days, p_next_due_on)
    returning id into hid;
  return hid;
end;
$$;

-- Yapıldı: sonraki tarih bugünden itibaren yeniden hesaplanır
create or replace function public.done_home_care(p_id uuid)
returns date language plpgsql security definer set search_path = public, private as $$
declare h home_care; today date;
begin
  select * into h from home_care where id = p_id and archived_at is null for update;
  if h.id is null or not private.is_member(h.family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  if not exists (select 1 from family_members where family_id = h.family_id and user_id = auth.uid() and role in ('owner', 'parent', 'teen', 'helper')) then
    raise exception 'E_ADULTS_ONLY';
  end if;
  select (now() at time zone timezone)::date into today from families where id = h.family_id;
  update home_care set last_done_on = today, last_done_by = private.my_member_id(h.family_id), next_due_on = today + h.every_days, reminded_for = null
    where id = h.id;
  return today + h.every_days;
end;
$$;

create or replace function public.remove_home_care(p_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare fid uuid;
begin
  select family_id into fid from home_care where id = p_id;
  if fid is null or not private.is_parent(fid) then raise exception 'E_NOT_PARENT'; end if;
  update home_care set archived_at = now() where id = p_id;
end;
$$;

-- Zamanlanmış iş: 3 gün kala ebeveynlere bir kez hatırlat
create or replace function public.home_care_reminders()
returns int language plpgsql security definer set search_path = public, private as $$
declare h record; n int := 0;
begin
  for h in
    select hc.* from home_care hc join families f on f.id = hc.family_id
    where hc.archived_at is null and hc.next_due_on <= (now() at time zone f.timezone)::date + 3
      and hc.reminded_for is distinct from hc.next_due_on
    for update of hc
  loop
    update home_care set reminded_for = h.next_due_on where id = h.id;
    perform private.notify_parents(h.family_id, 'home_care_due', jsonb_build_object('title', h.title), null);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ============================================================ 4) İyilik Kovanı
create table public.kindness_acts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  kind text not null check (kind in ('recycle', 'donate', 'help_neighbor', 'help_elder', 'nature', 'animal', 'kind_words', 'share')),
  created_at timestamptz not null default now()
);
create index on public.kindness_acts (family_id, created_at desc);

create or replace function public.log_kindness(p_member_id uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare m family_members; kid uuid;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if m.id is null or not private.can_act_as(m.id) then raise exception 'E_NOT_ALLOWED'; end if;
  if (select count(*) from kindness_acts where member_id = m.id and created_at > now() - interval '1 day') >= 10 then raise exception 'E_LIMIT_DAILY'; end if;
  insert into kindness_acts (family_id, member_id, kind) values (m.family_id, m.id, p_kind) returning id into kid;
  return kid;
end;
$$;

-- Bu ayın iyilikleri: aile toplamı ve türlere göre (kişi sıralaması yok)
create or replace function public.kindness_summary(p_family_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare tz text; m_from timestamptz;
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  select timezone into tz from families where id = p_family_id;
  m_from := date_trunc('month', now() at time zone tz) at time zone tz;
  return jsonb_build_object(
    'month', (select count(*)::int from kindness_acts where family_id = p_family_id and created_at >= m_from),
    'total', (select count(*)::int from kindness_acts where family_id = p_family_id),
    'kinds', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*)::int n from kindness_acts
       where family_id = p_family_id and created_at >= m_from group by kind) x), '{}'),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'memberId', member_id, 'kind', kind, 'createdAt', created_at) order by created_at desc)
       from (select * from kindness_acts where family_id = p_family_id order by created_at desc limit 12) x), '[]'));
end;
$$;

-- Birlikte hedefe "iyilik" teması: ilerleme iyiliklerden sayılır
alter table public.challenges drop constraint challenges_theme_check;
alter table public.challenges add constraint challenges_theme_check check (theme in ('teamwork', 'clean_home', 'weekend', 'kitchen', 'green', 'kindness'));

create or replace function public.list_challenges(p_family_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'theme', c.theme, 'target', c.target, 'endsAt', c.ends_at, 'mine', c.creator_id = p_family_id,
      'status', me.status,
      'shared', g.families > 1,
      'progress', coalesce(pr.total, 0), 'ours', coalesce(pr.ours, 0),
      'partners', coalesce((select jsonb_agg(private.alias_of(o.family_id) order by private.alias_of(o.family_id))
                   from challenge_families o where o.challenge_id = c.id and o.family_id <> p_family_id and o.status = 'joined'), '[]'::jsonb)
    ) order by c.ends_at)
    from challenge_families me
    join challenges c on c.id = me.challenge_id
    cross join lateral (select count(*) as families from challenge_families x where x.challenge_id = c.id) g
    left join lateral (
      select count(*) as total, count(*) filter (where q.family_id = p_family_id) as ours from (
        select a.family_id from challenge_families x join task_assignments a on a.family_id = x.family_id
        where c.theme <> 'kindness' and x.challenge_id = c.id and x.status = 'joined' and a.status = 'approved'
          and a.approved_at >= c.starts_at and a.approved_at < c.ends_at and (g.families = 1 or a.verified)
        union all
        select k.family_id from challenge_families x join kindness_acts k on k.family_id = x.family_id
        where c.theme = 'kindness' and x.challenge_id = c.id and x.status = 'joined'
          and k.created_at >= c.starts_at and k.created_at < c.ends_at
      ) q
    ) pr on true
    where me.family_id = p_family_id and c.ends_at > now() - interval '7 days'
  ), '[]'::jsonb);
end;
$$;

-- ============================================================ 5) Beceri Yolu
create table public.member_skills (
  member_id uuid not null references public.family_members (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  skill_id text not null check (skill_id in (
    'wash_hands', 'brush_teeth', 'tidy_toys', 'dress_self', 'set_table', 'water_plants', 'phone_number',
    'make_bed', 'pack_bag', 'sort_laundry', 'make_sandwich', 'load_dishwasher', 'vacuum', 'make_breakfast',
    'handle_money', 'shopping_list', 'use_washer', 'simple_meal', 'plan_week'
  )),
  status text not null check (status in ('learning', 'mastered')),
  updated_by uuid references public.family_members (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (member_id, skill_id)
);

-- "Öğreniyor": kişi kendisi ya da ebeveyn; "Öğrendi": sadece ebeveyn. null = sıfırla
create or replace function public.set_skill(p_member_id uuid, p_skill_id text, p_status text)
returns void language plpgsql security definer set search_path = public, private as $$
declare m family_members; old_status text;
begin
  select * into m from family_members where id = p_member_id and archived_at is null;
  if m.id is null or not private.can_act_as(m.id) then raise exception 'E_NOT_ALLOWED'; end if;
  if p_status = 'mastered' and not private.is_parent(m.family_id) then raise exception 'E_NOT_PARENT'; end if;
  select status into old_status from member_skills where member_id = m.id and skill_id = p_skill_id;
  if p_status is null then
    if old_status = 'mastered' and not private.is_parent(m.family_id) then raise exception 'E_NOT_PARENT'; end if;
    delete from member_skills where member_id = m.id and skill_id = p_skill_id;
    return;
  end if;
  insert into member_skills (member_id, family_id, skill_id, status, updated_by)
    values (m.id, m.family_id, p_skill_id, p_status, private.my_member_id(m.family_id))
    on conflict (member_id, skill_id) do update set status = excluded.status, updated_by = excluded.updated_by, updated_at = now();
  if p_status = 'mastered' and old_status is distinct from 'mastered' then
    perform private.notify_member(m.id, 'skill_mastered', jsonb_build_object('skill', p_skill_id, 'name', m.display_name), null);
  end if;
end;
$$;

-- ============================================================ Güvenlik
alter table public.invisible_work enable row level security;
alter table public.family_meetings enable row level security;
alter table public.family_dreams enable row level security;
alter table public.dream_contributions enable row level security;
alter table public.home_care enable row level security;
alter table public.kindness_acts enable row level security;
alter table public.member_skills enable row level security;
create policy "uyeler gorunmeyen isi gorur" on public.invisible_work for select using (private.is_member(family_id));
create policy "uyeler toplantiyi gorur" on public.family_meetings for select using (private.is_member(family_id));
create policy "uyeler hayali gorur" on public.family_dreams for select using (private.is_member(family_id));
create policy "uyeler katkiyi gorur" on public.dream_contributions for select using (private.is_member(family_id));
create policy "uyeler bakimi gorur" on public.home_care for select using (private.is_member(family_id));
create policy "uyeler iyiligi gorur" on public.kindness_acts for select using (private.is_member(family_id));
create policy "uyeler beceriyi gorur" on public.member_skills for select using (private.is_member(family_id));
revoke insert, update, delete on public.invisible_work, public.family_meetings, public.family_dreams, public.dream_contributions,
  public.home_care, public.kindness_acts, public.member_skills from anon, authenticated;

revoke execute on function private.is_adult_member(uuid) from public, anon, authenticated;
revoke execute on function public.home_care_reminders() from public, anon, authenticated;
grant execute on function public.home_care_reminders() to service_role;
revoke execute on function public.log_invisible(uuid, text, int), public.undo_invisible(uuid), public.mark_meeting(uuid),
  public.fair_share(uuid, int), public.create_dream(uuid, text, text, int), public.archive_dream(uuid),
  public.contribute_dream(uuid, uuid, int), public.dream_status(uuid), public.add_home_care(uuid, text, text, int, date),
  public.done_home_care(uuid), public.remove_home_care(uuid), public.log_kindness(uuid, text), public.kindness_summary(uuid),
  public.set_skill(uuid, text, text) from public, anon;
grant execute on function public.log_invisible(uuid, text, int), public.undo_invisible(uuid), public.mark_meeting(uuid),
  public.fair_share(uuid, int), public.create_dream(uuid, text, text, int), public.archive_dream(uuid),
  public.contribute_dream(uuid, uuid, int), public.dream_status(uuid), public.add_home_care(uuid, text, text, int, date),
  public.done_home_care(uuid), public.remove_home_care(uuid), public.log_kindness(uuid, text), public.kindness_summary(uuid),
  public.set_skill(uuid, text, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.invisible_work, public.family_dreams, public.dream_contributions,
      public.home_care, public.kindness_acts, public.member_skills;
  end if;
end;
$$;

do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'ev-sagligi') then
      perform cron.schedule('ev-sagligi', '0 5 * * *', 'select public.home_care_reminders()');
    end if;
  end if;
end;
$do$;

-- ============================================================ Demo ailelere bu özelliklerin verisi
create or replace function public.seed_sandbox_family_life()
returns int language plpgsql security definer set search_path = public, private as $$
declare f record; m record; i int; n int := 0; did uuid; tz text; today date; kinds text[] := array['planning','appointments','shopping_list','school','meal_plan','care','finance'];
  kind_acts text[] := array['recycle','donate','help_neighbor','help_elder','nature','animal','kind_words','share'];
  skills_by_age text[][] := array[
    array['wash_hands','brush_teeth','tidy_toys','dress_self','set_table','water_plants','phone_number'],
    array['make_bed','pack_bag','sort_laundry','make_sandwich','load_dishwasher','vacuum',null],
    array['make_breakfast','handle_money','shopping_list','use_washer','simple_meal','plan_week',null]];
  lang text; age int; k int;
begin
  perform setseed(0.5151);
  for f in select * from families where sandbox order by created_at loop
    tz := f.timezone; today := (now() at time zone tz)::date;
    lang := case when f.currency = 'EUR' then 'de' when f.currency in ('USD', 'GBP') then 'en' else 'tr' end;
    if exists (select 1 from family_dreams where family_id = f.id) then continue; end if;
    -- Görünmeyen işler: ilk ebeveyn daha çok yüklenir (karnede görülsün)
    i := 0;
    for m in select * from family_members where family_id = f.id and role in ('owner', 'parent') order by created_at loop
      for k in 0 .. 13 loop
        if random() < (case when i = 0 then 0.85 else 0.35 end) then
          insert into invisible_work (family_id, member_id, kind, minutes, created_by, created_at)
            values (f.id, m.id, kinds[1 + floor(random() * 7)::int], (1 + floor(random() * 4)::int) * 15, m.id,
                    ((today - k) + time '20:30') at time zone tz);
        end if;
      end loop;
      i := i + 1;
    end loop;
    if random() < 0.6 then
      insert into family_meetings (family_id, week_start, done_by) values (f.id, private.week_start(f.id) - 7,
        (select id from family_members where family_id = f.id and role = 'owner')) on conflict do nothing;
    end if;
    -- Aile hayali ve katkılar
    insert into family_dreams (family_id, title, icon, target, created_by, created_at)
      values (f.id, case lang when 'de' then 'Ausflug in den Zoo' when 'en' then 'Beach day' else 'Hafta sonu pikniği' end, 'heart',
              300, (select id from family_members where family_id = f.id and role = 'owner'), now() - interval '10 days')
      returning id into did;
    for m in select * from family_members where family_id = f.id order by created_at loop
      k := least(private.member_balance(m.id), 10 + floor(random() * 40)::int);
      if k > 0 then
        insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_by, created_at)
          values (f.id, m.id, 'dream_contribution', -k, -k, 'dream', did, 'dream', m.id, now());
        insert into dream_contributions (dream_id, family_id, member_id, bal, created_at) values (did, f.id, m.id, k, now());
      end if;
    end loop;
    -- Evin sağlığı
    insert into home_care (family_id, title, icon, every_days, next_due_on, last_done_on) values
      (f.id, case lang when 'de' then 'Heizungswartung' when 'en' then 'Boiler service' else 'Kombi bakımı' end, 'tools', 365, today + 40, today - 325),
      (f.id, case lang when 'de' then 'Klimafilter reinigen' when 'en' then 'Clean AC filter' else 'Klima filtresi' end, 'spray', 90, today - 2, today - 92),
      (f.id, case lang when 'de' then 'Waschmaschine entkalken' when 'en' then 'Descale washing machine' else 'Çamaşır makinesi kireç' end, 'laundry', 30, today + 2, today - 28),
      (f.id, case lang when 'de' then 'Rauchmelder-Batterie' when 'en' then 'Smoke alarm battery' else 'Duman dedektörü pili' end, 'bulb', 180, today + 120, today - 60);
    -- İyilikler (son 3 hafta)
    for m in select * from family_members where family_id = f.id order by created_at loop
      for k in 0 .. 20 loop
        if random() < 0.25 then
          insert into kindness_acts (family_id, member_id, kind, created_at)
            values (f.id, m.id, kind_acts[1 + floor(random() * 8)::int], ((today - k) + time '17:00') at time zone tz);
        end if;
      end loop;
    end loop;
    -- Beceri yolu: yaşa göre öğrenilmiş ve öğrenilen beceriler
    for m in select * from family_members where family_id = f.id and role in ('child', 'teen') loop
      age := extract(year from now())::int - coalesce(m.birth_year, 2015);
      for k in 1 .. 3 loop
        for i in 1 .. array_length(skills_by_age[k:k], 2) loop
          continue when skills_by_age[k][i] is null;
          if age >= 4 + (k - 1) * 4 and random() < 0.75 then
            insert into member_skills (member_id, family_id, skill_id, status)
              values (m.id, f.id, skills_by_age[k][i], case when age >= 6 + (k - 1) * 4 then 'mastered' else 'learning' end)
              on conflict do nothing;
          end if;
        end loop;
      end loop;
    end loop;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.seed_sandbox_family_life() from public, anon, authenticated;
grant execute on function public.seed_sandbox_family_life() to service_role;

-- ============================================================ Doğrulama düzeltmesi
-- Lig kontrolü: gerçek bir aile demo ailesiyle aynı takma adı alabilir; her satırın demo aile olduğu doğrulanır.
create or replace function public.check_sandbox()
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  f record; w date; v boolean; exp record; got record; fails jsonb := '[]'; checks int := 0; m record;
  owner uuid; lt jsonb; ch jsonb; e record; c record; streak int; dday date; today date; days date[];
begin
  for f in select * from families where sandbox order by created_at loop
    today := (now() at time zone f.timezone)::date;
    -- 1) Kovan Puanı: bu hafta ve geçen hafta, tüm ve doğrulanmış görevlerle
    foreach v in array array[false, true] loop
      foreach w in array array[private.week_start(f.id), private.week_start(f.id) - 7] loop
        with sub as (
          select a.id, a.assignee_id, a.verified, a.approved_at,
                 coalesce((select max(s.created_at) from submissions s where s.assignment_id = a.id), a.approved_at) as done_at
          from task_assignments a where a.family_id = f.id and a.status = 'approved' and a.assignee_id is not null
        ), wk as (
          select assignee_id, (done_at at time zone f.timezone)::date as day from sub
          where (done_at at time zone f.timezone)::date >= w and (done_at at time zone f.timezone)::date < w + 7
            and (not v or verified)
        ), per_day as (
          select assignee_id, day, case when v then least(count(*), 3) else count(*) end as cnt from wk group by assignee_id, day
        ), totals as (
          select coalesce(sum(cnt), 0)::int as done, count(distinct assignee_id)::int as people, count(distinct day)::int as days from per_day
        ), missed as (
          select count(*)::int as n from task_assignments a where a.family_id = f.id and a.status in ('expired', 'penalized', 'unclaimed')
            and (a.due_at at time zone f.timezone)::date >= w and (a.due_at at time zone f.timezone)::date < w + 7
        ), members as (
          select count(*)::int as n from family_members fm where fm.family_id = f.id and fm.archived_at is null and fm.role <> 'helper'
        )
        select t.done, round((50 * (case when t.done + mi.n = 0 then 0 else t.done::numeric / (t.done + mi.n) end)
                     + 30 * (case when me.n = 0 then 0 else least(1, t.people::numeric / me.n) end)
                     + 20 * least(1, t.days::numeric / greatest(1, least(7, today - w + 1))))
                     * least(1, t.done / 5.0))::int as score
          into exp from totals t, missed mi, members me;
        select * into got from private.score_calc(f.id, w, v);
        checks := checks + 1;
        if got.score <> exp.score or got.done <> exp.done then
          fails := fails || jsonb_build_object('check', 'kovan_puani', 'family', f.league_alias, 'week', w, 'verified', v,
            'expected', jsonb_build_object('score', exp.score, 'done', exp.done), 'actual', jsonb_build_object('score', got.score, 'done', got.done));
        end if;
      end loop;
    end loop;
    -- Doğrulanmış puan tüm puandan büyük olamaz
    checks := checks + 1;
    if (select score from private.score_calc(f.id, private.week_start(f.id), true)) > (select score from private.score_calc(f.id, private.week_start(f.id), false)) then
      fails := fails || jsonb_build_object('check', 'dogrulanmis_buyuk', 'family', f.league_alias);
    end if;

    -- 2) Doğrulama sebepleri kurallara uyuyor mu
    checks := checks + 1;
    if exists (
      select 1 from task_assignments a
      join lateral (select * from submissions s where s.assignment_id = a.id order by s.created_at desc limit 1) s on true
      where a.family_id = f.id and a.status = 'approved' and a.verified
        and (s.photo_path is null or s.created_at - a.created_at < interval '15 minutes' or a.decided_by = a.assignee_id
             or exists (select 1 from submissions x where x.family_id = f.id and x.photo_hash = s.photo_hash and x.assignment_id <> a.id
                        and x.created_at < s.created_at))
    ) then
      fails := fails || jsonb_build_object('check', 'hatali_dogrulama', 'family', f.league_alias);
    end if;

    for m in select * from family_members where family_id = f.id loop
      -- 3) Kavanoz: özet = defter toplamı, bakiye hiçbir an eksiye düşmemiş
      checks := checks + 1;
      if (select balance from member_stats_internal(m.id)) <> (select coalesce(sum(bal_delta), 0)::int from ledger_entries where member_id = m.id)
         or exists (select 1 from (select sum(bal_delta) over (order by created_at, id) as running from ledger_entries where member_id = m.id) r where running < 0) then
        fails := fails || jsonb_build_object('check', 'kavanoz', 'family', f.league_alias, 'member', m.display_name);
      end if;
      -- 4) Seri: bugünden (bugün boşsa dünden) geriye sayarak
      days := array(select distinct (coalesce((select max(s.created_at) from submissions s where s.assignment_id = l.ref_id), l.created_at)
                     at time zone f.timezone)::date from ledger_entries l where l.member_id = m.id and l.kind = 'task_reward');
      streak := 0;
      dday := case when today = any (days) then today else today - 1 end;
      while dday = any (days) loop streak := streak + 1; dday := dday - 1; end loop;
      checks := checks + 1;
      if streak <> (select current_streak from private.member_streak(m.id)) then
        fails := fails || jsonb_build_object('check', 'seri', 'family', f.league_alias, 'member', m.display_name,
          'expected', streak, 'actual', (select current_streak from private.member_streak(m.id)));
      end if;
      -- 5) Rozet: hak edilen "ilk görev" ve "3 gün" rozetleri verilmiş mi
      checks := checks + 1;
      if (exists (select 1 from ledger_entries where member_id = m.id and kind = 'task_reward')
          and not exists (select 1 from member_badges where member_id = m.id and badge = 'first_task'))
         or (streak >= 3 and not exists (select 1 from member_badges where member_id = m.id and badge = 'streak_3')
             and (select current_streak from private.member_streak(m.id)) >= 3) then
        fails := fails || jsonb_build_object('check', 'rozet', 'family', f.league_alias, 'member', m.display_name);
      end if;
    end loop;

    -- 6) Etkinlik ilerlemesi
    for e in select * from social_events loop
      checks := checks + 1;
      if private.event_progress(f.id, e.id) <> (select count(*)::int from task_assignments a where a.family_id = f.id and a.status = 'approved'
            and (a.approved_at at time zone f.timezone)::date between e.starts_on and e.ends_on) then
        fails := fails || jsonb_build_object('check', 'etkinlik', 'family', f.league_alias, 'event', e.id);
      end if;
    end loop;

    -- 7) Birlikte hedef ilerlemesi ve lig (ailenin ebeveyni olarak sorulur)
    select fm.user_id into owner from family_members fm where fm.family_id = f.id and fm.role = 'owner';
    perform set_config('request.jwt.claim.sub', owner::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
    for c in select x.value as j from jsonb_array_elements(public.list_challenges(f.id)) x loop
      checks := checks + 1;
      if (c.j->>'progress')::int <> (
        select count(*)::int from challenges cc join challenge_families cf on cf.challenge_id = cc.id and cf.status = 'joined'
        join task_assignments a on a.family_id = cf.family_id and a.status = 'approved'
          and a.approved_at >= cc.starts_at and a.approved_at < cc.ends_at
        where cc.id = (c.j->>'id')::uuid and (not (c.j->>'shared')::boolean or a.verified)) then
        fails := fails || jsonb_build_object('check', 'birlikte_hedef', 'family', f.league_alias, 'challenge', c.j->>'theme');
      end if;
    end loop;
    if f.visibility = 'league' then
      lt := public.league_table(f.id);
      checks := checks + 1;
      -- Sıra puana göre azalan, yalnızca demo aileler, en fazla 10 satır
      if jsonb_array_length(lt->'top') > 10
         or exists (select 1 from jsonb_array_elements(lt->'top') x where not exists (
                      select 1 from families y where y.sandbox and y.visibility = 'league' and y.league_alias = x->>'alias'))
         or exists (select 1 from jsonb_array_elements(lt->'top') with ordinality a(x, i)
                    join jsonb_array_elements(lt->'top') with ordinality b(y, k) on k = i + 1
                    where (x->>'score')::int < (y->>'score')::int) then
        fails := fails || jsonb_build_object('check', 'lig', 'family', f.league_alias);
      end if;
    end if;
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '', true);
  end loop;
  return jsonb_build_object('families', (select count(*) from families where sandbox), 'checks', checks, 'failures', fails);
end;
$$;
