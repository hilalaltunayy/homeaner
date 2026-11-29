/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { cleanDeviceCode, codeFromQr, DEVICE_CODE_ALPHABET, DEVICE_CODE_RE, PIN_RE } from '@/lib/device-code';
import { dueLabel, greetingKey, isDone, isOpen } from '@/lib/format';
import { swipeOutcome, SWIPE_THRESHOLD } from '@/lib/swipe';
import { mouthFor } from '@/lib/viz-mouth';
import { translate } from '@/i18n/translate';

describe('kaydırma kararı', () => {
  it('eşiği geçen sağa = evet, sola = hayır', () => {
    expect(swipeOutcome(SWIPE_THRESHOLD + 1, false)).toBe('yes');
    expect(swipeOutcome(-SWIPE_THRESHOLD - 1, false)).toBe('no');
  });
  it('eşiğe ulaşmayan kart ortaya döner', () => {
    expect(swipeOutcome(SWIPE_THRESHOLD, false)).toBe('reset');
    expect(swipeOutcome(-40, false)).toBe('reset');
    expect(swipeOutcome(0, false)).toBe('reset');
  });
  it('önceki kart uçarken gelen sürükleme kartı yarıda bırakmaz, ortaya alır (donma hatası)', () => {
    expect(swipeOutcome(500, true)).toBe('reset');
    expect(swipeOutcome(-500, true)).toBe('reset');
  });
  it('bozuk değerler güvenli', () => {
    expect(swipeOutcome(Number.NaN, false)).toBe('reset');
    expect(swipeOutcome(Number.POSITIVE_INFINITY, false)).toBe('reset');
  });
});

describe('cihaz bağlama kodu', () => {
  it('QR içeriğinden kod okunur', () => {
    expect(codeFromQr('homeaner://cihaz?kod=ABC234')).toBe('ABC234');
    expect(codeFromQr('abc234')).toBe('ABC234');
    expect(codeFromQr('  XYZ789 ')).toBe('XYZ789');
  });
  it('geçersiz QR reddedilir', () => {
    expect(codeFromQr('https://ornek.com')).toBeNull();
    expect(codeFromQr('ABC2345')).toBeNull();
    expect(codeFromQr('homeaner://cihaz?kod=ABC2345')).toBeNull();
    expect(codeFromQr('ABCIO1')).toBeNull(); // karışabilen harfler kullanılmaz
  });
  it('elle yazılan kod temizlenir', () => {
    expect(cleanDeviceCode('ab c-23 4')).toBe('ABC234');
  });
  it('uygulamadaki alfabe veritabanındakiyle aynı', () => {
    const sql = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20261130090000_children_pins_devices.sql'), 'utf8');
    expect(sql).toContain(`alphabet text := '${DEVICE_CODE_ALPHABET}'`);
    for (const ch of DEVICE_CODE_ALPHABET) expect(DEVICE_CODE_RE.test(ch.repeat(6)), ch).toBe(true);
  });
  it('PIN 4 rakam', () => {
    expect(PIN_RE.test('4821')).toBe(true);
    expect(PIN_RE.test('482')).toBe(false);
    expect(PIN_RE.test('48a1')).toBe(false);
    expect(PIN_RE.test('48210')).toBe(false);
  });
});

describe('Vız ağız şekilleri', () => {
  it('ünlüye göre ağız açılır', () => {
    expect(mouthFor('a')).toBe('wide');
    expect(mouthFor('ä')).toBe('wide');
    expect(mouthFor('ö')).toBe('round');
    expect(mouthFor('ü')).toBe('round');
    expect(mouthFor('ı')).toBe('narrow');
    expect(mouthFor('E')).toBe('narrow');
  });
  it('dudak ünsüzlerinde ve boşlukta ağız kapanır', () => {
    for (const ch of ['m', 'b', 'p', ' ', '.', undefined]) expect(mouthFor(ch)).toBe('closed');
    expect(mouthFor('k')).toBe('mid');
  });
});

describe('tarih ve durum biçimleri', () => {
  const t = (k: Parameters<typeof translate>[1]) => translate('tr', k);
  it('bugün ve yarın etiketleri', () => {
    const today = new Date();
    today.setHours(18, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(dueLabel(today.toISOString(), t, 'tr-TR')).toMatch(/^Bugün 18[:.]00$/);
    expect(dueLabel(tomorrow.toISOString(), t, 'tr-TR')).toMatch(/^Yarın 18[:.]00$/);
  });
  it('selamlama anahtarı geçerli', () => {
    expect(['greet_night', 'greet_morning', 'greet_day', 'greet_evening']).toContain(greetingKey());
  });
  it('durum grupları çakışmaz', () => {
    const all = ['open', 'unclaimed', 'assigned', 'in_progress', 'submitted', 'approved', 'expired', 'penalized', 'forgiven'] as const;
    for (const s of all) expect(isOpen(s) && isDone(s)).toBe(false);
    expect(isOpen('open')).toBe(false); // ortadaki görev kimsenin açık görevi sayılmaz
  });
});
