-- Hesabı silme (App Store zorunluluğu): uygulamadan başlatılır, delete-account fonksiyonu çağırır.
-- Kural:
--  * Kovanda başka ebeveyn yoksa: kovan, üyeler, görevler, defter, fotoğraf kayıtları, çocuk cihaz hesapları hepsi silinir.
--  * Kovanda başka ebeveyn varsa: kovan onlarla devam eder; ayrılan kişi "Eski üye" olarak anonimleşir, geçmiş kayıtlar bozulmaz.

create or replace function public.delete_account_data(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  f record; nxt record;
  child_users uuid[] := '{}'; paths text[] := '{}'; deleted uuid[] := '{}'; kept uuid[] := '{}';
begin
  if p_user is null then raise exception 'E_NOT_SIGNED_IN'; end if;
  -- Defter normalde silinemez; hesap silinirken kural geçici olarak kalkar
  alter table public.ledger_entries disable trigger ledger_no_update;
  for f in select fm.id as member_id, fm.family_id from family_members fm where fm.user_id = p_user loop
    select * into nxt from family_members
      where family_id = f.family_id and user_id is not null and user_id <> p_user and archived_at is null and role in ('owner', 'parent')
      order by (role = 'owner') desc, created_at limit 1;
    if not found then
      child_users := child_users || coalesce((
        select array_agg(distinct u.id) from family_members m join auth.users u on u.id = m.user_id
        where m.family_id = f.family_id and u.id <> p_user and coalesce(u.raw_user_meta_data ->> 'kind', '') = 'child_device'), '{}');
      paths := paths || coalesce((
        select array_agg(name) from storage.objects where bucket_id = 'proofs' and (storage.foldername(name))[1] = f.family_id::text), '{}');
      delete from families where id = f.family_id;
      deleted := deleted || f.family_id;
    else
      update family_members set role = 'parent', user_id = null, display_name = 'Eski üye', archived_at = now()
        where id = f.member_id;
      if exists (select 1 from families where id = f.family_id and owner_id = p_user) then
        update families set owner_id = nxt.user_id where id = f.family_id;
        update family_members set role = 'owner' where id = nxt.id;
      end if;
      delete from member_pins where member_id = f.member_id;
      kept := kept || f.family_id;
    end if;
  end loop;
  alter table public.ledger_entries enable trigger ledger_no_update;
  delete from push_tokens where user_id = p_user;
  return jsonb_build_object('families_deleted', to_jsonb(deleted), 'families_kept', to_jsonb(kept),
                            'child_users', to_jsonb(child_users), 'proof_paths', to_jsonb(paths));
end;
$$;

-- Ekranda hangi uyarının gösterileceğini söyler: kaç kovanda tek ebeveynsin?
create or replace function public.my_deletion_preview()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sole_families', (
      select count(*)::int from family_members me
      where me.user_id = auth.uid()
        and not exists (select 1 from family_members o where o.family_id = me.family_id and o.user_id is not null and o.user_id <> auth.uid()
                        and o.archived_at is null and o.role in ('owner', 'parent'))),
    'families', (select count(*)::int from family_members where user_id = auth.uid()));
$$;

revoke execute on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;
revoke execute on function public.my_deletion_preview() from public, anon;
grant execute on function public.my_deletion_preview() to authenticated;
