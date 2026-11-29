/** Kaydırma destesinin saf karar mantığı (birim testlerde kullanılır). */

export const SWIPE_THRESHOLD = 110;
/** Kart uçtuktan sonra liste bu süre içinde değişmezse deste kendini toparlar (donma koruması). */
export const SWIPE_RECOVER_MS = 1500;

/** Bırakılan sürükleme ne yapmalı: evet, hayır ya da kartı ortaya geri al. */
export function swipeOutcome(dx: number, busy: boolean, threshold = SWIPE_THRESHOLD): 'yes' | 'no' | 'reset' {
  if (busy || !Number.isFinite(dx)) return 'reset';
  if (dx > threshold) return 'yes';
  if (dx < -threshold) return 'no';
  return 'reset';
}
