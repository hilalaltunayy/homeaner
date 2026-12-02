// RevenueCat webhook olayını kovanın Aile+ durumuna çevirir. Saf fonksiyon: Deno'ya bağımlı değil, birim testi var.
const ACTIVE = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE', 'SUBSCRIPTION_EXTENDED']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type RcEvent = {
  type?: string;
  app_user_id?: string;
  period_type?: string;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number;
  store?: string;
};

export type Mapped =
  | { ignored: string }
  | {
      familyId: string;
      status: 'active' | 'expired' | 'billing_issue';
      willRenew: boolean;
      isTrial: boolean;
      expiresAt: string | null;
      source: string;
      eventAt: string | null;
    };

export function mapRevenueCatEvent(event: RcEvent | undefined | null): Mapped {
  const familyId = event?.app_user_id;
  if (!event || !familyId || !UUID.test(familyId)) return { ignored: 'app_user_id kovan kimliği değil' };

  let status: 'active' | 'expired' | 'billing_issue' | null = null;
  let willRenew = true;
  const type = event.type ?? '';
  if (ACTIVE.has(type)) status = 'active';
  else if (type === 'CANCELLATION') {
    status = 'active'; // süre bitene kadar hak devam eder (iade ise bitiş zaten geçmiştir)
    willRenew = false;
  } else if (type === 'EXPIRATION') status = 'expired';
  else if (type === 'BILLING_ISSUE') status = 'billing_issue';
  if (!status) return { ignored: type || 'olay türü yok' };

  return {
    familyId: familyId.toLowerCase(),
    status,
    willRenew,
    // Deneme süresindeki ailelerin AI hakkı daha sınırlı (ai-gateway LIMITS.trial)
    isTrial: event.period_type === 'TRIAL',
    expiresAt: event.expiration_at_ms ? new Date(event.expiration_at_ms).toISOString() : null,
    source: `revenuecat:${(event.store ?? 'unknown').toLowerCase()}`,
    eventAt: event.event_timestamp_ms ? new Date(event.event_timestamp_ms).toISOString() : null,
  };
}

/** Zamanlama güvenli karşılaştırma (gizli anahtar için). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
