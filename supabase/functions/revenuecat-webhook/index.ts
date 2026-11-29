// RevenueCat → Supabase: abonelik değişince kovanın Aile+ hakkını günceller.
// Uygulamada satın almadan önce Purchases.logIn(family_id) çağrılır; böylece app_user_id = family_id olur
// ve tek bir ebeveynin aboneliği bütün kovanı kapsar.
import { adminClient, json } from '../_shared/clients.ts';

const ACTIVE = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE', 'SUBSCRIPTION_EXTENDED']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const secret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) {
    return json({ error: 'Yetkisiz' }, 401);
  }

  const { event } = await req.json();
  const familyId: string | undefined = event?.app_user_id;
  if (!familyId || !UUID.test(familyId)) return json({ ignored: 'app_user_id kovan kimliği değil' });

  let status: 'active' | 'expired' | 'billing_issue' | null = null;
  let willRenew = true;
  if (ACTIVE.has(event.type)) status = 'active';
  else if (event.type === 'CANCELLATION') {
    status = 'active'; // süre bitene kadar hak devam eder
    willRenew = false;
  } else if (event.type === 'EXPIRATION') status = 'expired';
  else if (event.type === 'BILLING_ISSUE') status = 'billing_issue';
  if (!status) return json({ ignored: event.type });

  const { error } = await adminClient()
    .from('entitlements')
    .upsert({
      family_id: familyId,
      product: 'aile_plus',
      status,
      will_renew: willRenew,
      // Deneme süresindeki ailelerin AI hakkı daha sınırlı (ai-gateway LIMITS.trial)
      is_trial: event.period_type === 'TRIAL',
      expires_at: event.expiration_at_ms ? new Date(event.expiration_at_ms).toISOString() : null,
      source: `revenuecat:${event.store ?? 'unknown'}`,
      updated_at: new Date().toISOString(),
    });
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
});
