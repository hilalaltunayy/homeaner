import { describe, expect, it } from 'vitest';

import { errorKey } from '@/i18n/translate';

describe('hata eşleme: kullanıcı asla ham teknik mesaj görmez', () => {
  it.each([
    // Veritabanı kodları (Supabase hata nesnesi içinde gelir)
    ['E_LIMIT_MEMBERS', 'E_LIMIT_MEMBERS'],
    [new Error('E_NOT_PARENT'), 'E_NOT_PARENT'],
    [{ message: 'P0001: E_ALREADY_CLAIMED' }, 'E_ALREADY_CLAIMED'],
    // Supabase giriş hataları
    [new Error('Invalid login credentials'), 'E_AUTH_INVALID'],
    [new Error('User already registered'), 'E_AUTH_EXISTS'],
    [new Error('Email not confirmed'), 'E_AUTH_NOT_CONFIRMED'],
    [new Error('email rate limit exceeded'), 'E_AUTH_RATE_LIMIT'],
    [new Error('Password should be at least 6 characters.'), 'E_AUTH_WEAK_PASSWORD'],
    [new Error('Unable to validate email address: invalid format'), 'E_AUTH_EMAIL_INVALID'],
    // Ağ ve sunucu fonksiyonu
    [new Error('Failed to send a request to the Edge Function'), 'E_VIZ_OFFLINE'],
    [new TypeError('Failed to fetch'), 'E_NETWORK'],
    [new TypeError('Network request failed'), 'E_NETWORK'],
    // Uygulamanın kendi anahtarları
    [new Error('cameraDenied'), 'cameraDenied'],
    [new Error('notConfigured'), 'notConfigured'],
    // Tanınmayan her şey genel mesaja düşer
    [new Error('relation "x" does not exist'), 'errorGeneric'],
    [undefined, 'errorGeneric'],
    [null, 'errorGeneric'],
  ])('%s → %s', (input, expected) => {
    expect(errorKey(input)).toBe(expected);
  });
});
