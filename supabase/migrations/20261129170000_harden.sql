-- Güvenlik sıkılaştırması (Supabase güvenlik denetçisinin uyarıları üzerine)
--   1. İç yardımcı fonksiyonlar "private" şemasına taşınır: internetten (REST/RPC) çağrılamazlar,
--      ama güvenlik kuralları (RLS) onları kullanmaya devam eder.
--   2. Giriş yapmamış ziyaretçiler (anon) hiçbir fonksiyonu çağıramaz; iş akışı fonksiyonları
--      yalnızca giriş yapmış kullanıcılara açıktır.
--   3. Her fonksiyonun arama yolu (search_path) sabitlenir.
--   4. Süresi dolan görevler için zamanlanmış iş (pg_cron varsa) kurulur.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- 1. Yardımcıları taşı (RLS kuralları fonksiyonu kimliğiyle tuttuğu için taşınma onları bozmaz)
alter function public.is_member(uuid) set schema private;
alter function public.is_parent(uuid) set schema private;
alter function public.my_member_id(uuid) set schema private;
alter function public.has_family_plus(uuid) set schema private;
alter function public.assert_member_slot(uuid) set schema private;
alter function public.assert_task_slot(uuid) set schema private;
alter function public.can_act_as(uuid) set schema private;
alter function public.can_act_on(public.task_assignments) set schema private;
alter function public.free_member_limit() set schema private;
alter function public.free_open_task_limit() set schema private;

-- 3. Arama yolları: herkes hem public'i hem private'ı görsün
alter function private.is_member(uuid) set search_path = public, private;
alter function private.is_parent(uuid) set search_path = public, private;
alter function private.my_member_id(uuid) set search_path = public, private;
alter function private.has_family_plus(uuid) set search_path = public, private;
alter function private.assert_member_slot(uuid) set search_path = public, private;
alter function private.assert_task_slot(uuid) set search_path = public, private;
alter function private.can_act_as(uuid) set search_path = public, private;
alter function private.can_act_on(public.task_assignments) set search_path = public, private;
alter function private.free_member_limit() set search_path = '';
alter function private.free_open_task_limit() set search_path = '';
alter function public.ledger_immutable() set search_path = '';

alter function public.add_member(uuid, text, public.member_role, int, text) set search_path = public, private;
alter function public.create_family(text, text) set search_path = public, private;
alter function public.create_invite(uuid, public.member_role) set search_path = public, private;
alter function public.join_family(text, text) set search_path = public, private;
alter function public.create_task(uuid, text, text, text, uuid, timestamptz, int, int, boolean) set search_path = public, private;
alter function public.claim_assignment(uuid, uuid) set search_path = public, private;
alter function public.pass_assignment(uuid, uuid) set search_path = public, private;
alter function public.start_assignment(uuid) set search_path = public, private;
alter function public.submit_proof(uuid, text, text) set search_path = public, private;
alter function public.decide_assignment(uuid, boolean, text) set search_path = public, private;
alter function public.forgive_assignment(uuid) set search_path = public, private;
alter function public.process_overdue() set search_path = public, private;
alter function public.expired_proof_paths(int) set search_path = public, private;
alter function public.clear_proof_paths(uuid[]) set search_path = public, private;

-- 2. Yetkiler
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

revoke execute on function
  public.add_member(uuid, text, public.member_role, int, text),
  public.create_family(text, text),
  public.create_invite(uuid, public.member_role),
  public.join_family(text, text),
  public.create_task(uuid, text, text, text, uuid, timestamptz, int, int, boolean),
  public.claim_assignment(uuid, uuid),
  public.pass_assignment(uuid, uuid),
  public.start_assignment(uuid),
  public.submit_proof(uuid, text, text),
  public.decide_assignment(uuid, boolean, text),
  public.forgive_assignment(uuid)
from public, anon;

grant execute on function
  public.add_member(uuid, text, public.member_role, int, text),
  public.create_family(text, text),
  public.create_invite(uuid, public.member_role),
  public.join_family(text, text),
  public.create_task(uuid, text, text, text, uuid, timestamptz, int, int, boolean),
  public.claim_assignment(uuid, uuid),
  public.pass_assignment(uuid, uuid),
  public.start_assignment(uuid),
  public.submit_proof(uuid, text, text),
  public.decide_assignment(uuid, boolean, text),
  public.forgive_assignment(uuid)
to authenticated;

-- Zamanlanmış işler sadece service role'e
grant execute on function public.process_overdue(), public.expired_proof_paths(int), public.clear_proof_paths(uuid[]) to service_role;

-- İleride eklenecek fonksiyonlar da varsayılan olarak ziyaretçiye kapalı doğsun
alter default privileges in schema public revoke execute on functions from public, anon;

-- ai_daily: bilinçli olarak politikasız (sadece service role). Denetçi notu için açıklama:
comment on table public.ai_daily is 'Yalnızca service role (ai-gateway) okur/yazar; istemciye kapalı olması bilinçlidir.';

-- 4. Süresi dolan görevler: 10 dakikada bir (pg_cron yoksa atlanır, ör. yerel test ortamı)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    if not exists (select 1 from cron.job where jobname = 'gorev-suresi') then
      perform cron.schedule('gorev-suresi', '*/10 * * * *', 'select public.process_overdue()');
    end if;
  end if;
end;
$$;
