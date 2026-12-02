/** Uygulama genelindeki alan tipleri. Veritabanı şemasıyla birebir eşleşir (supabase/migrations). */

import type { InvisibleKind, KindnessKind, SkillId, SkillStatus } from './family-life';
import type { ChallengeTheme, CheerKind, VerifyReason } from './social';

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
  /** Tekrarlayan görevin günleri (1 = Pazartesi … 7 = Pazar); bir kerelikse null. */
  repeatDays: number[] | null;
  repeatActive: boolean;
  /** Son kanıtın gönderildiği an (Vız notu beklenirken kullanılır). */
  submittedAt: string | null;
};

export type NotificationKind =
  | 'task_assigned'
  | 'task_open'
  | 'task_claimed'
  | 'proof_submitted'
  | 'task_approved'
  | 'task_redo'
  | 'due_soon'
  | 'task_penalized'
  | 'member_joined'
  | 'reward_requested'
  | 'reward_approved'
  | 'reward_rejected'
  | 'bonus_received'
  | 'badge_earned'
  | 'goal_reached'
  | 'friend_request'
  | 'friend_accepted'
  | 'hive_cheer'
  | 'challenge_invite'
  | 'event_completed'
  | 'dream_reached'
  | 'home_care_due'
  | 'skill_mastered';

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  params: Record<string, string | number>;
  assignmentId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type LedgerEntry = {
  id: string;
  memberId: string;
  kind: 'task_reward' | 'task_penalty' | 'reward_redeem' | 'deposit' | 'bonus' | 'adjustment' | 'dream_contribution';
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

/** Ödül isteği: çocuk ister, ebeveyn onaylayınca bal kavanozdan düşer. */
export type Redemption = {
  id: string;
  memberId: string;
  rewardId: string;
  title: string;
  costBal: number;
  status: 'requested' | 'approved' | 'rejected' | 'cancelled';
  createdAt: string;
  decidedAt: string | null;
};

/** Birikim hedefi: kişi başına bir aktif hedef. */
export type Goal = {
  id: string;
  memberId: string;
  title: string;
  targetBal: number;
  reachedAt: string | null;
};

/** Kavanoz özeti: bakiye, onay bekleyen isteklere ayrılan bal, görev sayısı ve seri. */
export type MemberStats = {
  memberId: string;
  balance: number;
  reserved: number;
  tasksDone: number;
  tasksWeek: number;
  currentStreak: number;
  bestStreak: number;
};

export type BadgeId =
  | 'first_task'
  | 'tasks_10'
  | 'tasks_50'
  | 'tasks_100'
  | 'streak_3'
  | 'streak_7'
  | 'streak_30'
  | 'saver_100'
  | 'saver_500'
  | 'first_reward'
  | 'goal_reached';

export type EarnedBadge = { memberId: string; badge: BadgeId; earnedAt: string };

/** Kovan Puanı: bu hafta, geçen hafta ve başka ailelerin gördüğü doğrulanmış puan. */
export type FamilyScore = {
  score: number;
  previous: number;
  done: number;
  missed: number;
  completion: number;
  participation: number;
  activeDays: number;
  verifiedScore: number;
  verifiedDone: number;
  ranked: boolean;
  unverified: Partial<Record<VerifyReason, number>>;
};

export type Friend = {
  linkId: string;
  familyId: string;
  alias: string;
  status: 'pending' | 'accepted';
  incoming: boolean;
  score: number | null;
  /** Bu hafta bu dosta gönderdiğimiz tebrikler */
  sent: CheerKind[];
};

export type SocialOverview = {
  enabled: boolean;
  alias: string | null;
  league: boolean;
  code: string | null; // sadece ebeveyn görür
  cheers: Partial<Record<CheerKind, number>>;
  friends: Friend[];
};

export type LeagueRow = { position: number; alias: string; score: number; me: boolean };
export type League = { total: number; top: LeagueRow[]; me: LeagueRow | null };

export type Challenge = {
  id: string;
  theme: ChallengeTheme;
  target: number;
  endsAt: string;
  mine: boolean;
  status: 'invited' | 'joined';
  shared: boolean;
  progress: number;
  ours: number;
  partners: string[];
};

export type SocialEvent = {
  id: string;
  startsOn: string;
  endsOn: string;
  target: number;
  active: boolean;
  progress: number;
  earned: boolean;
};

/** Adil Paylaşım Karnesi: haftalık emek (görev başı 15 dk + görünmeyen iş) */
/** Kovanın Aile+ aboneliği (RevenueCat webhook'u entitlements tablosuna yazar). */
export type Entitlement = { active: boolean; expiresAt: string | null; willRenew: boolean; isTrial: boolean };

export type FairShare = {
  weekStart: string;
  totalMinutes: number;
  meetingDone: boolean;
  members: {
    memberId: string;
    tasks: number;
    taskMinutes: number;
    invisibleMinutes: number;
    kinds: Partial<Record<InvisibleKind, number>>;
    share: number;
  }[];
};
export type InvisibleEntry = { id: string; memberId: string; kind: InvisibleKind; minutes: number; createdAt: string };

export type Dream = {
  id: string;
  title: string;
  icon: string;
  target: number;
  progress: number;
  reachedAt: string | null;
  contributors: { memberId: string; bal: number }[];
};

export type HomeCare = { id: string; title: string; icon: string; everyDays: number; nextDueOn: string; lastDoneOn: string | null };

export type KindnessSummary = {
  month: number;
  total: number;
  kinds: Partial<Record<KindnessKind, number>>;
  recent: { id: string; memberId: string; kind: KindnessKind; createdAt: string }[];
};

export type MemberSkill = { memberId: string; skillId: SkillId; status: SkillStatus };

export type NewTaskInput = {
  title: string;
  description?: string;
  icon: string;
  assigneeId: string | null; // null = ortaya at
  dueAt: string;
  balValue: number;
  penaltyValue: number;
  proofRequired: boolean;
  /** Tekrar günleri; verilirse dueTime da gerekir. */
  repeatDays?: number[] | null;
  /** "HH:MM", kovanın saat diliminde. */
  dueTime?: string | null;
};

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export const isParentRole = (role: MemberRole) => role === 'owner' || role === 'parent';
