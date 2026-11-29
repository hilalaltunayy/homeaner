/** Vız konuşurken ağız şekli (saf; birim testlerde kullanılır). */
export type Mouth = 'closed' | 'mid' | 'wide' | 'round' | 'narrow';

/** Konuşma animasyonu için harften ağız şekli (Türkçe, İngilizce, Almanca sesler). */
export function mouthFor(ch: string | undefined): Mouth {
  if (!ch) return 'closed';
  const c = ch.toLocaleLowerCase('tr-TR');
  if ('aâä'.includes(c)) return 'wide';
  if ('oöuüû'.includes(c)) return 'round';
  if ('iıeéî'.includes(c)) return 'narrow';
  if ('mbpvf'.includes(c)) return 'closed';
  if (/[\s.,!?;:]/.test(c)) return 'closed';
  return 'mid';
}
