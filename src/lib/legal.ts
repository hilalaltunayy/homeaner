/**
 * Yasal belgeler (gizlilik, şartlar, KVKK, çocuk gizliliği). Metinler src/legal/content.json içindedir;
 * aynı dosyadan hem uygulama içi sayfa hem de mağazaya verilecek web sayfaları (scripts/gen-legal-site.mjs) üretilir.
 */
import content from '@/legal/content.json';

export const LEGAL_DOCS = ['privacy', 'terms', 'kvkk', 'children'] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];
export type LegalLang = 'tr' | 'en' | 'de';
export type LegalSection = { h: string; p: string[] };

export const LEGAL_VERSION: string = content.version;

/** Yayın öncesi .env'ye yazılır (bkz. docs/yayin-rehberi.md). Boşsa sayfada yer tutucu görünür. */
export const LEGAL_CONTACT = {
  controller: process.env.EXPO_PUBLIC_LEGAL_CONTROLLER || 'Homeaner',
  email: process.env.EXPO_PUBLIC_SUPPORT_EMAIL || '[iletişim e-postası]',
};

export function fillLegal(text: string, contact = LEGAL_CONTACT): string {
  return text.replaceAll('{controller}', contact.controller).replaceAll('{email}', contact.email);
}

export function isLegalDoc(x: unknown): x is LegalDoc {
  return typeof x === 'string' && (LEGAL_DOCS as readonly string[]).includes(x);
}

export function legalDoc(doc: LegalDoc, lang: string): { title: string; sections: LegalSection[] } {
  const docs = content.docs[doc] as Record<LegalLang, { title: string; sections: LegalSection[] }>;
  const l = (lang in docs ? lang : 'tr') as LegalLang;
  const d = docs[l];
  return { title: d.title, sections: d.sections.map((s) => ({ h: s.h, p: s.p.map((x) => fillLegal(x)) })) };
}
