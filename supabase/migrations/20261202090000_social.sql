-- 5. adım öncesi sosyal ağ: aile skoru (Kovan Puanı), doğrulanmış görev (sahte onaya karşı),
-- dost kovanlar, hazır tebrikler, birlikte hedefler, mevsimlik etkinlikler, ilk 10 ligi.
--
-- Çocuk güvenliği kuralları (veritabanında zorlanır):
--   * Başka aileler yalnızca kovanın takma adını ve puanını görür. Kişi adı, yaş, fotoğraf ASLA gitmez.
--   * Sosyal alan kapalı başlar; ancak bir ebeveyn Kovan Sözü'nü kabul ederek açar.
--   * Bir ailenin dışına serbest metin gönderilemez (takma ad dışında); tepkiler ve hedefler hazır seçeneklerdir.
--   * Kişi (çocuk) bazında sıralama yoktur.

-- ============================================================ Bildirim türleri
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'task_assigned', 'task_open', 'task_claimed', 'proof_submitted', 'task_approved',
  'task_redo', 'due_soon', 'task_penalized', 'member_joined',
  'reward_requested', 'reward_approved', 'reward_rejected', 'bonus_received', 'badge_earned', 'goal_reached',
  'friend_request', 'friend_accepted', 'hive_cheer', 'challenge_invite', 'event_completed'
));

-- ============================================================ Kovanın sosyal ayarları
alter table public.families add column social_consent_at timestamptz;
alter table public.families add column social_consent_by uuid references public.family_members (id) on delete set null;
alter table public.families add column hive_code text unique;
create unique index families_alias_unique on public.families (lower(league_alias)) where social_consent_at is not null;

-- Görünürlük ve takma ad yalnızca onay kontrolü yapan fonksiyondan değişir
update public.families set visibility = 'private', league_alias = null;
revoke update on public.families from anon, authenticated;
grant update (name, currency, bal_rate, penalties_enabled, timezone) on public.families to authenticated;

-- ============================================================ Doğrulanmış görev (sahte onaya karşı)
-- Aile içi puanda tüm onaylar sayılır. Başka ailelerin gördüğü puanda yalnızca "doğrulanmış" görevler sayılır.
alter table public.task_assignments add column approved_at timestamptz;
alter table public.task_assignments add column verified boolean not null default false;
alter table public.task_assignments add column verify_reason text
  check (verify_reason in ('no_photo', 'too_fast', 'self_approved', 'reused_photo', 'ai_rejected'));
alter table public.submissions add column photo_hash text;
create index on public.submissions (family_id, photo_hash) where photo_hash is not null;
create index on public.task_assignments (family_id, approved_at) where status = 'approved';

update public.task_assignments a set approved_at = coalesce(
  (select max(l.created_at) from public.ledger_entries l where l.ref_id = a.id and l.kind = 'task_reward'), a.due_at)
  where a.status = 'approved';

-- Fotoğrafın parmak izi depolamadan okunur (istemciye güvenilmez)
create or replace function private.on_submission_hash()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.photo_hash := (select o.metadata ->> 'eTag' from storage.objects o where o.bucket_id = 'proofs' and o.name = new.photo_path limit 1);
  return new;
end;
$$;
create trigger submission_hash before insert on public.submissions
  for each row execute function private.on_submission_hash();

create or replace function private.on_assignment_verify()
returns trigger language plpgsql security definer set search_path = public, private as $$
declare s submissions; verdict text; reason text;
begin
  if new.status <> 'approved' or old.status = 'approved' then return new; end if;
  new.approved_at := now();
  select * into s from submissions where assignment_id = new.id order by created_at desc limit 1;
  if s.id is null or s.photo_path is null
     or not exists (select 1 from storage.objects o where o.bucket_id = 'proofs' and o.name = s.photo_path) then
    reason := 'no_photo';
  elsif s.created_at - new.created_at < interval '15 minutes' then
    reason := 'too_fast';
  elsif private.my_member_id(new.family_id) = new.assignee_id then
    reason := 'self_approved';
  elsif s.photo_hash is not null and exists (
    select 1 from submissions x where x.family_id = new.family_id and x.photo_hash = s.photo_hash and x.assignment_id <> new.id
  ) then
    reason := 'reused_photo';
  else
    select c.verdict into verdict from ai_checks c where c.submission_id = s.id order by c.created_at desc limit 1;
    if verdict is not null and verdict <> 'done' then reason := 'ai_rejected'; end if;
  end if;
  new.verified := reason is null;
  new.verify_reason := reason;
  return new;
end;
$$;
create trigger assignment_verify before update of status on public.task_assignments
  for each row execute function private.on_assignment_verify();

-- ============================================================ Kovan Puanı (0–100, baldan bağımsız)
-- 50: verilen görevlerin ne kadarı bitti · 30: evdeki herkes katıldı mı · 20: kaç gün görev yapıldı.
-- 5'ten az görevde puan orantılı küçülür ve sıralamaya girilmez.
-- p_verified: yalnızca doğrulanmış görevler, kişi başı günde en fazla 3.
create or replace function private.week_start(p_family_id uuid)
returns date language sql stable security definer set search_path = public as $$
  select date_trunc('week', now() at time zone f.timezone)::date from families f where f.id = p_family_id;
$$;

create or replace function private.score_calc(p_family_id uuid, p_week date, p_verified boolean)
returns table (score int, done int, missed int, completion int, participation int, active_days int, ranked boolean)
language plpgsql stable security definer set search_path = public as $$
declare tz text; t_from timestamptz; t_to timestamptz; n_done int; n_people int; n_days int; n_missed int; n_members int; elapsed int;
  c numeric; p numeric; d numeric;
begin
  select f.timezone into tz from families f where f.id = p_family_id;
  t_from := p_week::timestamp at time zone tz;
  t_to := (p_week + 7)::timestamp at time zone tz;

  with eff as (
    select a.assignee_id, a.verified,
           coalesce((select max(s.created_at) from submissions s where s.assignment_id = a.id), a.approved_at) as done_at
    from task_assignments a
    where a.family_id = p_family_id and a.status = 'approved' and a.assignee_id is not null
      and a.approved_at >= t_from and a.approved_at < t_to + interval '7 days'
  ), inweek as (
    select assignee_id, (done_at at time zone tz)::date as day,
           row_number() over (partition by assignee_id, (done_at at time zone tz)::date order by done_at) as nth
    from eff where done_at >= t_from and done_at < t_to and (not p_verified or verified)
  )
  select count(*)::int, count(distinct assignee_id)::int, count(distinct day)::int
    into n_done, n_people, n_days
    from inweek where not p_verified or nth <= 3;

  select count(*)::int into n_missed from task_assignments a
    where a.family_id = p_family_id and a.status in ('expired', 'penalized', 'unclaimed')
      and a.due_at >= t_from and a.due_at < t_to;
  select count(*)::int into n_members from family_members m
    where m.family_id = p_family_id and m.archived_at is null and m.role <> 'helper';

  elapsed := greatest(1, least(7, (now() at time zone tz)::date - p_week + 1));
  c := case when n_done + n_missed = 0 then 0 else n_done::numeric / (n_done + n_missed) end;
  p := case when n_members = 0 then 0 else least(1, n_people::numeric / n_members) end;
  d := least(1, n_days::numeric / elapsed);

  return query select
    round((50 * c + 30 * p + 20 * d) * least(1, n_done / 5.0))::int,
    n_done, n_missed, round(100 * c)::int, round(100 * p)::int, n_days, n_done >= 5;
end;
$$;

-- Ailenin kendi puanı: bu hafta, geçen hafta, doğrulanmış puan ve sayılmayanların sebebi
create or replace function public.family_score(p_family_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare w date; cur record; prev record; ver record; reasons jsonb; tz text;
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  w := private.week_start(p_family_id);
  select timezone into tz from families where id = p_family_id;
  select * into cur from private.score_calc(p_family_id, w, false);
  select * into prev from private.score_calc(p_family_id, w - 7, false);
  select * into ver from private.score_calc(p_family_id, w, true);
  select coalesce(jsonb_object_agg(r, n), '{}') into reasons from (
    select verify_reason as r, count(*) as n from task_assignments
    where family_id = p_family_id and status = 'approved' and verify_reason is not null
      and approved_at >= w::timestamp at time zone tz
    group by verify_reason
  ) x;
  return jsonb_build_object(
    'score', cur.score, 'previous', prev.score, 'done', cur.done, 'missed', cur.missed,
    'completion', cur.completion, 'participation', cur.participation, 'activeDays', cur.active_days,
    'verifiedScore', ver.score, 'verifiedDone', ver.done, 'ranked', ver.ranked, 'unverified', reasons);
end;
$$;

-- Lig tablosu için önbellek (başka aileler yalnızca buradan okunur)
create table public.family_week_scores (
  family_id uuid not null references public.families (id) on delete cascade,
  week_start date not null,
  score int not null,
  done int not null,
  ranked boolean not null,
  updated_at timestamptz not null default now(),
  primary key (family_id, week_start)
);
create index on public.family_week_scores (week_start, score desc) where ranked;
alter table public.family_week_scores enable row level security;
revoke all on public.family_week_scores from anon, authenticated;

create or replace function private.refresh_score(p_family_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare w date := private.week_start(p_family_id); s record;
begin
  select * into s from private.score_calc(p_family_id, w, true);
  insert into family_week_scores (family_id, week_start, score, done, ranked)
    values (p_family_id, w, s.score, s.done, s.ranked)
    on conflict (family_id, week_start) do update set score = excluded.score, done = excluded.done, ranked = excluded.ranked, updated_at = now();
end;
$$;

create or replace function public.refresh_social_scores()
returns void language plpgsql security definer set search_path = public, private as $$
begin
  perform private.refresh_score(f.id) from families f where f.social_consent_at is not null;
end;
$$;

-- ============================================================ Sosyal alanı açma / kapatma
create or replace function private.social_on(p_family_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from families where id = p_family_id and social_consent_at is not null);
$$;

create or replace function private.alias_of(p_family_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select league_alias from families where id = p_family_id;
$$;

create or replace function public.save_social(p_family_id uuid, p_alias text, p_league boolean, p_accept boolean)
returns void language plpgsql security definer set search_path = public, private as $$
declare a text := regexp_replace(btrim(coalesce(p_alias, '')), '\s+', ' ', 'g'); f families; code text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  select * into f from families where id = p_family_id for update;
  if f.social_consent_at is null and not coalesce(p_accept, false) then raise exception 'E_CONSENT_REQUIRED'; end if;
  -- Takma ad: kişisel iletişim bilgisi taşımasın
  if char_length(a) not between 3 and 24 or a ~* '(@|https?:|www\.|[0-9]{4,})' then raise exception 'E_BAD_ALIAS'; end if;
  if exists (select 1 from families where lower(league_alias) = lower(a) and social_consent_at is not null and id <> f.id) then
    raise exception 'E_ALIAS_TAKEN';
  end if;
  code := f.hive_code;
  while code is null loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '') into code from generate_series(1, 6);
    if exists (select 1 from families where hive_code = code) then code := null; end if;
  end loop;
  update families set league_alias = a, visibility = case when p_league then 'league' else 'private' end,
    social_consent_at = coalesce(social_consent_at, now()),
    social_consent_by = coalesce(social_consent_by, private.my_member_id(p_family_id)),
    hive_code = code
    where id = f.id;
  perform private.refresh_score(f.id);
end;
$$;

-- ============================================================ Dost kovanlar
create table public.hive_links (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.families (id) on delete cascade,
  addressee_id uuid not null references public.families (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);
create unique index hive_links_pair on public.hive_links (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index on public.hive_links (addressee_id);
alter table public.hive_links enable row level security;
create policy "iki kovanin uyeleri baglantiyi gorur" on public.hive_links for select
  using (private.is_member(requester_id) or private.is_member(addressee_id));
revoke insert, update, delete on public.hive_links from anon, authenticated;

create table public.hive_cheers (
  from_family_id uuid not null references public.families (id) on delete cascade,
  to_family_id uuid not null references public.families (id) on delete cascade,
  week_start date not null,
  kind text not null check (kind in ('bravo', 'applause', 'heart', 'strong')),
  created_at timestamptz not null default now(),
  primary key (from_family_id, to_family_id, week_start, kind)
);
create index on public.hive_cheers (to_family_id, week_start);
alter table public.hive_cheers enable row level security;
create policy "iki kovanin uyeleri tebrigi gorur" on public.hive_cheers for select
  using (private.is_member(from_family_id) or private.is_member(to_family_id));
revoke insert, update, delete on public.hive_cheers from anon, authenticated;

create or replace function private.are_friends(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from hive_links where status = 'accepted'
    and ((requester_id = p_a and addressee_id = p_b) or (requester_id = p_b and addressee_id = p_a)));
$$;

create or replace function public.request_friend(p_family_id uuid, p_code text)
returns void language plpgsql security definer set search_path = public, private as $$
declare other uuid; l hive_links;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if not private.social_on(p_family_id) then raise exception 'E_SOCIAL_OFF'; end if;
  select id into other from families where hive_code = upper(btrim(p_code)) and social_consent_at is not null;
  if other is null then raise exception 'E_INVALID_HIVE_CODE'; end if;
  if other = p_family_id then raise exception 'E_OWN_HIVE_CODE'; end if;
  select * into l from hive_links where (requester_id = p_family_id and addressee_id = other) or (requester_id = other and addressee_id = p_family_id);
  if l.id is not null then
    -- Karşı taraf zaten istek göndermişse iki taraf da istiyor demektir
    if l.status = 'pending' and l.addressee_id = p_family_id then
      update hive_links set status = 'accepted' where id = l.id;
      perform private.notify_parents(other, 'friend_accepted', jsonb_build_object('name', private.alias_of(p_family_id)), null);
      return;
    end if;
    raise exception 'E_ALREADY_FRIENDS';
  end if;
  if (select count(*) from hive_links where requester_id = p_family_id or addressee_id = p_family_id) >= 30 then
    raise exception 'E_LIMIT_FRIENDS';
  end if;
  insert into hive_links (requester_id, addressee_id) values (p_family_id, other);
  perform private.notify_parents(other, 'friend_request', jsonb_build_object('name', private.alias_of(p_family_id)), null);
end;
$$;

create or replace function public.respond_friend(p_link_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public, private as $$
declare l hive_links;
begin
  select * into l from hive_links where id = p_link_id for update;
  if l.id is null or not private.is_parent(l.addressee_id) then raise exception 'E_NOT_ALLOWED'; end if;
  if l.status <> 'pending' then raise exception 'E_WRONG_STATE'; end if;
  if p_accept then
    if not private.social_on(l.addressee_id) then raise exception 'E_SOCIAL_OFF'; end if;
    update hive_links set status = 'accepted' where id = l.id;
    perform private.notify_parents(l.requester_id, 'friend_accepted', jsonb_build_object('name', private.alias_of(l.addressee_id)), null);
  else
    delete from hive_links where id = l.id;
  end if;
end;
$$;

create or replace function public.remove_friend(p_link_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare l hive_links;
begin
  select * into l from hive_links where id = p_link_id for update;
  if l.id is null or not (private.is_parent(l.requester_id) or private.is_parent(l.addressee_id)) then raise exception 'E_NOT_ALLOWED'; end if;
  delete from hive_cheers where (from_family_id = l.requester_id and to_family_id = l.addressee_id)
    or (from_family_id = l.addressee_id and to_family_id = l.requester_id);
  delete from hive_links where id = l.id;
end;
$$;

create or replace function public.send_cheer(p_family_id uuid, p_to_family_id uuid, p_kind text)
returns void language plpgsql security definer set search_path = public, private as $$
declare w date; n int;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if not private.are_friends(p_family_id, p_to_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  w := private.week_start(p_to_family_id);
  insert into hive_cheers (from_family_id, to_family_id, week_start, kind) values (p_family_id, p_to_family_id, w, p_kind)
    on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    perform private.notify_parents(p_to_family_id, 'hive_cheer', jsonb_build_object('name', private.alias_of(p_family_id), 'cheer', p_kind), null);
  end if;
end;
$$;

-- ============================================================ Birlikte hedefler (kaybeden yok)
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.families (id) on delete cascade,
  theme text not null check (theme in ('teamwork', 'clean_home', 'weekend', 'kitchen', 'green')),
  target int not null check (target between 5 and 500),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.challenge_families (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'joined')),
  primary key (challenge_id, family_id)
);
create index on public.challenge_families (family_id);
alter table public.challenges enable row level security;
alter table public.challenge_families enable row level security;
revoke all on public.challenges, public.challenge_families from anon, authenticated;

create or replace function public.create_challenge(p_family_id uuid, p_theme text, p_target int, p_days int, p_friend_ids uuid[])
returns uuid language plpgsql security definer set search_path = public, private as $$
declare cid uuid; fid uuid; friends uuid[] := coalesce(p_friend_ids, '{}');
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if p_target is null or p_target not between 5 and 500 or p_days is null or p_days not between 3 and 30 then raise exception 'E_BAD_AMOUNT'; end if;
  if cardinality(friends) > 10 then raise exception 'E_LIMIT_FRIENDS'; end if;
  foreach fid in array friends loop
    if not private.are_friends(p_family_id, fid) then raise exception 'E_NOT_ALLOWED'; end if;
  end loop;
  if (select count(*) from challenge_families cf join challenges c on c.id = cf.challenge_id
      where cf.family_id = p_family_id and cf.status = 'joined' and c.ends_at > now()) >= 3 then
    raise exception 'E_LIMIT_CHALLENGES';
  end if;
  insert into challenges (creator_id, theme, target, ends_at) values (p_family_id, p_theme, p_target, now() + make_interval(days => p_days))
    returning id into cid;
  insert into challenge_families values (cid, p_family_id, 'joined');
  foreach fid in array friends loop
    insert into challenge_families values (cid, fid, 'invited') on conflict do nothing;
    perform private.notify_parents(fid, 'challenge_invite', jsonb_build_object('name', private.alias_of(p_family_id)), null);
  end loop;
  return cid;
end;
$$;

-- p_join = true: daveti kabul et. false: daveti reddet ya da hedeften ayrıl.
create or replace function public.respond_challenge(p_challenge_id uuid, p_family_id uuid, p_join boolean)
returns void language plpgsql security definer set search_path = public, private as $$
declare c challenges; cf challenge_families;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  select * into cf from challenge_families where challenge_id = p_challenge_id and family_id = p_family_id for update;
  if not found then raise exception 'E_NOT_FOUND'; end if;
  select * into c from challenges where id = p_challenge_id;
  if p_join then
    if c.ends_at <= now() then raise exception 'E_WRONG_STATE'; end if;
    if not private.are_friends(p_family_id, c.creator_id) then raise exception 'E_NOT_ALLOWED'; end if;
    update challenge_families set status = 'joined' where challenge_id = c.id and family_id = p_family_id;
  elsif c.creator_id = p_family_id then
    delete from challenges where id = c.id;
  else
    delete from challenge_families where challenge_id = c.id and family_id = p_family_id;
  end if;
end;
$$;

-- Tek aile: tüm onaylı görevler. Birden çok aile: yalnızca doğrulanmış görevler.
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
      select count(*) as total, count(*) filter (where a.family_id = p_family_id) as ours
      from challenge_families x join task_assignments a on a.family_id = x.family_id
      where x.challenge_id = c.id and x.status = 'joined' and a.status = 'approved'
        and a.approved_at >= c.starts_at and a.approved_at < c.ends_at and (g.families = 1 or a.verified)
    ) pr on true
    where me.family_id = p_family_id and c.ends_at > now() - interval '7 days'
  ), '[]'::jsonb);
end;
$$;

-- ============================================================ Mevsimlik etkinlikler
create table public.social_events (
  id text primary key,
  starts_on date not null,
  ends_on date not null,
  target int not null check (target > 0),
  check (ends_on >= starts_on)
);
alter table public.social_events enable row level security;
create policy "herkes etkinlikleri gorur" on public.social_events for select to authenticated using (true);
revoke insert, update, delete on public.social_events from anon, authenticated;
insert into public.social_events (id, starts_on, ends_on, target) values
  ('december_2026', '2026-12-01', '2026-12-19', 20),
  ('newyear_2027', '2026-12-20', '2027-01-05', 15),
  ('spring_2027', '2027-03-20', '2027-04-18', 30);

create table public.family_awards (
  family_id uuid not null references public.families (id) on delete cascade,
  event_id text not null references public.social_events (id) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (family_id, event_id)
);
alter table public.family_awards enable row level security;
create policy "uyeler aile odullerini gorur" on public.family_awards for select using (private.is_member(family_id));
revoke insert, update, delete on public.family_awards from anon, authenticated;

create or replace function private.event_progress(p_family_id uuid, p_event_id text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int
  from social_events e join families f on f.id = p_family_id
  join task_assignments a on a.family_id = f.id and a.status = 'approved'
    and (a.approved_at at time zone f.timezone)::date between e.starts_on and e.ends_on
  where e.id = p_event_id;
$$;

create or replace function private.on_assignment_event()
returns trigger language plpgsql security definer set search_path = public, private as $$
declare e record; today date; n int;
begin
  if new.status <> 'approved' or old.status = 'approved' then return new; end if;
  select (now() at time zone timezone)::date into today from families where id = new.family_id;
  for e in select * from social_events where today between starts_on and ends_on loop
    if private.event_progress(new.family_id, e.id) >= e.target then
      insert into family_awards (family_id, event_id) values (new.family_id, e.id) on conflict do nothing;
      get diagnostics n = row_count;
      if n > 0 then
        perform private.notify_parents(new.family_id, 'event_completed', jsonb_build_object('event', e.id), null);
      end if;
    end if;
  end loop;
  return new;
end;
$$;
create trigger assignment_event after update of status on public.task_assignments
  for each row execute function private.on_assignment_event();

create or replace function public.list_events(p_family_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare today date;
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  select (now() at time zone timezone)::date into today from families where id = p_family_id;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'startsOn', e.starts_on, 'endsOn', e.ends_on, 'target', e.target,
      'active', today between e.starts_on and e.ends_on,
      'progress', private.event_progress(p_family_id, e.id),
      'earned', exists (select 1 from family_awards w where w.family_id = p_family_id and w.event_id = e.id)
    ) order by e.starts_on)
    from social_events e
    where e.ends_on >= today - 7 and e.starts_on <= today + 60
       or exists (select 1 from family_awards w where w.family_id = p_family_id and w.event_id = e.id)
  ), '[]'::jsonb);
end;
$$;

-- ============================================================ Dost listesi, ayarlar ve ilk 10
create or replace function public.social_overview(p_family_id uuid)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare f families; parent boolean; w date;
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  select * into f from families where id = p_family_id;
  parent := private.is_parent(p_family_id);
  w := private.week_start(p_family_id);
  return jsonb_build_object(
    'enabled', f.social_consent_at is not null,
    'alias', f.league_alias,
    'league', f.visibility = 'league',
    'code', case when parent then f.hive_code end,
    'cheers', coalesce((select jsonb_object_agg(kind, n) from (
        select kind, count(*) as n from hive_cheers where to_family_id = f.id and week_start = w group by kind) c), '{}'::jsonb),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'linkId', l.id, 'familyId', o.id, 'alias', o.league_alias, 'status', l.status,
        'incoming', l.addressee_id = f.id,
        'score', case when l.status = 'accepted' then s.score end,
        'sent', coalesce((select jsonb_agg(h.kind) from hive_cheers h
                  where h.from_family_id = f.id and h.to_family_id = o.id and h.week_start = private.week_start(o.id)), '[]'::jsonb)
      ) order by l.status desc, s.score desc nulls last, o.league_alias)
      from hive_links l
      join families o on o.id = case when l.requester_id = f.id then l.addressee_id else l.requester_id end
      left join lateral private.score_calc(o.id, private.week_start(o.id), true) s on l.status = 'accepted'
      where (l.requester_id = f.id or l.addressee_id = f.id) and (l.status = 'accepted' or parent)
    ), '[]'::jsonb));
end;
$$;

-- İlk 10 ve ailenin kendi sırası. Yalnızca takma ad ve puan döner.
create or replace function public.league_table(p_family_id uuid)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare f families; w date; result jsonb;
begin
  if not private.is_member(p_family_id) then raise exception 'E_NOT_ALLOWED'; end if;
  select * into f from families where id = p_family_id;
  if f.social_consent_at is null or f.visibility <> 'league' then raise exception 'E_SOCIAL_OFF'; end if;
  perform private.refresh_score(f.id);
  w := private.week_start(f.id);
  with ranked as (
    select s.family_id, x.league_alias as alias, s.score,
           rank() over (order by s.score desc, s.done desc)::int as position
    from family_week_scores s join families x on x.id = s.family_id
    where s.week_start = w and s.ranked and x.visibility = 'league' and x.social_consent_at is not null
  )
  select jsonb_build_object(
    'total', (select count(*) from ranked),
    'top', coalesce((select jsonb_agg(jsonb_build_object('position', position, 'alias', alias, 'score', score, 'me', family_id = f.id)
             order by position, alias) from (select * from ranked order by position, alias limit 10) t), '[]'::jsonb),
    'me', (select jsonb_build_object('position', position, 'alias', alias, 'score', score, 'me', true) from ranked where family_id = f.id)
  ) into result;
  return result;
end;
$$;

create or replace function public.disable_social(p_family_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  delete from hive_cheers where from_family_id = p_family_id or to_family_id = p_family_id;
  delete from hive_links where requester_id = p_family_id or addressee_id = p_family_id;
  -- Başkalarıyla ortak hedeflerden çıkılır; yalnız aileye ait hedefler kalır
  delete from challenges c where c.creator_id = p_family_id
    and exists (select 1 from challenge_families x where x.challenge_id = c.id and x.family_id <> p_family_id);
  delete from challenge_families cf using challenges c
    where cf.challenge_id = c.id and cf.family_id = p_family_id and c.creator_id <> p_family_id;
  delete from family_week_scores where family_id = p_family_id;
  update families set social_consent_at = null, social_consent_by = null, visibility = 'private', league_alias = null, hive_code = null
    where id = p_family_id;
end;
$$;

-- ============================================================ İzinler
revoke execute on function private.on_submission_hash(), private.on_assignment_verify(), private.on_assignment_event(),
  private.week_start(uuid), private.score_calc(uuid, date, boolean), private.refresh_score(uuid), private.social_on(uuid),
  private.alias_of(uuid), private.are_friends(uuid, uuid), private.event_progress(uuid, text) from public, anon, authenticated;
revoke execute on function public.refresh_social_scores() from public, anon, authenticated;
grant execute on function public.refresh_social_scores() to service_role;
revoke execute on function public.family_score(uuid), public.save_social(uuid, text, boolean, boolean), public.disable_social(uuid),
  public.request_friend(uuid, text), public.respond_friend(uuid, boolean), public.remove_friend(uuid),
  public.send_cheer(uuid, uuid, text), public.create_challenge(uuid, text, int, int, uuid[]),
  public.respond_challenge(uuid, uuid, boolean), public.list_challenges(uuid), public.list_events(uuid),
  public.social_overview(uuid), public.league_table(uuid) from public, anon;
grant execute on function public.family_score(uuid), public.save_social(uuid, text, boolean, boolean), public.disable_social(uuid),
  public.request_friend(uuid, text), public.respond_friend(uuid, boolean), public.remove_friend(uuid),
  public.send_cheer(uuid, uuid, text), public.create_challenge(uuid, text, int, int, uuid[]),
  public.respond_challenge(uuid, uuid, boolean), public.list_challenges(uuid), public.list_events(uuid),
  public.social_overview(uuid), public.league_table(uuid) to authenticated;

-- ============================================================ Canlı güncelleme ve zamanlanmış iş
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.hive_links, public.hive_cheers, public.family_awards;
  end if;
end;
$$;

do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'sosyal-skor') then
      perform cron.schedule('sosyal-skor', '*/15 * * * *', 'select public.refresh_social_scores()');
    end if;
  end if;
end;
$do$;
