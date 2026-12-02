/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { dictionaries, type Lang, type StringKey } from '@/i18n/strings';
import { translate } from '@/i18n/translate';
import { parseRecoveryLink } from '@/lib/auth-link';
import { fillLegal, LEGAL_DOCS, LEGAL_VERSION, legalDoc } from '@/lib/legal';
import { PLAN_LIMITS } from '@/lib/plan';
import { mapRevenueCatEvent, safeEqual } from '../../supabase/functions/_shared/revenuecat';

const root = path.resolve(__dirname, '../..');
const FAMILY = '3f2b8c1e-5a47-4d0e-9b6a-1c2d3e4f5a6b';

describe('Yasal belgeler', () => {
  it('4 belge x 3 dil: başlık ve bölümler dolu, yer tutucu kalmaz', () => {
    for (const lang of ['tr', 'en', 'de']) {
      for (const doc of LEGAL_DOCS) {
        const d = legalDoc(doc, lang);
        expect(d.title.length, `${doc}.${lang}`).toBeGreaterThan(3);
        expect(d.sections.length, `${doc}.${lang}`).toBeGreaterThanOrEqual(6);
        for (const s of d.sections) {
          expect(s.h).toBeTruthy();
          expect(s.p.join(' ')).not.toMatch(/\{(controller|email)\}/);
        }
      }
    }
    expect(LEGAL_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('iletişim bilgisi sürümde doldurulur', () => {
    expect(fillLegal('{controller} / {email}', { controller: 'A', email: 'b@c.d' })).toBe('A / b@c.d');
  });
  it('gizlilik politikası gerçek veri akışını anlatır (Supabase, RevenueCat, Anthropic, Sentry, silme)', () => {
    const tr = legalDoc('privacy', 'tr').sections.map((s) => s.p.join(' ')).join(' ');
    for (const w of ['Supabase', 'RevenueCat', 'Anthropic', 'Sentry', 'Hesabımı sil', '7 gün', '14 gün']) expect(tr).toContain(w);
  });
  it('yasal metin anahtarları üç dilde var', () => {
    const keys = [...LEGAL_DOCS.map((d) => `legal_${d}`), 'consentLabel', 'consentRequired', 'legalVersion', 'legalHeading'] as StringKey[];
    for (const lang of Object.keys(dictionaries) as Lang[]) for (const k of keys) expect(translate(lang, k), `${lang}.${k}`).not.toBe(k);
  });
});

describe('Şifre yenileme bağlantısı', () => {
  it('anahtarları bağlantının # kısmından okur', () => {
    const r = parseRecoveryLink('homeaner://sifre-yenile#access_token=AAA&refresh_token=BBB&type=recovery');
    expect(r).toEqual({ accessToken: 'AAA', refreshToken: 'BBB' });
  });
  it('eksik ya da başka türdeki bağlantıyı reddeder', () => {
    expect(parseRecoveryLink(null)).toBeNull();
    expect(parseRecoveryLink('homeaner://sifre-yenile')).toBeNull();
    expect(parseRecoveryLink('homeaner://x#access_token=A&refresh_token=B&type=signup')).toBeNull();
  });
});

describe('Abonelik (RevenueCat webhook)', () => {
  const base = { app_user_id: FAMILY, store: 'APP_STORE', event_timestamp_ms: 1_800_000_000_000, expiration_at_ms: 1_802_592_000_000 };
  it('satın alma ve yenileme: aktif', () => {
    for (const type of ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION']) {
      expect(mapRevenueCatEvent({ ...base, type })).toMatchObject({ familyId: FAMILY, status: 'active', willRenew: true, isTrial: false, source: 'revenuecat:app_store' });
    }
  });
  it('deneme dönemi işaretlenir', () => {
    expect(mapRevenueCatEvent({ ...base, type: 'INITIAL_PURCHASE', period_type: 'TRIAL' })).toMatchObject({ isTrial: true });
  });
  it('iptal: süre bitene kadar aktif ama yenilenmez; süre dolunca pasif; ödeme sorunu ayrı', () => {
    expect(mapRevenueCatEvent({ ...base, type: 'CANCELLATION' })).toMatchObject({ status: 'active', willRenew: false });
    expect(mapRevenueCatEvent({ ...base, type: 'EXPIRATION' })).toMatchObject({ status: 'expired' });
    expect(mapRevenueCatEvent({ ...base, type: 'BILLING_ISSUE' })).toMatchObject({ status: 'billing_issue' });
  });
  it('bitiş ve olay zamanı doğru çevrilir', () => {
    const m = mapRevenueCatEvent({ ...base, type: 'RENEWAL' });
    expect('familyId' in m && m.expiresAt).toBe(new Date(1_802_592_000_000).toISOString());
    expect('familyId' in m && m.eventAt).toBe(new Date(1_800_000_000_000).toISOString());
  });
  it('kovan kimliği olmayan ve bilinmeyen olaylar yok sayılır', () => {
    expect(mapRevenueCatEvent({ ...base, type: 'RENEWAL', app_user_id: '$RCAnonymousID:abc' })).toHaveProperty('ignored');
    expect(mapRevenueCatEvent({ ...base, type: 'TEST' })).toHaveProperty('ignored');
    expect(mapRevenueCatEvent(null)).toHaveProperty('ignored');
  });
  it('gizli anahtar karşılaştırması', () => {
    expect(safeEqual('Bearer abc', 'Bearer abc')).toBe(true);
    expect(safeEqual('Bearer abc', 'Bearer abd')).toBe(false);
    expect(safeEqual('a', 'ab')).toBe(false);
  });
  it('ekrandaki Vız hakları sunucudakiyle aynı', () => {
    const src = readFileSync(path.join(root, 'supabase/functions/ai-gateway/index.ts'), 'utf8');
    expect(src).toContain(`free: { photo: ${PLAN_LIMITS.free.photo}, messages: ${PLAN_LIMITS.free.messages} }`);
    expect(src).toContain(`plus: { photo: ${PLAN_LIMITS.plus.photo}, messages: ${PLAN_LIMITS.plus.messages} }`);
  });
});

describe('Hesabı silme', () => {
  it('metinler üç dilde var; onay sözcüğü dile göre', () => {
    const keys = ['deleteAccount', 'deleteAccountTitle', 'deleteAccountSole', 'deleteAccountShared', 'deleteTypeToConfirm', 'deleteConfirmWord', 'E_DELETE_FAILED'] as StringKey[];
    for (const lang of Object.keys(dictionaries) as Lang[]) for (const k of keys) expect(translate(lang, k), `${lang}.${k}`).not.toBe(k);
    expect(translate('de', 'deleteConfirmWord')).toBe('LÖSCHEN');
  });
  it('silme fonksiyonu yalnızca service_role çalıştırabilir', () => {
    const sql = readFileSync(path.join(root, 'supabase/migrations/20261204090000_account_deletion.sql'), 'utf8');
    expect(sql).toContain('revoke execute on function public.delete_account_data(uuid) from public, anon, authenticated');
    expect(sql).toContain('grant execute on function public.delete_account_data(uuid) to service_role');
  });
});

describe('Bölgeye göre fiyat', () => {
  it('ülkeden para birimi: Türkiye TL, Almanya/Avusturya euro, ABD dolar, İngiltere sterlin, İsviçre frank, Norveç/İsveç kron', async () => {
    const { currencyFor } = await import('@/lib/plan');
    expect(currencyFor({ regionCode: 'TR' })).toBe('TRY');
    expect(currencyFor({ regionCode: 'DE' })).toBe('EUR');
    expect(currencyFor({ regionCode: 'AT' })).toBe('EUR');
    expect(currencyFor({ regionCode: 'US' })).toBe('USD');
    expect(currencyFor({ regionCode: 'GB' })).toBe('GBP');
    expect(currencyFor({ regionCode: 'CH' })).toBe('CHF');
    expect(currencyFor({ regionCode: 'NO' })).toBe('NOK');
    expect(currencyFor({ regionCode: 'SE' })).toBe('SEK');
  });
  it('ülke yoksa cihaz para birimi, o da yoksa dil; bilinmeyen yerde dolar', async () => {
    const { currencyFor } = await import('@/lib/plan');
    expect(currencyFor({ regionCode: null, currencyCode: 'CHF' })).toBe('CHF');
    expect(currencyFor({ languageCode: 'tr' })).toBe('TRY');
    expect(currencyFor({ languageCode: 'de' })).toBe('EUR');
    expect(currencyFor({ regionCode: 'JP', currencyCode: 'JPY', languageCode: 'ja' })).toBe('USD');
  });
  it('fiyat yerel biçimde yazılır; yıllık plan aylığa göre ucuz', async () => {
    const { formatPrice, LIST_PRICES, yearlySaving } = await import('@/lib/plan');
    expect(formatPrice(79.99, 'TRY', 'tr-TR')).toContain('79,99');
    expect(formatPrice(3.99, 'EUR', 'de-DE')).toMatch(/3,99\s?€/);
    expect(formatPrice(3.99, 'USD', 'en-US')).toBe('$3.99');
    for (const c of Object.keys(LIST_PRICES) as (keyof typeof LIST_PRICES)[]) expect(yearlySaving(c)).toBeGreaterThan(20);
  });
});
