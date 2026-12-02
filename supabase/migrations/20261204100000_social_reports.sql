-- Uygunsuz takma adı bildirme (App Store 1.2: kullanıcı içeriği bildirme yolu).
-- Raporlar yalnızca yönetici (service role) tarafından okunur; uygulama hiçbir rapor göremez.
-- Lig listesinde yalnızca takma ad görünür, bu yüzden bildirim takma ada göre yapılır.

create table public.social_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_family_id uuid not null references public.families (id) on delete cascade,
  reported_family_id uuid not null references public.families (id) on delete cascade,
  reported_alias text not null,
  reason text not null check (reason in ('inappropriate', 'spam', 'other')),
  created_at timestamptz not null default now(),
  unique (reporter_family_id, reported_family_id)
);
alter table public.social_reports enable row level security; -- politika yok: yalnızca service role

create or replace function public.report_alias(p_family_id uuid, p_alias text, p_reason text)
returns void language plpgsql security definer set search_path = public, private as $$
declare me families; target families;
begin
  if not private.is_parent(p_family_id) then raise exception 'E_NOT_PARENT'; end if;
  select * into me from families where id = p_family_id;
  if me.social_consent_at is null then raise exception 'E_SOCIAL_OFF'; end if;
  select * into target from families
    where sandbox = me.sandbox and visibility = 'league' and social_consent_at is not null
      and lower(league_alias) = lower(trim(coalesce(p_alias, '')));
  if not found then raise exception 'E_NOT_FOUND'; end if;
  if target.id = me.id then raise exception 'E_NOT_ALLOWED'; end if;
  insert into social_reports (reporter_family_id, reported_family_id, reported_alias, reason)
    values (me.id, target.id, target.league_alias, p_reason)
    on conflict (reporter_family_id, reported_family_id) do nothing;
end;
$$;

revoke execute on function public.report_alias(uuid, text, text) from public, anon;
grant execute on function public.report_alias(uuid, text, text) to authenticated;
