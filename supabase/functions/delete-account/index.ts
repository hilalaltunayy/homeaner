// Hesabı silme: giriş yapmış kişi kendi hesabını (ve tek ebeveynse kovanını) siler.
// Sıra: veriler (delete_account_data) → kanıt fotoğrafı dosyaları → çocuk cihaz hesapları → kişinin kendi hesabı.
import { adminClient, corsHeaders, json, userClient } from '../_shared/clients.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const { data: auth, error: authError } = await userClient(req).auth.getUser();
  const user = auth?.user;
  if (authError || !user) return json({ error: 'E_NOT_SIGNED_IN' }, 401);
  // Çocuğun kendi cihaz hesabı silme yapamaz; ebeveyn çocuğu uygulamadan kaldırır
  if (user.user_metadata?.kind === 'child_device') return json({ error: 'E_NOT_PARENT' }, 403);

  const admin = adminClient();
  const { data, error } = await admin.rpc('delete_account_data', { p_user: user.id });
  if (error) {
    console.error('delete_account_data', error.message);
    return json({ error: 'E_DELETE_FAILED' }, 500);
  }

  // Fotoğraf dosyaları: kayıt satırı SQL ile değil, depolama arayüzüyle silinir ki dosyanın kendisi de gitsin
  const paths: string[] = data?.proof_paths ?? [];
  for (let i = 0; i < paths.length; i += 100) {
    const { error: rmError } = await admin.storage.from('proofs').remove(paths.slice(i, i + 100));
    if (rmError) console.error('storage remove', rmError.message);
  }
  for (const id of (data?.child_users ?? []) as string[]) {
    const { error: delError } = await admin.auth.admin.deleteUser(id);
    if (delError) console.error('child deleteUser', delError.message);
  }
  const { error: delSelf } = await admin.auth.admin.deleteUser(user.id);
  if (delSelf) {
    console.error('deleteUser', delSelf.message);
    return json({ error: 'E_DELETE_FAILED' }, 500);
  }
  return json({ ok: true, familiesDeleted: (data?.families_deleted ?? []).length });
});
