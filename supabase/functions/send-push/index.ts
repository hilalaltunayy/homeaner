// Bekleyen bildirimleri Expo Push ile telefonlara gönderir. Zamanlanmış iş (pg_cron) her dakika çağırır;
// gönderilecek bir şey yoksa iş hiç çağrılmaz. Metinler alıcının dilinde (tr / en / de).
import { adminClient, json } from '../_shared/clients.ts';
import { PUSH_TEXTS } from '../_shared/push-texts.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function fill(template: string, params: Record<string, unknown>, texts: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => {
    const v = String(params?.[k] ?? '');
    // Rozet, tebrik ve etkinlik adı da alıcının dilinde
    return ['badge', 'cheer', 'event', 'skill'].includes(k) ? (texts[`${k}_${v}`] ?? v) : v;
  });
}

export function buildMessage(row: { token: string; locale: string; kind: string; params: Record<string, unknown>; assignment_id: string | null }) {
  const texts = PUSH_TEXTS[row.locale] ?? PUSH_TEXTS.tr;
  const title = fill(texts[`n_${row.kind}_title`] ?? '', row.params, texts);
  const body = fill(texts[`n_${row.kind}_body`] ?? '', row.params, texts);
  return {
    to: row.token,
    title,
    body: body || undefined,
    sound: 'default',
    data: { assignmentId: row.assignment_id, kind: row.kind },
  };
}

Deno.serve(async (req) => {
  const admin = adminClient();
  const ok = await admin.rpc('check_cron_secret', { p_secret: req.headers.get('x-cron-secret') });
  if (ok.error || ok.data !== true) return json({ error: 'Yetkisiz' }, 401);

  await admin.rpc('skip_unpushable');
  const { data: rows, error } = await admin.rpc('pending_pushes', { p_limit: 300 });
  if (error) return json({ error: error.message }, 500);
  if (!rows?.length) return json({ sent: 0 });

  let sent = 0;
  const invalidTokens: string[] = [];
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(chunk.map(buildMessage)),
    });
    if (!res.ok) {
      console.error('Expo push hatası', res.status, await res.text());
      continue; // bu parti bir sonraki çalışmada yeniden denenir
    }
    const result = await res.json();
    (result.data ?? []).forEach((r: { status: string; details?: { error?: string } }, idx: number) => {
      if (r.status === 'error' && r.details?.error === 'DeviceNotRegistered') invalidTokens.push(chunk[idx].token);
    });
    await admin.rpc('mark_pushes_sent', { p_ids: chunk.map((r: { notification_id: string }) => r.notification_id) });
    sent += chunk.length;
  }
  // Uygulamayı silen cihazların anahtarlarını temizle
  if (invalidTokens.length) await admin.from('push_tokens').delete().in('token', invalidTokens);
  return json({ sent, removedTokens: invalidTokens.length });
});
