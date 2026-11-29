-- Zamanlanmış işler sunucu fonksiyonlarını çağırır. Proje adresi ve gizli anahtar Vault'tan okunur
-- (kurulumda bir kez: vault.create_secret(<rastgele>, 'cron_secret') ve vault.create_secret(<url>, 'project_url')).
create or replace function private.call_function(p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare base text; secret text;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name = 'project_url' limit 1;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  if base is null or secret is null then return; end if;
  perform net.http_post(
    url := base || '/functions/v1/' || p_name,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;
revoke execute on function private.call_function(text) from public, anon, authenticated;

-- pg_cron / pg_net yoksa (ör. yerel test ortamı) atlanır
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and exists (select 1 from pg_extension where extname = 'pg_cron') then
    create extension if not exists pg_net with schema extensions;
    -- Telefon bildirimi: her dakika, ama sadece cihazı kayıtlı birine bekleyen bildirim varsa
    if not exists (select 1 from cron.job where jobname = 'telefon-bildirimi') then
      perform cron.schedule('telefon-bildirimi', '* * * * *', $$
        select private.call_function('send-push')
        where exists (
          select 1 from public.notifications n join public.push_tokens pt on pt.user_id = n.recipient_user_id
          where n.push_sent_at is null and n.created_at > now() - interval '1 day'
        )
      $$);
    end if;
    -- Kanıt fotoğrafı temizliği: her gece 03:30 (UTC)
    if not exists (select 1 from cron.job where jobname = 'kanit-temizligi') then
      perform cron.schedule('kanit-temizligi', '30 3 * * *', $$ select private.call_function('proof-cleanup') $$);
    end if;
  end if;
end;
$do$;
