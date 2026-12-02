/**
 * Büyükleri de bağlayan aile özellikleri: sabit listeler ve saf hesaplar (veritabanıyla aynı kurallar).
 */
import type { IconName } from '@/components/ui';

export type InvisibleKind = 'planning' | 'appointments' | 'shopping_list' | 'school' | 'meal_plan' | 'care' | 'finance' | 'other';
export const INVISIBLE_KINDS: { kind: InvisibleKind; icon: IconName }[] = [
  { kind: 'planning', icon: 'calendar-outline' },
  { kind: 'appointments', icon: 'medkit-outline' },
  { kind: 'shopping_list', icon: 'list-outline' },
  { kind: 'school', icon: 'school-outline' },
  { kind: 'meal_plan', icon: 'restaurant-outline' },
  { kind: 'care', icon: 'heart-outline' },
  { kind: 'finance', icon: 'wallet-outline' },
  { kind: 'other', icon: 'ellipsis-horizontal-circle-outline' },
];
export const INVISIBLE_MINUTES = [15, 30, 60];
/** Bir görev karnede kaç dakika sayılır */
export const TASK_MINUTES = 15;

export type KindnessKind = 'recycle' | 'donate' | 'help_neighbor' | 'help_elder' | 'nature' | 'animal' | 'kind_words' | 'share';
export const KINDNESS_KINDS: { kind: KindnessKind; emoji: string }[] = [
  { kind: 'recycle', emoji: '♻️' },
  { kind: 'donate', emoji: '🎁' },
  { kind: 'help_neighbor', emoji: '🏠' },
  { kind: 'help_elder', emoji: '👵' },
  { kind: 'nature', emoji: '🌱' },
  { kind: 'animal', emoji: '🐾' },
  { kind: 'kind_words', emoji: '💬' },
  { kind: 'share', emoji: '🤝' },
];

/** Hazır ev bakımları: kaç günde bir */
export const HOME_CARE_PRESETS: { id: string; icon: string; every: number }[] = [
  { id: 'boiler', icon: 'tools', every: 365 },
  { id: 'ac_filter', icon: 'spray', every: 90 },
  { id: 'water_filter', icon: 'dishwasher', every: 180 },
  { id: 'fridge_clean', icon: 'fridge', every: 30 },
  { id: 'washer_descale', icon: 'laundry', every: 30 },
  { id: 'smoke_alarm', icon: 'bulb', every: 180 },
  { id: 'hood_filter', icon: 'cook', every: 90 },
  { id: 'car_inspection', icon: 'car', every: 730 },
  { id: 'tires', icon: 'car', every: 182 },
];

export type SkillId =
  | 'wash_hands' | 'brush_teeth' | 'tidy_toys' | 'dress_self' | 'set_table' | 'water_plants' | 'phone_number'
  | 'make_bed' | 'pack_bag' | 'sort_laundry' | 'make_sandwich' | 'load_dishwasher' | 'vacuum' | 'make_breakfast'
  | 'handle_money' | 'shopping_list' | 'use_washer' | 'simple_meal' | 'plan_week';

/** Beceri yolu: hangi yaştan itibaren önerilir */
export const SKILLS: { id: SkillId; age: number; icon: string }[] = [
  { id: 'wash_hands', age: 3, icon: 'bath' },
  { id: 'brush_teeth', age: 3, icon: 'teeth' },
  { id: 'tidy_toys', age: 3, icon: 'toys' },
  { id: 'dress_self', age: 4, icon: 'hanger' },
  { id: 'set_table', age: 5, icon: 'table' },
  { id: 'water_plants', age: 5, icon: 'plant' },
  { id: 'phone_number', age: 5, icon: 'heart' },
  { id: 'make_bed', age: 6, icon: 'bed' },
  { id: 'pack_bag', age: 7, icon: 'backpack' },
  { id: 'sort_laundry', age: 7, icon: 'laundry' },
  { id: 'make_sandwich', age: 7, icon: 'cook' },
  { id: 'load_dishwasher', age: 8, icon: 'dishwasher' },
  { id: 'vacuum', age: 9, icon: 'sweep' },
  { id: 'make_breakfast', age: 9, icon: 'bake' },
  { id: 'handle_money', age: 9, icon: 'bills' },
  { id: 'shopping_list', age: 10, icon: 'shopping' },
  { id: 'use_washer', age: 11, icon: 'laundry' },
  { id: 'simple_meal', age: 12, icon: 'cook' },
  { id: 'plan_week', age: 13, icon: 'book' },
];
export type SkillStatus = 'learning' | 'mastered';

/** Bakım durumu: bugüne göre gecikmiş / yakında (3 gün) / zamanı var */
export function careStatus(nextDueOn: string, today: Date = new Date()): { state: 'overdue' | 'today' | 'soon' | 'ok'; days: number } {
  const [y, m, d] = nextDueOn.slice(0, 10).split('-').map(Number);
  const due = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((due - now) / 86_400_000);
  return { state: days < 0 ? 'overdue' : days === 0 ? 'today' : days <= 3 ? 'soon' : 'ok', days };
}

/** Karne dengesi: yetişkinler arasındaki en büyük pay farkı 30 puanı geçerse dengesiz */
export function fairBalance(adultShares: number[]): 'balanced' | 'unbalanced' | 'empty' {
  const s = adultShares.filter((x) => x >= 0);
  if (s.length < 2 || s.every((x) => x === 0)) return 'empty';
  return Math.max(...s) - Math.min(...s) > 30 ? 'unbalanced' : 'balanced';
}

/** Yaşa göre önerilen beceriler (bir sonraki 2 yıl dahil) */
export function skillsForAge(age: number | null) {
  if (age === null) return SKILLS;
  return SKILLS.filter((s) => s.age <= age + 2);
}

export const FAMILY_FEATURES = ['fair', 'dream', 'care', 'kindness', 'skills'] as const;
export type FamilyFeature = (typeof FAMILY_FEATURES)[number];
