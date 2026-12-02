import { describe, expect, it } from 'vitest';

import { dictionaries, type Lang, type StringKey } from '@/i18n/strings';
import { translate } from '@/i18n/translate';
import { isInRange, seasonAt, SEASONS } from '@/lib/season';

describe('zamana duyarlı tema', () => {
  it('yılbaşı teması 1 Aralık – 7 Ocak arasında açık, sonra kapanır', () => {
    expect(seasonAt(new Date(2026, 10, 30))).toBeNull();
    expect(seasonAt(new Date(2026, 11, 1))?.id).toBe('newyear');
    expect(seasonAt(new Date(2026, 11, 31))?.id).toBe('newyear');
    expect(seasonAt(new Date(2027, 0, 7))?.id).toBe('newyear');
    expect(seasonAt(new Date(2027, 0, 8))).toBeNull();
    expect(seasonAt(new Date(2027, 6, 15))).toBeNull();
  });
  it('yıl içindeki aralıklar da çalışır', () => {
    expect(isInRange(new Date(2027, 3, 10), '03-20', '04-18')).toBe(true);
    expect(isInRange(new Date(2027, 4, 1), '03-20', '04-18')).toBe(false);
  });
  it('her temanın üç dilde adı var', () => {
    for (const lang of Object.keys(dictionaries) as Lang[]) {
      for (const s of SEASONS) expect(translate(lang, `season_${s.id}_name` as StringKey)).not.toBe(`season_${s.id}_name`);
    }
  });
});
