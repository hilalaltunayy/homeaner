/**
 * Aile+ ile gelen haklar. Sunucudaki değerlerle (supabase/functions/ai-gateway LIMITS) aynı olmalı; birim testi karşılaştırır.
 * Ekrandaki vaatler yalnızca sunucuda gerçekten uygulanan haklardır.
 */
export const PLAN_LIMITS = {
  free: { photo: 3, messages: 10 },
  plus: { photo: 200, messages: 300 },
} as const;
