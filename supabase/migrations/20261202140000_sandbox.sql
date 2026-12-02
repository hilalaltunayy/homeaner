-- Deneme (sandbox) aileleri: canlı veritabanında, gerçek kullanıcılardan tamamen yalıtılmış demo kovanlar.
--   * Demo aileler yalnızca birbirlerini görür: ayrı lig, ayrı dost kodu alanı, ayrı takma ad alanı.
--   * Demo hesapların e-postası "@<soyad>.homeaner.test" (gerçek alan adı değil, e-posta gitmez).
--   * public.seed_sandbox(şifre) üretir, public.purge_sandbox() hepsini siler, public.check_sandbox()
--     tüm hesapları bağımsız olarak yeniden hesaplayıp karşılaştırır. Üçü de yalnızca sunucu tarafında çalışır.

alter table public.families add column sandbox boolean not null default false;
create index on public.families (sandbox) where sandbox;

-- Takma ad, gerçek ve demo dünyada ayrı ayrı benzersiz (demo bir aile gerçek bir adı kapatmasın)
drop index if exists public.families_alias_unique;
create unique index families_alias_unique on public.families (sandbox, lower(league_alias)) where social_consent_at is not null;

create or replace function public.save_social(p_family_id uuid, p_alias text, p_league boolean, p_accept boolean)
returns void language plpgsql security definer set search_path = public, private as $$
declare a text := regexp_replace(btrim(coalesce(p_alias, '')), '\s+', ' ', 'g'); f families; code text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  select * into f from families where id = p_family_id for update;
  if f.social_consent_at is null and not coalesce(p_accept, false) then raise exception 'E_CONSENT_REQUIRED'; end if;
  if char_length(a) not between 3 and 24 or a ~* '(@|https?:|www\.|[0-9]{4,})' then raise exception 'E_BAD_ALIAS'; end if;
  if exists (select 1 from families where lower(league_alias) = lower(a) and social_consent_at is not null
             and sandbox = f.sandbox and id <> f.id) then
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

-- Dost kodu yalnızca aynı dünyadaki (gerçek ↔ gerçek, demo ↔ demo) kovanı bulur
create or replace function public.request_friend(p_family_id uuid, p_code text)
returns void language plpgsql security definer set search_path = public, private as $$
declare other uuid; l hive_links;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  if not private.social_on(p_family_id) then raise exception 'E_SOCIAL_OFF'; end if;
  select id into other from families
    where hive_code = upper(btrim(p_code)) and social_consent_at is not null
      and sandbox = (select sandbox from families where id = p_family_id);
  if other is null then raise exception 'E_INVALID_HIVE_CODE'; end if;
  if other = p_family_id then raise exception 'E_OWN_HIVE_CODE'; end if;
  select * into l from hive_links where (requester_id = p_family_id and addressee_id = other) or (requester_id = other and addressee_id = p_family_id);
  if l.id is not null then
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

-- Lig: yalnızca aynı dünyadaki kovanlar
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
      and x.sandbox = f.sandbox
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

-- ============================================================ Demo hesabı
-- Supabase'de giriş yapılabilir bir e-posta hesabı açar; yerel test veritabanında yalnızca kimlik satırı.
create or replace function private.sandbox_user(p_email text, p_password text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := gen_random_uuid();
begin
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'encrypted_password') then
    execute $q$
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2,
        extensions.crypt($3, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{"sandbox":true}', now(), now(), '', '', '', '')
    $q$ using uid, p_email, p_password;
    execute $q$
      insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), $1::text, $1, jsonb_build_object('sub', $1::text, 'email', $2, 'email_verified', true),
        'email', now(), now(), now())
    $q$ using uid, p_email;
  else
    insert into auth.users (id, email) values (uid, p_email);
  end if;
  return uid;
end;
$$;

-- ============================================================ 10 demo aile
create or replace function public.seed_sandbox(p_password text, p_families int default 10)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare
  specs jsonb := $j$[
    {"name":"Kaya Ailesi","alias":"Güneş Kovanı","tz":"Europe/Istanbul","currency":"TRY","lang":"tr","weeks":4,"dil":0.92,"league":true,
     "parents":[{"name":"Elif","email":"elif@kaya.homeaner.test","birth":1986,"color":"#FFC531"},{"name":"Murat","email":"murat@kaya.homeaner.test","birth":1984,"color":"#7FB7E8"}],
     "kids":[{"name":"Deniz","birth":2014,"color":"#FF9A7E"},{"name":"Ada","birth":2017,"color":"#6FD1A8"}]},
    {"name":"Demir Ailesi","alias":"Mavi Arılar","tz":"Europe/Istanbul","currency":"TRY","lang":"tr","weeks":2,"dil":0.75,"league":true,
     "parents":[{"name":"Selin","email":"selin@demir.homeaner.test","birth":1990,"color":"#C3A6F2"}],
     "kids":[{"name":"Can","birth":2013,"color":"#7FB7E8"},{"name":"Ela","birth":2019,"color":"#F28CB1"}]},
    {"name":"Yıldız Ailesi","alias":"Yıldız Petek","tz":"Europe/Istanbul","currency":"TRY","lang":"tr","weeks":4,"dil":0.85,"league":true,
     "parents":[{"name":"Zeynep","email":"zeynep@yildiz.homeaner.test","birth":1982,"color":"#FFC531"},{"name":"Burak","email":"burak@yildiz.homeaner.test","birth":1981,"color":"#6FD1A8"}],
     "kids":[{"name":"Efe","birth":2011,"color":"#FF9A7E"},{"name":"Mira","birth":2016,"color":"#C3A6F2"},{"name":"Arda","birth":2018,"color":"#7FB7E8"}]},
    {"name":"Çelik Ailesi","alias":"Çınar Evi","tz":"Europe/Istanbul","currency":"TRY","lang":"tr","weeks":1,"dil":0.95,"league":true,
     "parents":[{"name":"Aslı","email":"asli@celik.homeaner.test","birth":1992,"color":"#F28CB1"}],
     "kids":[{"name":"Kerem","birth":2015,"color":"#6FD1A8"}]},
    {"name":"Aydın Ailesi","alias":"Bal Takımı","tz":"Europe/Istanbul","currency":"TRY","lang":"tr","weeks":2,"dil":0.6,"league":true,
     "parents":[{"name":"Ceren","email":"ceren@aydin.homeaner.test","birth":1987,"color":"#FFC531"},{"name":"Onur","email":"onur@aydin.homeaner.test","birth":1985,"color":"#7FB7E8"}],
     "kids":[{"name":"Eylül","birth":2016,"color":"#F28CB1"},{"name":"Kaan","birth":2011,"color":"#FF9A7E"}]},
    {"name":"Familie Müller","alias":"Bienenfleiß","tz":"Europe/Berlin","currency":"EUR","lang":"de","weeks":4,"dil":0.8,"league":true,
     "parents":[{"name":"Anna","email":"anna@mueller.homeaner.test","birth":1985,"color":"#6FD1A8"},{"name":"Jonas","email":"jonas@mueller.homeaner.test","birth":1983,"color":"#7FB7E8"}],
     "kids":[{"name":"Lena","birth":2015,"color":"#FF9A7E"}]},
    {"name":"Familie Schneider","alias":"Honigtopf","tz":"Europe/Vienna","currency":"EUR","lang":"de","weeks":2,"dil":0.7,"league":true,
     "parents":[{"name":"Sarah","email":"sarah@schneider.homeaner.test","birth":1988,"color":"#C3A6F2"},{"name":"Tobias","email":"tobias@schneider.homeaner.test","birth":1986,"color":"#FFC531"}],
     "kids":[{"name":"Paul","birth":2014,"color":"#7FB7E8"},{"name":"Mia","birth":2017,"color":"#F28CB1"},{"name":"Ben","birth":2019,"color":"#6FD1A8"}]},
    {"name":"The Smiths","alias":"Busy Bees","tz":"Europe/London","currency":"GBP","lang":"en","weeks":1,"dil":0.5,"league":true,
     "parents":[{"name":"Emma","email":"emma@smith.homeaner.test","birth":1991,"color":"#F28CB1"}],
     "kids":[{"name":"Leo","birth":2016,"color":"#FF9A7E"}]},
    {"name":"Öztürk Ailesi","alias":"Kır Çiçekleri","tz":"Europe/Istanbul","currency":"TRY","lang":"tr","weeks":4,"dil":0.4,"league":true,
     "parents":[{"name":"Hande","email":"hande@ozturk.homeaner.test","birth":1984,"color":"#6FD1A8"},{"name":"Emre","email":"emre@ozturk.homeaner.test","birth":1982,"color":"#7FB7E8"}],
     "kids":[{"name":"Yusuf","birth":2013,"color":"#FFC531"},{"name":"Zehra","birth":2018,"color":"#C3A6F2"}]},
    {"name":"The Johnsons","alias":"Maple Hive","tz":"America/New_York","currency":"USD","lang":"en","weeks":2,"dil":0.88,"league":false,
     "parents":[{"name":"Olivia","email":"olivia@johnson.homeaner.test","birth":1989,"color":"#FFC531"}],
     "kids":[{"name":"Noah","birth":2015,"color":"#7FB7E8"},{"name":"Ava","birth":2018,"color":"#F28CB1"}]}
  ]$j$::jsonb;
  catalog jsonb := $j${
    "tr":[["Odanı topla","bed",15],["Sofrayı kur","table",5],["Çöpü çıkar","trash",5],["Bulaşık makinesini boşalt","dishwasher",10],["Çiçekleri sula","plant",5],["Çamaşırları katla","fold",10],["Oyuncaklarını topla","toys",5],["Salonu süpür","sweep",15]],
    "de":[["Zimmer aufräumen","bed",15],["Tisch decken","table",5],["Müll rausbringen","trash",5],["Spülmaschine ausräumen","dishwasher",10],["Blumen gießen","plant",5],["Wäsche falten","fold",10],["Spielzeug aufräumen","toys",5],["Wohnzimmer saugen","sweep",15]],
    "en":[["Tidy your room","bed",15],["Set the table","table",5],["Take out the trash","trash",5],["Empty the dishwasher","dishwasher",10],["Water the plants","plant",5],["Fold the laundry","fold",10],["Put toys away","toys",5],["Vacuum the living room","sweep",15]]
  }$j$::jsonb;
  reward_cat jsonb := $j${
    "tr":[["Dondurma","cook",15],["30 dk ekstra ekran","homework",20],["Pizza akşamında seçim hakkı","cook",40],["Hafta sonu sinema","music",120]],
    "de":[["Eis","cook",15],["30 Min. extra Bildschirmzeit","homework",20],["Die Pizza aussuchen","cook",40],["Kino am Wochenende","music",120]],
    "en":[["Ice cream","cook",15],["30 min extra screen time","homework",20],["Pick the pizza","cook",40],["Weekend movie","music",120]]
  }$j$::jsonb;
  goal_cat jsonb := $j${"tr":["Bisiklet","Lego seti","Kaykay","Kitap seti"],"de":["Fahrrad","Lego-Set","Skateboard","Bücher"],"en":["Bike","Lego set","Skateboard","Books"]}$j$::jsonb;
  s jsonb; p jsonb; k jsonb; lang text; tz text; dil numeric;
  fid uuid; fids uuid[] := '{}'; uid uuid; mid uuid; aid uuid; rid uuid; approver uuid;
  parents uuid[]; kids uuid[]; everyone uuid[];
  tids uuid[]; tbal int[]; ticon text[]; ttitle text[]; nt int; ti int;
  rids uuid[]; rcost int[]; rtitle text[];
  today date; d date; due timestamptz; created timestamptz; sub_at timestamptz; appr_at timestamptz;
  r numeric; n int; i int; j int; photo text; hash text; last_hash text; last_sub timestamptz; reason text; st assignment_status;
  bal int; pen int; target int; cid uuid; summary jsonb := '[]';
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if exists (select 1 from families where sandbox) then raise exception 'E_SANDBOX_EXISTS'; end if;
  if char_length(coalesce(p_password, '')) < 10 then raise exception 'E_BAD_PASSWORD'; end if;
  perform setseed(0.4242);

  for i in 0 .. least(p_families, jsonb_array_length(specs)) - 1 loop
    s := specs -> i; lang := s->>'lang'; tz := s->>'tz'; dil := (s->>'dil')::numeric;
    parents := '{}'; kids := '{}';

    -- Ebeveynler (giriş yapılabilir demo hesaplar) ve kovan
    for j in 0 .. jsonb_array_length(s->'parents') - 1 loop
      p := s->'parents'->j;
      uid := private.sandbox_user(p->>'email', p_password);
      if j = 0 then
        insert into families (name, owner_id, currency, timezone, sandbox, created_at)
          values (s->>'name', uid, s->>'currency', tz, true, now() - make_interval(days => (s->>'weeks')::int * 7 + 1))
          returning id into fid;
      end if;
      insert into family_members (family_id, user_id, display_name, role, birth_year, avatar_color)
        values (fid, uid, p->>'name', (case when j = 0 then 'owner' else 'parent' end)::member_role, (p->>'birth')::int, p->>'color')
        returning id into mid;
      parents := parents || mid;
    end loop;
    -- Çocuklar (hesapsız; ebeveyn telefonunda çocuk modu)
    for j in 0 .. jsonb_array_length(s->'kids') - 1 loop
      k := s->'kids'->j;
      insert into family_members (family_id, display_name, role, birth_year, avatar_color)
        values (fid, k->>'name',
          (case when extract(year from now())::int - (k->>'birth')::int >= 13 then 'teen' else 'child' end)::member_role,
          (k->>'birth')::int, k->>'color')
        returning id into mid;
      kids := kids || mid;
    end loop;
    everyone := kids || parents;
    insert into entitlements (family_id, status, expires_at, source) values (fid, 'active', now() + interval '1 year', 'sandbox');

    -- Görev listesi
    tids := '{}'; tbal := '{}'; ticon := '{}'; ttitle := '{}';
    for j in 0 .. jsonb_array_length(catalog->lang) - 1 loop
      insert into tasks (family_id, title, icon, bal_value, penalty_value, proof_required, created_by, created_at)
        values (fid, catalog->lang->j->>0, catalog->lang->j->>1, (catalog->lang->j->>2)::int, (catalog->lang->j->>2)::int / 2, true,
                parents[1], now() - make_interval(days => (s->>'weeks')::int * 7 + 1))
        returning id into aid;
      tids := tids || aid; tbal := tbal || (catalog->lang->j->>2)::int;
      ticon := ticon || (catalog->lang->j->>1); ttitle := ttitle || (catalog->lang->j->>0);
    end loop;
    nt := array_length(tids, 1);

    -- Günler: her kişiye her akşam görev; ailenin özenine göre yapılır ya da süresi dolar
    today := (now() at time zone tz)::date;
    d := today - (s->>'weeks')::int * 7;
    last_hash := null;
    while d <= today loop
      foreach mid in array everyone loop
        n := case when mid = any (kids) then 2 + floor(random() * 2)::int else (random() < 0.7)::int end;
        for j in 1 .. n loop
          ti := 1 + floor(random() * nt)::int;
          due := (d + time '18:00' + make_interval(hours => floor(random() * 4)::int)) at time zone tz;
          created := due - interval '10 hours';
          r := random();
          if due > now() then
            st := (case when r < 0.35 then 'submitted' when r < 0.6 then 'in_progress' else 'assigned' end)::assignment_status;
            if created > now() then created := now() - interval '1 hour'; end if;
          elsif r < dil then
            st := 'approved';
          else
            st := 'penalized';
          end if;
          insert into task_assignments (task_id, family_id, assignee_id, due_at, status, created_at)
            values (tids[ti], fid, mid, due, st, created) returning id into aid;

          if st in ('submitted', 'approved') then
            sub_at := created + make_interval(mins => case when random() < 0.06 then 5 else 20 + floor(random() * 400)::int end);
            if sub_at > now() then sub_at := greatest(created + interval '1 minute', now() - interval '5 minutes'); end if;
            if random() < 0.86 then
              if last_hash is not null and random() < 0.04 then
                -- Aynı fotoğraf ikinci kez: her zaman ilkinden sonra gönderilmiş olur
                hash := last_hash;
                sub_at := least(now() - interval '1 minute', greatest(sub_at, last_sub + interval '1 minute'));
              else
                hash := md5(aid::text);
              end if;
              photo := format('sandbox/%s/%s-%s.jpg', fid, ticon[ti], substr(aid::text, 1, 8));
              last_hash := hash;
              last_sub := sub_at;
            else
              hash := null; photo := null;
            end if;
            insert into submissions (assignment_id, family_id, photo_path, submitted_by, created_at)
              values (aid, fid, photo, mid, sub_at);
            update submissions set photo_hash = hash where assignment_id = aid;
          end if;

          if st = 'approved' then
            -- Onaylayan: görevi yapan dışında bir ebeveyn; tek ebeveyn kendi görevini kendisi onaylar
            select x into approver from unnest(parents) x where x <> mid order by random() limit 1;
            if approver is null then approver := mid; end if;
            appr_at := least(now() - interval '1 minute', sub_at + make_interval(mins => 10 + floor(random() * 300)::int));
            reason := case
              when photo is null then 'no_photo'
              when sub_at - created < interval '15 minutes' then 'too_fast'
              when approver = mid then 'self_approved'
              when exists (select 1 from submissions x where x.family_id = fid and x.photo_hash = hash and x.assignment_id <> aid) then 'reused_photo'
              else null end;
            update task_assignments set approved_at = appr_at, verified = reason is null, verify_reason = reason,
              decided_by = approver, decided_at = appr_at where id = aid;
            insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_by, created_at)
              values (fid, mid, 'task_reward', tbal[ti], tbal[ti], 'assignment', aid, ttitle[ti], approver, appr_at);
          elsif st = 'penalized' then
            bal := private.member_balance(mid);
            pen := least(tbal[ti] / 2, greatest(bal, 0));
            if pen > 0 then
              insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_at)
                values (fid, mid, 'task_penalty', -pen, -pen, 'assignment', aid, ttitle[ti], due + interval '2 hours');
            end if;
          end if;
        end loop;
      end loop;
      d := d + 1;
    end loop;

    -- Ödül mağazası, harcanmış ve bekleyen istekler
    rids := '{}'; rcost := '{}'; rtitle := '{}';
    for j in 0 .. jsonb_array_length(reward_cat->lang) - 1 loop
      insert into rewards (family_id, title, icon, cost_bal) values (fid, reward_cat->lang->j->>0, reward_cat->lang->j->>1, (reward_cat->lang->j->>2)::int)
        returning id into rid;
      rids := rids || rid; rcost := rcost || (reward_cat->lang->j->>2)::int; rtitle := rtitle || (reward_cat->lang->j->>0);
    end loop;
    foreach mid in array kids loop
      if private.member_balance(mid) >= rcost[2] then
        insert into redemptions (family_id, reward_id, member_id, title, cost_bal, status, requested_by, decided_by, decided_at, created_at)
          values (fid, rids[2], mid, rtitle[2], rcost[2], 'approved', parents[1], parents[1], now() - interval '3 days', now() - interval '3 days')
          returning id into rid;
        insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, ref_id, note, created_by, created_at)
          values (fid, mid, 'reward_redeem', -rcost[2], -rcost[2], 'redemption', rid, rtitle[2], parents[1], now() - interval '3 days');
      end if;
    end loop;
    if private.member_balance(kids[1]) >= rcost[1] then
      insert into redemptions (family_id, reward_id, member_id, title, cost_bal, status, requested_by, created_at)
        values (fid, rids[1], kids[1], rtitle[1], rcost[1], 'requested', parents[1], now() - interval '2 hours');
    end if;
    -- Ekstra bal
    insert into ledger_entries (family_id, member_id, kind, bal_delta, money_delta, ref_type, note, created_by, created_at)
      values (fid, kids[1], 'bonus', 10, 10, 'manual', null, parents[1], now() - interval '1 day');

    -- Birikim hedefleri: biri ulaşılmış, diğerleri yolda
    for j in 1 .. array_length(kids, 1) loop
      bal := private.member_balance(kids[j]);
      target := case when j % 3 = 1 then greatest(10, bal - 5) else bal + 20 + j * 15 end;
      insert into goals (family_id, member_id, title, target_bal) values (fid, kids[j], goal_cat->lang->>((j - 1) % 4), target);
      perform private.check_progress(kids[j]);
    end loop;

    -- Sosyal alan açık (Kovan Sözü kabul edilmiş)
    update families set social_consent_at = now() - interval '7 days', social_consent_by = parents[1],
      league_alias = s->>'alias', visibility = case when (s->>'league')::boolean then 'league' else 'private' end,
      hive_code = (select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '') from generate_series(1, 6))
      where id = fid;

    fids := fids || fid;
  end loop;

  -- Dost kovanlar (istekte bulunan, istenen, durum)
  for s in select * from jsonb_array_elements('[[0,2,"accepted"],[0,5,"accepted"],[1,4,"accepted"],[3,2,"pending"],[5,6,"accepted"],[7,9,"accepted"],[8,0,"pending"]]'::jsonb) loop
    if (s->>0)::int < array_length(fids, 1) and (s->>1)::int < array_length(fids, 1) then
      insert into hive_links (requester_id, addressee_id, status, created_at)
        values (fids[(s->>0)::int + 1], fids[(s->>1)::int + 1], s->>2, now() - interval '5 days');
    end if;
  end loop;
  -- Bu haftanın tebrikleri
  for s in select * from jsonb_array_elements('[[2,0,"bravo"],[5,0,"heart"],[4,1,"applause"],[0,2,"strong"]]'::jsonb) loop
    if (s->>0)::int < array_length(fids, 1) and (s->>1)::int < array_length(fids, 1) then
      insert into hive_cheers (from_family_id, to_family_id, week_start, kind)
        values (fids[(s->>0)::int + 1], fids[(s->>1)::int + 1], private.week_start(fids[(s->>1)::int + 1]), s->>2);
    end if;
  end loop;
  -- Birlikte hedefler: iki aileli, tek aileli, davet bekleyen
  if array_length(fids, 1) >= 3 then
    insert into challenges (creator_id, theme, target, starts_at, ends_at) values (fids[1], 'teamwork', 50, now() - interval '7 days', now() + interval '7 days') returning id into cid;
    insert into challenge_families values (cid, fids[1], 'joined'), (cid, fids[3], 'joined');
  end if;
  if array_length(fids, 1) >= 2 then
    insert into challenges (creator_id, theme, target, starts_at, ends_at) values (fids[2], 'kitchen', 15, now() - interval '5 days', now() + interval '2 days') returning id into cid;
    insert into challenge_families values (cid, fids[2], 'joined');
  end if;
  if array_length(fids, 1) >= 7 then
    insert into challenges (creator_id, theme, target, starts_at, ends_at) values (fids[6], 'clean_home', 30, now() - interval '2 days', now() + interval '12 days') returning id into cid;
    insert into challenge_families values (cid, fids[6], 'joined'), (cid, fids[7], 'invited');
  end if;
  -- Mevsimlik etkinlik ödülleri (hedefe ulaşanlar)
  insert into family_awards (family_id, event_id)
    select f, e.id from unnest(fids) f cross join social_events e
    where private.event_progress(f, e.id) >= e.target
    on conflict do nothing;
  -- Lig tablosu
  perform private.refresh_score(f) from unnest(fids) f;

  select coalesce(jsonb_agg(jsonb_build_object(
    'alias', x.league_alias, 'members', (select count(*) from family_members m where m.family_id = x.id),
    'approved', (select count(*) from task_assignments a where a.family_id = x.id and a.status = 'approved')) order by x.created_at), '[]')
    into summary from families x where x.id = any (fids);
  return summary;
end;
$$;

-- ============================================================ Temizlik
create or replace function public.purge_sandbox()
returns int language plpgsql security definer set search_path = public, private as $$
declare n int;
begin
  -- Defter normalde silinemez; yalnızca demo aileleri silerken kural geçici olarak kalkar
  alter table public.ledger_entries disable trigger ledger_no_update;
  delete from families where sandbox;
  get diagnostics n = row_count;
  alter table public.ledger_entries enable trigger ledger_no_update;
  delete from auth.users where email like '%.homeaner.test';
  return n;
end;
$$;

-- ============================================================ Bağımsız doğrulama
-- Uygulamanın hesapladığı her sayıyı farklı yoldan yeniden hesaplar; yalnızca uyuşmayanları döner.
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
         or exists (select 1 from jsonb_array_elements(lt->'top') x join families y on y.league_alias = x->>'alias' and not y.sandbox and y.social_consent_at is not null)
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

-- Kavanoz özeti tek kişi için (doğrulamada kullanılır)
create or replace function private.member_stats_internal(p_member_id uuid)
returns table (balance int) language sql stable security definer set search_path = public, private as $$
  select private.member_balance(p_member_id);
$$;

revoke execute on function private.sandbox_user(text, text), private.member_stats_internal(uuid) from public, anon, authenticated;
revoke execute on function public.seed_sandbox(text, int), public.purge_sandbox(), public.check_sandbox() from public, anon, authenticated;
grant execute on function public.seed_sandbox(text, int), public.purge_sandbox(), public.check_sandbox() to service_role;
