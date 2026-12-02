/**
 * Sosyal ağın saf kuralları. Asıl hesap veritabanındadır (private.score_calc); burada demo modu,
 * ekran açıklamaları ve birim testleri için aynı kurallar tutulur.
 */

export type VerifyReason = 'no_photo' | 'too_fast' | 'self_approved' | 'reused_photo' | 'ai_rejected';
export const VERIFY_REASONS: VerifyReason[] = ['no_photo', 'too_fast', 'self_approved', 'reused_photo', 'ai_rejected'];

export type CheerKind = 'bravo' | 'applause' | 'heart' | 'strong';
export const CHEERS: { kind: CheerKind; emoji: string }[] = [
  { kind: 'bravo', emoji: '🎉' },
  { kind: 'applause', emoji: '👏' },
  { kind: 'heart', emoji: '💛' },
  { kind: 'strong', emoji: '💪' },
];

export type ChallengeTheme = 'teamwork' | 'clean_home' | 'weekend' | 'kitchen' | 'green' | 'kindness';
export const CHALLENGE_THEMES: ChallengeTheme[] = ['teamwork', 'clean_home', 'weekend', 'kitchen', 'green', 'kindness'];
export const CHALLENGE_TARGETS = [10, 20, 30, 50];
export const CHALLENGE_DAYS = [7, 14, 30];

/** Mevsimlik etkinlikler (veritabanındaki social_events ile aynı). */
export const EVENTS = [
  { id: 'december_2026', startsOn: '2026-12-01', endsOn: '2026-12-19', target: 20 },
  { id: 'newyear_2027', startsOn: '2026-12-20', endsOn: '2027-01-05', target: 15 },
  { id: 'spring_2027', startsOn: '2027-03-20', endsOn: '2027-04-18', target: 30 },
] as const;

/** Sıralamaya girmek için haftalık en az görev. */
export const MIN_RANKED_TASKS = 5;

/**
 * Kovan Puanı (0–100). Bal miktarı hiç kullanılmaz.
 * 50 tamamlama + 30 katılım + 20 düzenlilik; 5'ten az görevde orantılı küçülür.
 */
export function kovanScore(input: { done: number; missed: number; people: number; members: number; days: number; elapsed: number }) {
  const completion = input.done + input.missed === 0 ? 0 : input.done / (input.done + input.missed);
  const participation = input.members === 0 ? 0 : Math.min(1, input.people / input.members);
  const consistency = Math.min(1, input.days / Math.max(1, Math.min(7, input.elapsed)));
  const volume = Math.min(1, input.done / MIN_RANKED_TASKS);
  return {
    score: Math.round((50 * completion + 30 * participation + 20 * consistency) * volume),
    completion: Math.round(100 * completion),
    participation: Math.round(100 * participation),
    ranked: input.done >= MIN_RANKED_TASKS,
  };
}

/** Takma ad kuralı (veritabanıyla aynı): 3–24 harf, iletişim bilgisi yok. */
export function aliasProblem(alias: string): boolean {
  const a = alias.trim().replace(/\s+/g, ' ');
  return a.length < 3 || a.length > 24 || /(@|https?:|www\.|[0-9]{4,})/i.test(a);
}

/** Haftanın başlangıcı (Pazartesi 00:00, cihaz saati). */
export function weekStart(now: Date = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
