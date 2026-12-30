/** Homeaner'ın web sitesi (yasal sayfalar, destek, "e-postan onaylandı"). scripts/gen-legal-site.mjs üretir. */
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://homeaner.hilalaltunay.com').replace(/\/+$/, '');

/** Kayıt e-postasındaki bağlantının açacağı sayfa, kullanıcının dilinde. */
export const confirmedUrl = (lang: string) => `${SITE_URL}/${lang}/confirmed.html`;
