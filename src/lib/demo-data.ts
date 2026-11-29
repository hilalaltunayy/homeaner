import type { ChoreIconName } from '@/components/icons';
import type { StringKey } from '@/i18n/strings';

import type { Assignment, Family, LedgerEntry, Member, Reward } from './types';

/** Supabase bağlı değilken uygulamayı gezmek için örnek kovan. */

const at = (dayOffset: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

export const demoFamily: Family = {
  id: 'demo-family',
  name: 'Yılmaz Kovanı',
  balRate: 1,
  currency: 'TRY',
  penaltiesEnabled: true,
};

export const demoMembers: Member[] = [
  { id: 'm-ayse', familyId: demoFamily.id, userId: 'demo-user', displayName: 'Ayşe', role: 'owner', birthYear: 1988, avatarColor: '#FFC531' },
  { id: 'm-mehmet', familyId: demoFamily.id, userId: 'demo-user-2', displayName: 'Mehmet', role: 'parent', birthYear: 1986, avatarColor: '#7FB7E8' },
  { id: 'm-ali', familyId: demoFamily.id, userId: null, displayName: 'Ali', role: 'child', birthYear: 2014, avatarColor: '#FF9A7E' },
  { id: 'm-ece', familyId: demoFamily.id, userId: null, displayName: 'Ece', role: 'child', birthYear: 2018, avatarColor: '#6FD1A8' },
];

const base = {
  familyId: demoFamily.id,
  description: null,
  parentNote: null,
  photoUrl: null,
  ai: null,
  penaltyValue: 0,
  repeatDays: null as number[] | null,
  repeatActive: true,
  submittedAt: null as string | null,
};

export const demoAssignments: Assignment[] = [
  { ...base, id: 'a1', taskId: 't1', title: 'Çamaşırları makineye at ve başlat', icon: 'laundry', assigneeId: 'm-ali', createdById: 'm-ayse', dueAt: at(0, 21), balValue: 10, penaltyValue: 5, proofRequired: true, status: 'assigned' },
  { ...base, id: 'a2', taskId: 't2', title: 'Salonu süpür', icon: 'sweep', repeatDays: [1, 3, 5], assigneeId: 'm-ece', createdById: 'm-ayse', dueAt: at(0, 21, 30), balValue: 15, penaltyValue: 7, proofRequired: true, status: 'in_progress' },
  {
    ...base,
    id: 'a3',
    taskId: 't3',
    title: 'Odanı topla',
    icon: 'bed',
    assigneeId: 'm-ali',
    createdById: 'm-ayse',
    dueAt: at(0, 22),
    balValue: 15,
    proofRequired: true,
    status: 'submitted',
    submittedAt: at(0, 17),
    ai: { verdict: 'partial', confidence: 72, explanation: 'Zemin toplanmış ve yatak düzeltilmiş görünüyor. Sandalyenin üzerinde hâlâ kıyafetler var.' },
  },
  {
    ...base,
    id: 'a6',
    taskId: 't6',
    title: 'Oyuncaklarını kutuya topla',
    icon: 'toys',
    assigneeId: 'm-ece',
    createdById: 'm-mehmet',
    dueAt: at(0, 20),
    balValue: 5,
    proofRequired: true,
    status: 'submitted',
    submittedAt: at(0, 16, 30),
    ai: { verdict: 'done', confidence: 94, explanation: 'Oyuncaklar kutuda, halı boş görünüyor.' },
  },
  { ...base, id: 'a4', taskId: 't4', title: 'Çiçekleri sula', icon: 'plant', assigneeId: 'm-ece', createdById: 'm-mehmet', dueAt: at(-1, 19), balValue: 5, proofRequired: false, status: 'approved' },
  // Ortaya atılan görevler: kim isterse üstlenir
  { ...base, id: 'p1', taskId: 'tp1', title: 'Bulaşık makinesini boşalt', icon: 'dishwasher', assigneeId: null, createdById: 'm-ayse', dueAt: at(0, 22), balValue: 10, proofRequired: false, status: 'open' },
  { ...base, id: 'p2', taskId: 'tp2', title: 'Çöpü çıkar', icon: 'trash', assigneeId: null, createdById: 'm-ayse', dueAt: at(0, 22), balValue: 5, proofRequired: false, status: 'open' },
  { ...base, id: 'p3', taskId: 'tp3', title: 'Sofrayı kur', icon: 'table', assigneeId: null, createdById: 'm-ayse', dueAt: at(0, 21), balValue: 5, proofRequired: true, status: 'open' },
  { ...base, id: 'p4', taskId: 'tp4', title: 'Kediyi besle', icon: 'petfood', assigneeId: null, createdById: 'm-mehmet', dueAt: at(0, 23), balValue: 5, proofRequired: false, status: 'open' },
  { ...base, id: 'p5', taskId: 'tp5', title: 'Çamaşırları katla', icon: 'fold', assigneeId: null, createdById: 'm-ayse', dueAt: at(1, 18), balValue: 10, proofRequired: true, status: 'open' },
];

export const demoLedger: LedgerEntry[] = [
  { id: 'l1', memberId: 'm-ali', kind: 'task_reward', balDelta: 40, note: 'Geçen haftanın görevleri', createdAt: at(-6, 20) },
  { id: 'l2', memberId: 'm-ece', kind: 'task_reward', balDelta: 25, note: 'Geçen haftanın görevleri', createdAt: at(-6, 20) },
  { id: 'l3', memberId: 'm-ece', kind: 'task_reward', balDelta: 5, note: 'Çiçekleri sula', createdAt: at(-1, 19, 30) },
  { id: 'l4', memberId: 'm-ali', kind: 'reward_redeem', balDelta: -20, note: '30 dk ekstra tablet', createdAt: at(-3, 17) },
  // Ali'nin 3 günlük serisi
  { id: 'l5', memberId: 'm-ali', kind: 'task_reward', balDelta: 5, note: 'Çöpü çıkar', createdAt: at(-3, 19) },
  { id: 'l6', memberId: 'm-ali', kind: 'task_reward', balDelta: 5, note: 'Sofrayı kur', createdAt: at(-2, 19) },
  { id: 'l7', memberId: 'm-ali', kind: 'task_reward', balDelta: 15, note: 'Odanı topla', createdAt: at(-1, 20) },
];

export const demoRewards: Reward[] = [
  { id: 'r1', title: '30 dk ekstra tablet', costBal: 20, icon: 'homework' },
  { id: 'r2', title: 'Pizza akşamında seçim hakkı', costBal: 40, icon: 'cook' },
  { id: 'r3', title: 'Hafta sonu sinema', costBal: 120, icon: 'heart' },
];

/** Yeni görev ekranındaki hazır şablonlar. Başlık seçilen dile göre gelir. */
export const taskTemplates: { key: StringKey; icon: ChoreIconName; bal: number; minAge: number }[] = [
  { key: 'tpl_toys', icon: 'toys', bal: 5, minAge: 3 },
  { key: 'tpl_bed', icon: 'bed', bal: 15, minAge: 6 },
  { key: 'tpl_trash', icon: 'trash', bal: 5, minAge: 8 },
  { key: 'tpl_table', icon: 'table', bal: 5, minAge: 6 },
  { key: 'tpl_sweep', icon: 'sweep', bal: 15, minAge: 9 },
  { key: 'tpl_laundry', icon: 'laundry', bal: 10, minAge: 10 },
  { key: 'tpl_plant', icon: 'plant', bal: 5, minAge: 5 },
  { key: 'tpl_dishwasher', icon: 'dishwasher', bal: 10, minAge: 9 },
  { key: 'tpl_dishes', icon: 'dishes', bal: 10, minAge: 10 },
  { key: 'tpl_fold', icon: 'fold', bal: 10, minAge: 8 },
  { key: 'tpl_petfood', icon: 'petfood', bal: 5, minAge: 6 },
  { key: 'tpl_homework', icon: 'homework', bal: 10, minAge: 6 },
  { key: 'tpl_shopping', icon: 'shopping', bal: 15, minAge: 14 },
  { key: 'tpl_mop', icon: 'mop', bal: 15, minAge: 11 },
  { key: 'tpl_window', icon: 'window', bal: 15, minAge: 12 },
  { key: 'tpl_car', icon: 'car', bal: 20, minAge: 12 },
];
