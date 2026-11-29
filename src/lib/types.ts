/** Uygulama genelindeki alan tipleri. Veritabanı şemasıyla birebir eşleşir (supabase/migrations). */

export type MemberRole = 'owner' | 'parent' | 'teen' | 'child' | 'helper';

export type AssignmentStatus =
  | 'open' // ortada: henüz kimse üstlenmedi
  | 'unclaimed' // süresi doldu ve kimse üstlenmedi
  | 'assigned'
  | 'in_progress'
  | 'submitted'
  | 'approved'
  | 'expired'
  | 'penalized'
  | 'forgiven';

export type AiVerdict = {
  verdict: 'done' | 'partial' | 'not_done' | 'unclear';
  confidence: number; // 0–100
  explanation: string;
};

export type Family = {
  id: string;
  name: string;
  balRate: number; // 1 bal = balRate para birimi
  currency: string;
  penaltiesEnabled: boolean;
};

export type Member = {
  id: string;
  familyId: string;
  userId: string | null; // çocuk profillerinde boş olabilir
  displayName: string;
  role: MemberRole;
  birthYear: number | null;
  avatarColor: string;
};

export type Assignment = {
  id: string;
  taskId: string;
  familyId: string;
  title: string;
  description: string | null;
  icon: string;
  assigneeId: string | null; // null = ortada
  createdById: string | null;
  dueAt: string; // ISO
  balValue: number;
  penaltyValue: number;
  proofRequired: boolean;
  status: AssignmentStatus;
  parentNote: string | null;
  photoUrl: string | null;
  ai: AiVerdict | null;
};

export type LedgerEntry = {
  id: string;
  memberId: string;
  kind: 'task_reward' | 'task_penalty' | 'reward_redeem' | 'deposit' | 'bonus' | 'adjustment';
  balDelta: number;
  note: string | null;
  createdAt: string;
};

export type Reward = {
  id: string;
  title: string;
  costBal: number;
  icon: string;
};

export type NewTaskInput = {
  title: string;
  description?: string;
  icon: string;
  assigneeId: string | null; // null = ortaya at
  dueAt: string;
  balValue: number;
  penaltyValue: number;
  proofRequired: boolean;
};

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export const isParentRole = (role: MemberRole) => role === 'owner' || role === 'parent';
