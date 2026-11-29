// Kanıt fotoğraflarını saklama süresi dolunca siler:
// ebeveyn karar verdikten 7 gün sonra, karar verilmediyse yüklendikten 14 gün sonra.
// Görev kaydı ve Vız notu kalır; sadece fotoğraf dosyası silinir.
// Supabase Cron ile günde bir çağrılır (README'de kurulum). x-cron-secret başlığı zorunludur.
import { adminClient, json } from '../_shared/clients.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'Yetkisiz' }, 401);

  const admin = adminClient();
  let removed = 0;
  for (let round = 0; round < 10; round++) {
    const { data, error } = await admin.rpc('expired_proof_paths', { p_limit: 200 });
    if (error) return json({ error: error.message }, 500);
    const rows = (data ?? []) as { submission_id: string; photo_path: string }[];
    if (!rows.length) break;
    const del = await admin.storage.from('proofs').remove(rows.map((r) => r.photo_path));
    if (del.error) return json({ error: del.error.message, removed }, 500);
    const clr = await admin.rpc('clear_proof_paths', { p_ids: rows.map((r) => r.submission_id) });
    if (clr.error) return json({ error: clr.error.message, removed }, 500);
    removed += rows.length;
  }
  return json({ ok: true, removed });
});
