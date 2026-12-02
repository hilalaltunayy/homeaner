/**
 * Aile+ ile gelen haklar ve fiyatlar.
 * Haklar sunucudaki değerlerle (supabase/functions/ai-gateway LIMITS) aynı olmalı; birim testi karşılaştırır.
 * Ekrandaki vaatler yalnızca sunucuda gerçekten uygulanan haklardır.
 */
export const PLAN_LIMITS = {
  free: { photo: 3, messages: 10 },
  plus: { photo: 200, messages: 300 },
} as const;

export type Currency = 'TRY' | 'EUR' | 'USD' | 'GBP' | 'NOK' | 'SEK' | 'CHF';

/**
 * Liste fiyatları (App Store Connect'e girilecek olanlar; docs/yayin-rehberi.md ile aynı).
 * Gerçek telefonda kesin fiyat mağazadan (RevenueCat) gelir; bu tablo web/demo ve mağaza yüklenemediğinde gösterilir.
 */
export const LIST_PRICES: Record<Currency, { monthly: number; yearly: number }> = {
  TRY: { monthly: 79.99, yearly: 599.99 },
  EUR: { monthly: 3.99, yearly: 29.99 },
  USD: { monthly: 3.99, yearly: 29.99 },
  GBP: { monthly: 3.49, yearly: 26.99 },
  NOK: { monthly: 45, yearly: 329 },
  SEK: { monthly: 45, yearly: 329 },
  CHF: { monthly: 3.9, yearly: 29 },
};

const EURO = new Set(['DE', 'AT', 'NL', 'BE', 'FR', 'IT', 'ES', 'PT', 'IE', 'FI', 'LU', 'GR', 'SK', 'SI', 'EE', 'LV', 'LT', 'MT', 'CY', 'HR']);
const BY_REGION: Record<string, Currency> = { TR: 'TRY', US: 'USD', GB: 'GBP', NO: 'NOK', SE: 'SEK', CH: 'CHF', LI: 'CHF' };
const BY_LANG: Record<string, Currency> = { tr: 'TRY', de: 'EUR', en: 'USD' };

/** Cihazın bölgesinden para birimi: önce ülke, yoksa cihazın para birimi, o da yoksa dil. */
export function currencyFor(loc: { regionCode?: string | null; currencyCode?: string | null; languageCode?: string | null }): Currency {
  const region = loc.regionCode?.toUpperCase();
  if (region && BY_REGION[region]) return BY_REGION[region];
  if (region && EURO.has(region)) return 'EUR';
  const cur = loc.currencyCode?.toUpperCase();
  if (cur && cur in LIST_PRICES) return cur as Currency;
  return BY_LANG[loc.languageCode?.toLowerCase() ?? ''] ?? 'USD';
}

export function formatPrice(amount: number, currency: Currency, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
}

/** Yıllık planın aylığa göre tasarrufu (%). */
export function yearlySaving(currency: Currency): number {
  const p = LIST_PRICES[currency];
  return Math.round((1 - p.yearly / (p.monthly * 12)) * 100);
}
