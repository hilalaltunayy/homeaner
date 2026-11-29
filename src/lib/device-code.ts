/** Çocuk cihazı bağlama kodu yardımcıları (saf; birim testlerde kullanılır). */

/** Karışabilen harfler (I, L, O, 0, 1) kullanılmaz. Sunucudaki create_device_code ile aynı alfabe. */
export const DEVICE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const DEVICE_CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;
export const DEVICE_CODE_MINUTES = 15;

/** QR içeriğinden kodu çıkarır: "homeaner://cihaz?kod=ABC234" ya da düz "abc234". */
export function codeFromQr(data: string): string | null {
  const m = data.match(/kod=([A-Za-z0-9]{6})(?![A-Za-z0-9])/) ?? data.trim().match(/^([A-Za-z0-9]{6})$/);
  if (!m) return null;
  const code = m[1].toUpperCase();
  return DEVICE_CODE_RE.test(code) ? code : null;
}

/** Kullanıcının yazdığını temizler: küçük harf, boşluk, tire vb. */
export function cleanDeviceCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export const PIN_RE = /^[0-9]{4}$/;
