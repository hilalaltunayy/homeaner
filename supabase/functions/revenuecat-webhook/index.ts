// RevenueCat → Supabase: abonelik değişince kovanın Aile+ hakkını günceller.
// Uygulamada Purchases.configure({ appUserID: family_id }) çağrılır; böylece app_user_id = family_id olur
// ve tek bir ebeveynin aboneliği bütün kovanı kapsar.
// RevenueCat panelinde: Integrations > Webhooks > Authorization header = "Bearer <REVENUECAT_WEBHOOK_SECRET>".
import { adminClient, json } from '../_shared/clients.ts';
import { mapRevenueCatEvent, safeEqual } from '../_shared/revenuecat.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  const sent = req.headers.get('Authorization') ?? '';
  if (!secret || !safeEqual(sent, `Bearer ${secret}`)) return json({ error: 'Yetkisiz' }, 401);

  const body = await req.json().catch(() => null);
  const m = mapRevenueCatEvent(body?.event);
  if ('ignored' in m) return json({ ignored: m.ignored });

  const admin = adminClient();
  // Sırası bozuk gelen eski olay, yeni durumu ezmesin
  if (m.eventAt) {
    const { data: cur } = await admin.from('entitlements').select('updated_at').eq('family_id', m.familyId).eq('product', 'aile_plus').maybeSingle();
    if (cur && new Date(cur.updated_at) > new Date(m.eventAt)) return json({ ignored: 'eski olay' });
  }

  const { error } = await admin.from('entitlements').upsert({
    family_id: m.familyId,
    product: 'aile_plus',
    status: m.status,
    will_renew: m.willRenew,
    is_trial: m.isTrial,
    expires_at: m.expiresAt,
    source: m.source,
    updated_at: m.eventAt ?? new Date().toISOString(), // olay zamanı: sıra karşılaştırması için
  });
  // Silinmiş kovan: yeniden denemenin anlamı yok
  if (error?.code === '23503') return json({ ignored: 'kovan yok' });
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
});
