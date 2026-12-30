-- Demo doğrulama betiği: kanıt fotoğrafları 7 gün sonra bilerek silinir (proof-cleanup), parmak izi (photo_hash) kalır.
-- Betik "fotoğraf hiç yoktu" ile "süresi dolunca silindi"yi ayırsın. Uygulama davranışı değişmez.
do $$
declare
  src text := pg_get_functiondef('public.check_sandbox()'::regprocedure);
  fixed text := replace(src, '(s.photo_path is null or s.created_at - a.created_at',
                             '((s.photo_path is null and s.photo_hash is null) or s.created_at - a.created_at');
begin
  if fixed = src then raise exception 'check_sandbox beklenen biçimde değil'; end if;
  execute fixed;
end $$;

-- Demo üretici: ceza ve ödül harcaması, o ana kadarki bakiyeye göre hesaplanıyor; tarihi de kendinden önceki
-- hareketlerden sonra olmalı. Yoksa geçmişe bakınca kavanoz bir an eksiye düşmüş görünüyordu (yalnızca demo verisi).
do $$
declare
  src text := pg_get_functiondef('public.seed_sandbox(text,int)'::regprocedure);
  last_of text := '(select max(l.created_at) from ledger_entries l where l.member_id = mid)';
  fixed text;
begin
  fixed := replace(src, 'aid, ttitle[ti], due + interval ''2 hours'')',
    'aid, ttitle[ti], greatest(least(due + interval ''2 hours'', now() - interval ''1 minute''), ' || last_of || '))');
  if fixed = src then raise exception 'seed_sandbox: ceza satırı bulunamadı'; end if;
  src := fixed;
  fixed := replace(src, 'rid, rtitle[2], parents[1], now() - interval ''3 days'')',
    'rid, rtitle[2], parents[1], greatest(now() - interval ''3 days'', ' || last_of || '))');
  if fixed = src then raise exception 'seed_sandbox: ödül satırı bulunamadı'; end if;
  execute fixed;
end $$;
