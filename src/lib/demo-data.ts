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
  penaltiesEnabled: false,
};

export const demoMembers: Member[] = [
  { id: 'm-ayse', familyId: demoFamily.id, userId: 'demo-user', displayName: 'Ayşe', role: 'owner', birthYear: 1988, avatarColor: '#FFC531' },
  { id: 'm-mehmet', familyId: demoFamily.id, userId: 'demo-user-2', displayName: 'Mehmet', role: 'parent', birthYear: 1986, avatarColor: '#7FB7E8' },
  { id: 'm-ali', familyId: demoFamily.id, userId: null, displayName: 'Ali', role: 'child', birthYear: 2014, avatarColor: '#FF9A7E' },
  { id: 'm-ece', familyId: demoFamily.id, userId: null, displayName: 'Ece', role: 'child', birthYear: 2018, avatarColor: '#6FD1A8' },
];

const base = { familyId: demoFamily.id, description: null, parentNote: null, photoUrl: null, ai: null, penaltyValue: 0 };

export const demoAssignments: Assignment[] = [
  { ...base, id: 'a1', taskId: 't1', title: 'Çamaşırları makineye at ve başlat', icon: 'shirt-outline', assigneeId: 'm-ali', createdById: 'm-ayse', dueAt: at(0, 18), balValue: 10, proofRequired: true, status: 'assigned' },
  { ...base, id: 'a2', taskId: 't2', title: 'Salonu süpür', icon: 'sparkles-outline', assigneeId: 'm-ece', createdById: 'm-ayse', dueAt: at(0, 19), balValue: 15, proofRequired: true, status: 'in_progress' },
  {
    ...base,
    id: 'a3',
    taskId: 't3',
    title: 'Odanı topla',
    icon: 'bed-outline',
    assigneeId: 'm-ali',
    createdById: 'm-ayse',
    dueAt: at(0, 20),
    balValue: 15,
    proofRequired: true,
    status: 'submitted',
    ai: {
      verdict: 'partial',
      confidence: 72,
      explanation: 'Zemin toplanmış ve yatak düzeltilmiş görünüyor. Sandalyenin üzerinde hâlâ kıyafetler var.',
    },
  },
  { ...base, id: 'a4', taskId: 't4', title: 'Oyuncaklarını kutuya topla', icon: 'cube-outline', assigneeId: 'm-ece', createdById: 'm-mehmet', dueAt: at(-1, 19), balValue: 5, proofRequired: false, status: 'approved' },
  { ...base, id: 'a5', taskId: 't5', title: 'Bulaşık makinesini boşalt', icon: 'restaurant-outline', assigneeId: 'm-mehmet', createdById: 'm-ayse', dueAt: at(1, 9), balValue: 10, proofRequired: false, status: 'assigned' },
];

export const demoLedger: LedgerEntry[] = [
  { id: 'l1', memberId: 'm-ali', kind: 'task_reward', balDelta: 40, note: 'Geçen haftanın görevleri', createdAt: at(-6, 20) },
  { id: 'l2', memberId: 'm-ece', kind: 'task_reward', balDelta: 25, note: 'Geçen haftanın görevleri', createdAt: at(-6, 20) },
  { id: 'l3', memberId: 'm-ece', kind: 'task_reward', balDelta: 5, note: 'Oyuncaklarını kutuya topla', createdAt: at(-1, 19, 30) },
  { id: 'l4', memberId: 'm-ali', kind: 'reward_redeem', balDelta: -20, note: '30 dk ekstra tablet', createdAt: at(-3, 17) },
];

export const demoRewards: Reward[] = [
  { id: 'r1', title: '30 dk ekstra tablet', costBal: 20, icon: 'tablet-portrait-outline' },
  { id: 'r2', title: 'Pizza akşamında seçim hakkı', costBal: 40, icon: 'pizza-outline' },
  { id: 'r3', title: 'Hafta sonu sinema', costBal: 120, icon: 'film-outline' },
];

export const taskTemplates = [
  { title: 'Oyuncaklarını topla', icon: 'cube-outline', bal: 5, minAge: 3 },
  { title: 'Odanı topla', icon: 'bed-outline', bal: 15, minAge: 6 },
  { title: 'Çöpü çıkar', icon: 'trash-outline', bal: 5, minAge: 8 },
  { title: 'Sofrayı kur', icon: 'restaurant-outline', bal: 5, minAge: 6 },
  { title: 'Salonu süpür', icon: 'sparkles-outline', bal: 15, minAge: 9 },
  { title: 'Çamaşırları makineye at', icon: 'shirt-outline', bal: 10, minAge: 10 },
  { title: 'Çiçekleri sula', icon: 'leaf-outline', bal: 5, minAge: 5 },
  { title: 'Bulaşık makinesini boşalt', icon: 'water-outline', bal: 10, minAge: 9 },
] as const;
