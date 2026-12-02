import { useCallback, useEffect, useState } from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Lang } from '@/i18n/strings';
import { translate } from '@/providers/prefs';

import { sandboxPhotoUrl } from '@/components/proof-photo';

import { earnedBadges, localDay, streakFromDays } from './badges';
import { DEVICE_CODE_ALPHABET, DEVICE_CODE_MINUTES, PIN_RE } from './device-code';
import { demoAssignments, demoFamily, demoLedger, demoMembers, demoRewards } from './demo-data';
import { nextOccurrence } from './repeat';
import { TASK_MINUTES, type InvisibleKind, type KindnessKind, type SkillId, type SkillStatus } from './family-life';
import { aliasProblem, EVENTS, kovanScore, weekStart, type ChallengeTheme, type CheerKind } from './social';
import { PROOF_BUCKET, supabase, vizEnabled } from './supabase';
import type {
  AiVerdict,
  AppNotification,
  Assignment,
  BadgeId,
  Challenge,
  Dream,
  ChatMessage,
  EarnedBadge,
  FamilyScore,
  FairShare,
  HomeCare,
  InvisibleEntry,
  Entitlement,
  KindnessSummary,
  Friend,
  Goal,
  League,
  LedgerEntry,
  Member,
  MemberSkill,
  MemberStats,
  NewTaskInput,
  Redemption,
  Reward,
  SocialEvent,
  SocialOverview,
} from './types';

/**
 * Veri katmanı. Ekranlar sadece bu arayüzü bilir; arkada Supabase mi demo mu olduğu fark etmez.
 * Bal ve durum değişiklikleri hep veritabanı fonksiyonlarından (RPC) geçer, istemci doğrudan yazmaz.
 */
export interface Repo {
  listMembers(familyId: string): Promise<Member[]>;
  listAssignments(familyId: string): Promise<Assignment[]>;
  getAssignment(id: string): Promise<Assignment | null>;
  createTask(familyId: string, input: NewTaskInput, createdById: string): Promise<string>;
  startAssignment(id: string): Promise<void>;
  submitProof(assignment: Assignment, localUri: string | null, note: string | undefined, lang: Lang): Promise<void>;
  decide(id: string, approve: boolean, note?: string): Promise<void>;
  forgive(id: string): Promise<void>;
  /** Ortadaki görevi bir üyeye verir. Başkası daha önce aldıysa E_ALREADY_CLAIMED hatası. */
  claim(id: string, memberId: string): Promise<void>;
  /** Üye bu görevi "geç" dedi; kaydırma destesinde bir daha gösterilmez. */
  pass(id: string, memberId: string): Promise<void>;
  listPasses(familyId: string, memberId: string): Promise<string[]>;
  setPenalties(familyId: string, enabled: boolean): Promise<void>;
  balances(familyId: string): Promise<Record<string, number>>;
  listLedger(familyId: string): Promise<LedgerEntry[]>;
  listRewards(familyId: string): Promise<Reward[]>;
  createInvite(familyId: string): Promise<string>;
  askViz(familyId: string, messages: ChatMessage[], lang: Lang): Promise<string>;

  // --- Üye yönetimi (2. adım) ---
  addMember(familyId: string, input: NewMemberInput): Promise<string>;
  updateMember(id: string, patch: { displayName?: string; birthYear?: number | null; avatarColor?: string }): Promise<void>;
  /** Üye silinmez, arşivlenir: bal geçmişi korunur, açık görevleri ortaya döner. */
  archiveMember(id: string): Promise<void>;
  setPin(memberId: string, pin: string): Promise<void>;
  /** Yanlışsa false; 5 yanlıştan sonra E_PIN_LOCKED. */
  verifyPin(memberId: string, pin: string): Promise<boolean>;
  membersWithPin(familyId: string): Promise<string[]>;
  /** Çocuğun kendi cihazı için 15 dakikalık 6 haneli bağlama kodu. */
  createDeviceCode(memberId: string): Promise<string>;
  unlinkDevice(memberId: string): Promise<void>;

  // --- Görev döngüsü ve bildirimler (3. adım) ---
  listNotifications(): Promise<AppNotification[]>;
  markAllNotificationsRead(): Promise<void>;
  /** Tekrarlayan görevin bundan sonraki tekrarlarını durdurur (açıktaki iş kalır). */
  stopRepeat(taskId: string): Promise<void>;
  /** Telefon bildirimi için cihaz anahtarını kaydeder (sadece telefonda). */
  registerPushToken(token: string, platform: 'ios' | 'android', locale: Lang): Promise<void>;
  /**
   * Kovandaki değişiklikleri canlı dinler (başka biri görev ekleyince / onaylayınca ekran tazelenir).
   * Dönen fonksiyon dinlemeyi bırakır.
   */
  watch(familyId: string, userId: string): () => void;
  /** Kovanın saat dilimini kaydeder (tekrarlayan görevlerin saati buna göre hesaplanır). */
  setTimezone(familyId: string, timezone: string): Promise<void>;

  // --- Kavanoz, ödüller, hedefler, seri ve rozetler (4. adım) ---
  /** Ödül ekler (id yoksa) ya da günceller. Sadece ebeveyn. */
  saveReward(familyId: string, reward: { id?: string; title: string; icon: string; costBal: number }): Promise<string>;
  archiveReward(id: string): Promise<void>;
  /** Bekleyen istekler + son 30 gündeki kararlar. */
  listRedemptions(familyId: string): Promise<Redemption[]>;
  /** Ödül ister; bal yetmezse E_NOT_ENOUGH_BAL. Bal ebeveyn onaylayınca düşer. */
  requestReward(rewardId: string, memberId: string): Promise<void>;
  decideRedemption(id: string, approve: boolean): Promise<void>;
  cancelRedemption(id: string): Promise<void>;
  /** Ebeveyn ekstra bal verir (artı) ya da düzeltme yapar (eksi). */
  giveBonus(memberId: string, bal: number, note: string | null): Promise<void>;
  listGoals(familyId: string): Promise<Goal[]>;
  setGoal(memberId: string, title: string, targetBal: number): Promise<void>;
  removeGoal(id: string): Promise<void>;
  memberStats(familyId: string): Promise<MemberStats[]>;
  listBadges(familyId: string): Promise<EarnedBadge[]>;

  // --- Sosyal ağ ---
  familyScore(familyId: string): Promise<FamilyScore>;
  socialOverview(familyId: string): Promise<SocialOverview>;
  /** Sosyal alanı açar ya da ayarlarını değiştirir. İlk açışta Kovan Sözü kabul edilmelidir. */
  saveSocial(familyId: string, alias: string, league: boolean, accept: boolean): Promise<void>;
  disableSocial(familyId: string): Promise<void>;
  requestFriend(familyId: string, code: string): Promise<void>;
  respondFriend(linkId: string, accept: boolean): Promise<void>;
  removeFriend(linkId: string): Promise<void>;
  sendCheer(familyId: string, toFamilyId: string, kind: CheerKind): Promise<void>;
  /** İlk 10 ve kendi sıran. */
  leagueTable(familyId: string): Promise<League>;
  /** Ligdeki bir takma adı bildirir (yalnızca ebeveyn). Raporları yalnızca yönetici görür. */
  reportAlias(familyId: string, alias: string, reason: 'inappropriate' | 'spam' | 'other'): Promise<void>;
  listChallenges(familyId: string): Promise<Challenge[]>;
  createChallenge(familyId: string, input: { theme: ChallengeTheme; target: number; days: number; friendIds: string[] }): Promise<void>;
  respondChallenge(challengeId: string, familyId: string, join: boolean): Promise<void>;
  listEvents(familyId: string): Promise<SocialEvent[]>;

  // --- Büyükler için aile özellikleri ---
  fairShare(familyId: string, weekOffset: number): Promise<FairShare>;
  logInvisible(memberId: string, kind: InvisibleKind, minutes: number): Promise<void>;
  /** Son 24 saatte bu kişinin yazdığı görünmeyen işler (geri almak için) */
  recentInvisible(familyId: string, memberId: string): Promise<InvisibleEntry[]>;
  undoInvisible(id: string): Promise<void>;
  markMeeting(familyId: string): Promise<void>;
  dream(familyId: string): Promise<Dream | null>;
  createDream(familyId: string, title: string, icon: string, target: number): Promise<void>;
  contributeDream(dreamId: string, memberId: string, bal: number): Promise<void>;
  archiveDream(dreamId: string): Promise<void>;
  listHomeCare(familyId: string): Promise<HomeCare[]>;
  addHomeCare(familyId: string, input: { title: string; icon: string; everyDays: number; nextDueOn: string }): Promise<void>;
  doneHomeCare(id: string): Promise<void>;
  removeHomeCare(id: string): Promise<void>;
  kindness(familyId: string): Promise<KindnessSummary>;
  logKindness(memberId: string, kind: KindnessKind): Promise<void>;
  listSkills(familyId: string): Promise<MemberSkill[]>;
  setSkill(memberId: string, skillId: SkillId, status: SkillStatus | null): Promise<void>;
  /** Hesap silmeden önce: kaç kovanda tek ebeveyn olduğunu söyler (tek ise kovan da silinir). */
  deletionPreview(): Promise<{ soleFamilies: number; families: number }>;
  /** Kovanın Aile+ durumu. */
  entitlement(familyId: string): Promise<Entitlement>;
}

export type NewMemberInput = {
  displayName: string;
  role: 'child' | 'teen' | 'helper';
  birthYear: number | null;
  avatarColor: string;
};

export { DEVICE_CODE_MINUTES, DEVICE_CODE_RE, PIN_RE } from './device-code';

// ---------- Değişiklik yayını: bir şey yazılınca açık ekranlar yenilenir ----------
const listeners = new Set<() => void>();
export const notifyChange = () => listeners.forEach((l) => l());
// Canlı güncellemeler art arda gelebilir (onay → defter → bildirim); ekranları tek seferde tazele
let pending: ReturnType<typeof setTimeout> | null = null;
const notifyChangeSoon = () => {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    notifyChange();
  }, 250);
};
/** Veri değişince çağrılacak fonksiyonu kaydeder; dönen fonksiyon kaydı siler. */
export function onRepoChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useQuery<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Çağıran bağımlılıkları kendisi verir (useEffect gibi)
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  const run = useCallback(fn, deps);

  const load = useCallback(() => {
    setLoading(true);
    run()
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [run]);

  useEffect(() => {
    load();
    listeners.add(load);
    return () => {
      listeners.delete(load);
    };
  }, [load]);

  return { data, error, loading, reload: load };
}

// ---------- Demo deposu (bellekte) ----------
const demo = {
  members: [...demoMembers],
  assignments: [...demoAssignments],
  ledger: [...demoLedger],
  passes: new Set<string>(), // `${assignmentId}:${memberId}`
  archived: new Set<string>(),
  pins: new Map<string, { pin: string; failed: number; lockedUntil: number }>(),
  deviceCodes: new Map<string, { memberId: string; expires: number }>(),
  rewards: demoRewards.map((r) => ({ ...r })),
  redemptions: [] as Redemption[],
  goals: [{ id: 'g1', memberId: 'm-ali', title: 'Lego seti', targetBal: 150, reachedAt: null }] as Goal[],
  badges: [] as EarnedBadge[],
  invisible: [
    { id: 'i1', memberId: 'm-ayse', kind: 'appointments', minutes: 30, createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString() },
    { id: 'i2', memberId: 'm-ayse', kind: 'planning', minutes: 45, createdAt: new Date(Date.now() - 86_400_000).toISOString() },
    { id: 'i3', memberId: 'm-mehmet', kind: 'shopping_list', minutes: 15, createdAt: new Date(Date.now() - 86_400_000).toISOString() },
  ] as InvisibleEntry[],
  meetingWeek: null as string | null,
  dreamState: {
    id: 'd1',
    title: 'Hafta sonu pikniği',
    icon: 'heart',
    target: 200,
    reachedAt: null,
    contributions: [
      { memberId: 'm-ali', bal: 25 },
      { memberId: 'm-ece', bal: 15 },
    ],
  } as { id: string; title: string; icon: string; target: number; reachedAt: string | null; contributions: { memberId: string; bal: number }[] } | null,
  homeCare: [
    { id: 'h1', title: 'Kombi bakımı', icon: 'tools', everyDays: 365, nextDueOn: dayFromNow(40), lastDoneOn: dayFromNow(-325) },
    { id: 'h2', title: 'Klima filtresi', icon: 'spray', everyDays: 90, nextDueOn: dayFromNow(-2), lastDoneOn: dayFromNow(-92) },
    { id: 'h3', title: 'Çamaşır makinesi kireç', icon: 'laundry', everyDays: 30, nextDueOn: dayFromNow(2), lastDoneOn: dayFromNow(-28) },
  ] as HomeCare[],
  kindnessActs: [
    { id: 'k1', memberId: 'm-ali', kind: 'recycle', createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString() },
    { id: 'k2', memberId: 'm-ece', kind: 'animal', createdAt: new Date(Date.now() - 86_400_000).toISOString() },
    { id: 'k3', memberId: 'm-ayse', kind: 'donate', createdAt: new Date(Date.now() - 5 * 86_400_000).toISOString() },
  ] as KindnessSummary['recent'],
  skills: [
    { memberId: 'm-ali', skillId: 'make_bed', status: 'mastered' },
    { memberId: 'm-ali', skillId: 'set_table', status: 'mastered' },
    { memberId: 'm-ali', skillId: 'load_dishwasher', status: 'learning' },
    { memberId: 'm-ece', skillId: 'tidy_toys', status: 'mastered' },
    { memberId: 'm-ece', skillId: 'dress_self', status: 'learning' },
  ] as MemberSkill[],
  social: { enabled: false, alias: null as string | null, league: false },
  friends: [] as Friend[],
  challenges: [
    { id: 'c1', theme: 'kitchen', target: 10, endsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), mine: true, status: 'joined', shared: false, progress: 4, ours: 4, partners: [] },
  ] as Challenge[],
  notifications: [
    { id: 'n1', kind: 'proof_submitted', params: { title: 'Odanı topla', name: 'Ali', bal: 15 }, assignmentId: 'a3', readAt: null, createdAt: new Date(Date.now() - 25 * 60_000).toISOString() },
    { id: 'n2', kind: 'proof_submitted', params: { title: 'Oyuncaklarını kutuya topla', name: 'Ece', bal: 5 }, assignmentId: 'a6', readAt: null, createdAt: new Date(Date.now() - 55 * 60_000).toISOString() },
    { id: 'n3', kind: 'member_joined', params: { name: 'Mehmet' }, assignmentId: null, readAt: new Date().toISOString(), createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString() },
  ] as AppNotification[],
};

// Demo defteri: her hareketten sonra rozet ve hedef kontrolü (veritabanındaki check_progress'in karşılığı)
function demoBalance(memberId: string) {
  return demo.ledger.filter((e) => e.memberId === memberId).reduce((sum, e) => sum + e.balDelta, 0);
}
function demoStreak(memberId: string) {
  const days = demo.ledger
    .filter((e) => e.memberId === memberId && e.kind === 'task_reward')
    .map((e) => localDay(new Date(e.createdAt)));
  return streakFromDays(days, localDay(new Date()));
}
function demoCheckProgress(memberId: string, silent = false) {
  const balance = demoBalance(memberId);
  const goal = demo.goals.find((g) => g.memberId === memberId && !g.reachedAt);
  if (goal && balance >= goal.targetBal) {
    goal.reachedAt = new Date().toISOString();
    const m = demo.members.find((x) => x.id === memberId);
    if (!silent) demoNotify('goal_reached', { title: goal.title, name: m?.displayName ?? '' }, null);
  }
  const earned = earnedBadges({
    tasksDone: demo.ledger.filter((e) => e.memberId === memberId && e.kind === 'task_reward').length,
    currentStreak: demoStreak(memberId).current,
    balance,
    redeemed: demo.ledger.filter((e) => e.memberId === memberId && e.kind === 'reward_redeem').length,
    goalsReached: demo.goals.filter((g) => g.memberId === memberId && g.reachedAt).length,
  });
  for (const badge of earned) {
    if (demo.badges.some((b) => b.memberId === memberId && b.badge === badge)) continue;
    demo.badges.push({ memberId, badge, earnedAt: new Date().toISOString() });
    if (!silent) demoNotify('badge_earned', { badge }, null);
  }
}
function demoAddLedger(e: Omit<LedgerEntry, 'id' | 'createdAt'>) {
  demo.ledger.unshift({ ...e, id: `l${Date.now()}${Math.random()}`, createdAt: new Date().toISOString() });
  demoCheckProgress(e.memberId);
}
// Örnek verideki hak edilmiş rozetler (bildirim üretmeden)
for (const m of demoMembers) demoCheckProgress(m.id, true);

const DEMO_FRIENDS: Friend[] = [
  { linkId: 'h1', familyId: 'f-gunes', alias: 'Güneş Kovanı', status: 'accepted', incoming: false, score: 82, sent: [] },
  { linkId: 'h2', familyId: 'f-lavanta', alias: 'Mor Lavanta', status: 'pending', incoming: true, score: null, sent: [] },
];
const DEMO_LEAGUE = [
  ['Güneş Kovanı', 96], ['Yıldız Petek', 93], ['Çınar Evi', 91], ['Mavi Arılar', 88], ['Bal Takımı', 85], ['Şen Kovan', 83],
  ['Pırıl Petek', 79], ['Dört Mevsim', 76], ['Kır Çiçekleri', 72], ['Limon Ağacı', 68], ['Neşeli Ev', 55],
] as const;

function demoScore(): FamilyScore {
  const from = weekStart().getTime();
  const done = demo.ledger.filter((e) => e.kind === 'task_reward' && new Date(e.createdAt).getTime() >= from);
  const missed = demo.assignments.filter((a) => ['expired', 'penalized', 'unclaimed'].includes(a.status) && new Date(a.dueAt).getTime() >= from).length;
  const members = demo.members.filter((m) => !demo.archived.has(m.id) && m.role !== 'helper').length;
  const people = new Set(done.map((e) => e.memberId)).size;
  const days = new Set(done.map((e) => localDay(new Date(e.createdAt)))).size;
  const elapsed = ((new Date().getDay() + 6) % 7) + 1;
  const s = kovanScore({ done: done.length, missed, people, members, days, elapsed });
  const verified = Math.max(0, done.length - 1);
  const v = kovanScore({ done: verified, missed, people, members, days, elapsed });
  return {
    score: s.score,
    previous: 64,
    done: done.length,
    missed,
    completion: s.completion,
    participation: s.participation,
    activeDays: days,
    verifiedScore: v.score,
    verifiedDone: verified,
    ranked: v.ranked,
    unverified: done.length ? { no_photo: 1 } : {},
  };
}

function dayFromNow(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localDay(d);
}

function demoNotify(kind: AppNotification['kind'], params: AppNotification['params'], assignmentId: string | null) {
  demo.notifications.unshift({ id: `n${Date.now()}${Math.random()}`, kind, params, assignmentId, readAt: null, createdAt: new Date().toISOString() });
}

// Demo PIN'leri de cihazda saklanır; yoksa sayfa yenilenince çocuk modu açık ama PIN kayıp kalırdı.
const DEMO_PINS_KEY = 'homeaner.demo.pins.v1';
AsyncStorage.getItem(DEMO_PINS_KEY)
  .then((raw) => {
    if (!raw) return;
    for (const [id, pin] of Object.entries(JSON.parse(raw) as Record<string, string>)) {
      demo.pins.set(id, { pin, failed: 0, lockedUntil: 0 });
    }
  })
  .catch(() => {});
const saveDemoPins = () =>
  AsyncStorage.setItem(DEMO_PINS_KEY, JSON.stringify(Object.fromEntries([...demo.pins].map(([k, v]) => [k, v.pin])))).catch(() => {});

/** Demo modunda çocuk cihazı bağlamak için (session.linkChildDevice kullanır). */
export function demoRedeemDeviceCode(code: string): string {
  const c = demo.deviceCodes.get(code.trim().toUpperCase());
  if (!c || c.expires < Date.now()) throw new Error('E_INVALID_DEVICE_CODE');
  demo.deviceCodes.delete(code.trim().toUpperCase());
  const m = demo.members.find((x) => x.id === c.memberId);
  if (!m) throw new Error('E_INVALID_DEVICE_CODE');
  m.userId = `demo-device-${m.id}`;
  return m.id;
}

function demoParentCheck(memberId: string) {
  const m = demo.members.find((x) => x.id === memberId && !demo.archived.has(x.id));
  if (!m) throw new Error('E_NOT_ALLOWED');
  return m;
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

const demoRepo: Repo = {
  async listMembers() {
    return demo.members.filter((m) => !demo.archived.has(m.id)).map((m) => ({ ...m }));
  },
  async addMember(familyId, input) {
    const id = `m-${Date.now()}`;
    demo.members.push({ id, familyId, userId: null, ...input });
    notifyChange();
    return id;
  },
  async updateMember(id, patch) {
    const m = demoParentCheck(id);
    Object.assign(m, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
    notifyChange();
  },
  async archiveMember(id) {
    const m = demoParentCheck(id);
    if (m.role === 'owner') throw new Error('E_CANNOT_REMOVE');
    demo.archived.add(id);
    m.userId = null;
    demo.assignments = demo.assignments.map((a) =>
      a.assigneeId === id && (a.status === 'assigned' || a.status === 'in_progress') ? { ...a, assigneeId: null, status: 'open' } : a,
    );
    notifyChange();
  },
  async setPin(memberId, pin) {
    demoParentCheck(memberId);
    if (!PIN_RE.test(pin)) throw new Error('E_PIN_FORMAT');
    demo.pins.set(memberId, { pin, failed: 0, lockedUntil: 0 });
    saveDemoPins();
    notifyChange();
  },
  async verifyPin(memberId, pin) {
    const p = demo.pins.get(memberId);
    if (!p) throw new Error('E_PIN_NOT_SET');
    if (p.lockedUntil > Date.now()) throw new Error('E_PIN_LOCKED');
    if (p.pin === pin) {
      p.failed = 0;
      return true;
    }
    p.failed += 1;
    if (p.failed >= 5) p.lockedUntil = Date.now() + 5 * 60_000;
    return false;
  },
  async membersWithPin() {
    return [...demo.pins.keys()];
  },
  async createDeviceCode(memberId) {
    const m = demoParentCheck(memberId);
    if (m.role !== 'child' && m.role !== 'teen') throw new Error('E_BAD_ROLE');
    if (m.userId) throw new Error('E_DEVICE_TAKEN');
    const alphabet = DEVICE_CODE_ALPHABET;
    const code = Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    for (const [k, v] of demo.deviceCodes) if (v.memberId === memberId) demo.deviceCodes.delete(k);
    demo.deviceCodes.set(code, { memberId, expires: Date.now() + DEVICE_CODE_MINUTES * 60_000 });
    return code;
  },
  async unlinkDevice(memberId) {
    const m = demoParentCheck(memberId);
    m.userId = null;
    notifyChange();
  },
  async listAssignments() {
    return [...demo.assignments].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  },
  async getAssignment(id) {
    return demo.assignments.find((a) => a.id === id) ?? null;
  },
  async createTask(familyId, input, createdById) {
    const id = `a${Date.now()}`;
    demo.assignments.push({
      id,
      taskId: `t${Date.now()}`,
      familyId,
      title: input.title,
      description: input.description ?? null,
      icon: input.icon,
      assigneeId: input.assigneeId,
      createdById,
      dueAt: input.dueAt,
      balValue: input.balValue,
      penaltyValue: input.penaltyValue,
      proofRequired: input.proofRequired,
      status: input.assigneeId ? 'assigned' : 'open',
      parentNote: null,
      photoUrl: null,
      ai: null,
      repeatDays: input.repeatDays ?? null,
      repeatActive: true,
      submittedAt: null,
    });
    notifyChange();
    return id;
  },
  async listNotifications() {
    return demo.notifications.map((n) => ({ ...n }));
  },
  async markAllNotificationsRead() {
    const now = new Date().toISOString();
    demo.notifications = demo.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now }));
    notifyChange();
  },
  async stopRepeat(taskId) {
    demo.assignments = demo.assignments.map((a) => (a.taskId === taskId ? { ...a, repeatActive: false } : a));
    notifyChange();
  },
  async registerPushToken() {},
  watch() {
    return () => {};
  },
  async setTimezone() {},
  async startAssignment(id) {
    patch(id, { status: 'in_progress' });
  },
  async submitProof(assignment, localUri, _note, lang) {
    patch(assignment.id, { status: 'submitted', photoUrl: localUri, parentNote: null, submittedAt: new Date().toISOString() });
    const who = demo.members.find((m) => m.id === assignment.assigneeId)?.displayName ?? '';
    demoNotify('proof_submitted', { title: assignment.title, name: who, bal: assignment.balValue }, assignment.id);
    if (localUri) {
      await wait(1200); // Vız'in fotoğrafa bakma süresini taklit eder
      patch(assignment.id, { ai: { verdict: 'done', confidence: 88, explanation: translate(lang, 'vizDemoPhoto') } });
    }
  },
  async claim(id, memberId) {
    const a = demo.assignments.find((x) => x.id === id);
    if (!a || a.status !== 'open') throw new Error('E_ALREADY_CLAIMED');
    patch(id, { assigneeId: memberId, status: 'assigned' });
    const who = demo.members.find((m) => m.id === memberId)?.displayName ?? '';
    demoNotify('task_claimed', { title: a.title, name: who, bal: a.balValue }, id);
  },
  async pass(id, memberId) {
    demo.passes.add(`${id}:${memberId}`);
    notifyChange();
  },
  async listPasses(_familyId, memberId) {
    return [...demo.passes].filter((p) => p.endsWith(`:${memberId}`)).map((p) => p.split(':')[0]);
  },
  async setPenalties(_familyId, enabled) {
    demoFamily.penaltiesEnabled = enabled;
    notifyChange();
  },
  async decide(id, approve, note) {
    const a = demo.assignments.find((x) => x.id === id);
    if (!a || !a.assigneeId) return;
    if (approve) {
      demoAddLedger({ memberId: a.assigneeId, kind: 'task_reward', balDelta: a.balValue, note: a.title });
      patch(id, { status: 'approved', parentNote: note ?? null });
      // Tekrarlayan görevse bir sonrakini üret (veritabanındaki generate_for_task'in demo karşılığı)
      if (a.repeatDays && a.repeatActive) {
        const hhmm = new Date(a.dueAt).toTimeString().slice(0, 5);
        const next = nextOccurrence(a.repeatDays, hhmm, new Date(Math.max(Date.now(), new Date(a.dueAt).getTime())));
        if (next) {
          demo.assignments.push({
            ...a,
            id: `a${Date.now()}`,
            dueAt: next.toISOString(),
            status: 'assigned',
            parentNote: null,
            photoUrl: null,
            ai: null,
            submittedAt: null,
          });
          notifyChange();
        }
      }
    } else {
      patch(id, { status: 'in_progress', parentNote: note ?? 'Bir daha bakar mısın?', ai: null, photoUrl: null });
    }
  },
  async forgive(id) {
    patch(id, { status: 'forgiven' });
  },
  async balances() {
    const out: Record<string, number> = {};
    for (const e of demo.ledger) out[e.memberId] = (out[e.memberId] ?? 0) + e.balDelta;
    return out;
  },
  async listLedger() {
    return demo.ledger;
  },
  async listRewards() {
    return [...demo.rewards].sort((a, b) => a.costBal - b.costBal);
  },
  async saveReward(_familyId, r) {
    const title = r.title.trim();
    if (!title || title.length > 60) throw new Error('E_BAD_TITLE');
    if (!Number.isInteger(r.costBal) || r.costBal < 1 || r.costBal > 100000) throw new Error('E_BAD_AMOUNT');
    const existing = r.id ? demo.rewards.find((x) => x.id === r.id) : undefined;
    const id = existing?.id ?? `r${Date.now()}`;
    if (existing) Object.assign(existing, { title, icon: r.icon, costBal: r.costBal });
    else demo.rewards.push({ id, title, icon: r.icon, costBal: r.costBal });
    notifyChange();
    return id;
  },
  async archiveReward(id) {
    demo.rewards = demo.rewards.filter((r) => r.id !== id);
    notifyChange();
  },
  async listRedemptions() {
    return [...demo.redemptions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async requestReward(rewardId, memberId) {
    const r = demo.rewards.find((x) => x.id === rewardId);
    if (!r) throw new Error('E_NOT_FOUND');
    const reserved = demo.redemptions
      .filter((x) => x.memberId === memberId && x.status === 'requested')
      .reduce((sum, x) => sum + x.costBal, 0);
    if (demoBalance(memberId) - reserved < r.costBal) throw new Error('E_NOT_ENOUGH_BAL');
    demo.redemptions.push({
      id: `rd${Date.now()}`,
      memberId,
      rewardId,
      title: r.title,
      costBal: r.costBal,
      status: 'requested',
      createdAt: new Date().toISOString(),
      decidedAt: null,
    });
    const m = demo.members.find((x) => x.id === memberId);
    demoNotify('reward_requested', { title: r.title, bal: r.costBal, name: m?.displayName ?? '' }, null);
    notifyChange();
  },
  async decideRedemption(id, approve) {
    const r = demo.redemptions.find((x) => x.id === id);
    if (!r || r.status !== 'requested') throw new Error('E_WRONG_STATE');
    if (approve) {
      if (demoBalance(r.memberId) < r.costBal) throw new Error('E_NOT_ENOUGH_BAL');
      demoAddLedger({ memberId: r.memberId, kind: 'reward_redeem', balDelta: -r.costBal, note: r.title });
    }
    r.status = approve ? 'approved' : 'rejected';
    r.decidedAt = new Date().toISOString();
    notifyChange();
  },
  async cancelRedemption(id) {
    const r = demo.redemptions.find((x) => x.id === id);
    if (!r || r.status !== 'requested') throw new Error('E_WRONG_STATE');
    r.status = 'cancelled';
    r.decidedAt = new Date().toISOString();
    notifyChange();
  },
  async giveBonus(memberId, bal, note) {
    if (!Number.isInteger(bal) || bal === 0 || Math.abs(bal) > 1000) throw new Error('E_BAD_AMOUNT');
    if (bal < 0 && demoBalance(memberId) + bal < 0) throw new Error('E_NOT_ENOUGH_BAL');
    demoAddLedger({ memberId, kind: bal > 0 ? 'bonus' : 'adjustment', balDelta: bal, note: note?.trim() || null });
    notifyChange();
  },
  async listGoals() {
    return demo.goals.filter((g) => !demo.archived.has(g.memberId));
  },
  async setGoal(memberId, title, targetBal) {
    const t = title.trim();
    if (!t || t.length > 60) throw new Error('E_BAD_TITLE');
    if (!Number.isInteger(targetBal) || targetBal < 1 || targetBal > 100000) throw new Error('E_BAD_AMOUNT');
    demo.goals = demo.goals.filter((g) => g.memberId !== memberId);
    demo.goals.push({ id: `g${Date.now()}`, memberId, title: t, targetBal, reachedAt: null });
    demoCheckProgress(memberId);
    notifyChange();
  },
  async removeGoal(id) {
    demo.goals = demo.goals.filter((g) => g.id !== id);
    notifyChange();
  },
  async memberStats() {
    const weekAgo = Date.now() - 7 * 86_400_000;
    return demo.members
      .filter((m) => !demo.archived.has(m.id))
      .map((m) => {
        const done = demo.ledger.filter((e) => e.memberId === m.id && e.kind === 'task_reward');
        const streak = demoStreak(m.id);
        return {
          memberId: m.id,
          balance: demoBalance(m.id),
          reserved: demo.redemptions
            .filter((x) => x.memberId === m.id && x.status === 'requested')
            .reduce((sum, x) => sum + x.costBal, 0),
          tasksDone: done.length,
          tasksWeek: done.filter((e) => new Date(e.createdAt).getTime() > weekAgo).length,
          currentStreak: streak.current,
          bestStreak: streak.best,
        };
      });
  },
  async listBadges() {
    return demo.badges;
  },
  async familyScore() {
    return demoScore();
  },
  async socialOverview() {
    return {
      ...demo.social,
      code: demo.social.enabled ? 'KVN482' : null,
      cheers: demo.social.enabled ? { bravo: 2, heart: 1 } : {},
      friends: demo.friends.map((f) => ({ ...f, sent: [...f.sent] })),
    };
  },
  async saveSocial(_familyId, alias, league, accept) {
    if (!demo.social.enabled && !accept) throw new Error('E_CONSENT_REQUIRED');
    if (aliasProblem(alias)) throw new Error('E_BAD_ALIAS');
    if (!demo.social.enabled) demo.friends = DEMO_FRIENDS.map((f) => ({ ...f, sent: [] }));
    demo.social = { enabled: true, alias: alias.trim().replace(/\s+/g, ' '), league };
    notifyChange();
  },
  async disableSocial() {
    demo.social = { enabled: false, alias: null, league: false };
    demo.friends = [];
    demo.challenges = demo.challenges.filter((c) => !c.shared);
    notifyChange();
  },
  async requestFriend(_familyId, code) {
    const clean = code.trim().toUpperCase();
    if (clean === 'KVN482') throw new Error('E_OWN_HIVE_CODE');
    if (!/^[A-Z2-9]{6}$/.test(clean)) throw new Error('E_INVALID_HIVE_CODE');
    if (demo.friends.some((f) => f.familyId === `f-${clean}`)) throw new Error('E_ALREADY_FRIENDS');
    demo.friends.push({ linkId: `h-${clean}`, familyId: `f-${clean}`, alias: `Kovan ${clean}`, status: 'pending', incoming: false, score: null, sent: [] });
    notifyChange();
  },
  async respondFriend(linkId, accept) {
    const f = demo.friends.find((x) => x.linkId === linkId);
    if (!f) throw new Error('E_NOT_FOUND');
    if (accept) Object.assign(f, { status: 'accepted', score: 74 });
    else demo.friends = demo.friends.filter((x) => x.linkId !== linkId);
    notifyChange();
  },
  async removeFriend(linkId) {
    demo.friends = demo.friends.filter((x) => x.linkId !== linkId);
    notifyChange();
  },
  async sendCheer(_familyId, toFamilyId, kind) {
    const f = demo.friends.find((x) => x.familyId === toFamilyId && x.status === 'accepted');
    if (!f) throw new Error('E_NOT_ALLOWED');
    if (!f.sent.includes(kind)) f.sent.push(kind);
    notifyChange();
  },
  async reportAlias() {
    // Demoda bildirim kaydedilmez
  },
  async leagueTable() {
    if (!demo.social.enabled || !demo.social.league) throw new Error('E_SOCIAL_OFF');
    const s = demoScore();
    const rows = DEMO_LEAGUE.map(([alias, score]) => ({ alias: alias as string, score: score as number, me: false }));
    if (s.ranked) rows.push({ alias: demo.social.alias!, score: s.verifiedScore, me: true });
    const ranked = rows.sort((a, b) => b.score - a.score).map((r, i) => ({ ...r, position: i + 1 }));
    return { total: ranked.length, top: ranked.slice(0, 10), me: ranked.find((r) => r.me) ?? null };
  },
  async listChallenges() {
    return demo.challenges.map((c) => ({ ...c }));
  },
  async createChallenge(_familyId, input) {
    if (demo.challenges.filter((c) => c.status === 'joined').length >= 3) throw new Error('E_LIMIT_CHALLENGES');
    const partners = demo.friends.filter((f) => input.friendIds.includes(f.familyId)).map((f) => f.alias);
    demo.challenges.push({
      id: `c${Date.now()}`,
      theme: input.theme,
      target: input.target,
      endsAt: new Date(Date.now() + input.days * 86_400_000).toISOString(),
      mine: true,
      status: 'joined',
      shared: false,
      progress: 0,
      ours: 0,
      partners: [],
    });
    if (partners.length) Object.assign(demo.challenges[demo.challenges.length - 1], { shared: true, partners });
    notifyChange();
  },
  async respondChallenge(challengeId, _familyId, join) {
    if (join) {
      const c = demo.challenges.find((x) => x.id === challengeId);
      if (c) c.status = 'joined';
    } else {
      demo.challenges = demo.challenges.filter((x) => x.id !== challengeId);
    }
    notifyChange();
  },
  async fairShare(_familyId, weekOffset) {
    const start = weekStart();
    start.setDate(start.getDate() - 7 * weekOffset);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const inWeek = (iso: string) => new Date(iso) >= start && new Date(iso) < end;
    const rows = demo.members
      .filter((m) => !demo.archived.has(m.id))
      .map((m) => {
        const tasks = demo.ledger.filter((e) => e.memberId === m.id && e.kind === 'task_reward' && inWeek(e.createdAt)).length;
        const inv = demo.invisible.filter((w) => w.memberId === m.id && inWeek(w.createdAt));
        const kinds: FairShare['members'][number]['kinds'] = {};
        for (const w of inv) kinds[w.kind] = (kinds[w.kind] ?? 0) + w.minutes;
        return { memberId: m.id, tasks, taskMinutes: tasks * TASK_MINUTES, invisibleMinutes: inv.reduce((a, w) => a + w.minutes, 0), kinds };
      });
    const total = rows.reduce((a, r) => a + r.taskMinutes + r.invisibleMinutes, 0);
    return {
      weekStart: localDay(start),
      totalMinutes: total,
      meetingDone: demo.meetingWeek === localDay(start),
      members: rows
        .map((r) => ({ ...r, share: total ? Math.round((100 * (r.taskMinutes + r.invisibleMinutes)) / total) : 0 }))
        .sort((a, b) => b.taskMinutes + b.invisibleMinutes - (a.taskMinutes + a.invisibleMinutes)),
    };
  },
  async logInvisible(memberId, kind, minutes) {
    const m = demo.members.find((x) => x.id === memberId);
    if (!m || m.role === 'child') throw new Error('E_ADULTS_ONLY');
    demo.invisible.unshift({ id: `i${Date.now()}`, memberId, kind, minutes, createdAt: new Date().toISOString() });
    notifyChange();
  },
  async recentInvisible(_familyId, memberId) {
    const since = Date.now() - 86_400_000;
    return demo.invisible.filter((w) => w.memberId === memberId && new Date(w.createdAt).getTime() > since);
  },
  async undoInvisible(id) {
    demo.invisible = demo.invisible.filter((w) => w.id !== id);
    notifyChange();
  },
  async markMeeting() {
    demo.meetingWeek = localDay(weekStart());
    notifyChange();
  },
  async dream() {
    const d = demo.dreamState;
    if (!d) return null;
    const by = new Map<string, number>();
    for (const c of d.contributions) by.set(c.memberId, (by.get(c.memberId) ?? 0) + c.bal);
    return {
      id: d.id,
      title: d.title,
      icon: d.icon,
      target: d.target,
      reachedAt: d.reachedAt,
      progress: d.contributions.reduce((a, c) => a + c.bal, 0),
      contributors: [...by].map(([memberId, bal]) => ({ memberId, bal })).sort((a, b) => b.bal - a.bal),
    };
  },
  async createDream(_familyId, title, icon, target) {
    if (!title.trim() || title.trim().length > 60) throw new Error('E_BAD_TITLE');
    if (!Number.isInteger(target) || target < 10 || target > 100000) throw new Error('E_BAD_AMOUNT');
    demo.dreamState = { id: `d${Date.now()}`, title: title.trim(), icon, target, reachedAt: null, contributions: [] };
    notifyChange();
  },
  async contributeDream(_dreamId, memberId, bal) {
    const d = demo.dreamState;
    if (!d || d.reachedAt) throw new Error('E_WRONG_STATE');
    if (!Number.isInteger(bal) || bal < 1) throw new Error('E_BAD_AMOUNT');
    if (demoBalance(memberId) < bal) throw new Error('E_NOT_ENOUGH_BAL');
    demoAddLedger({ memberId, kind: 'dream_contribution', balDelta: -bal, note: d.title });
    d.contributions.push({ memberId, bal });
    if (d.contributions.reduce((a, c) => a + c.bal, 0) >= d.target) {
      d.reachedAt = new Date().toISOString();
      demoNotify('dream_reached', { title: d.title }, null);
    }
    notifyChange();
  },
  async archiveDream() {
    demo.dreamState = null;
    notifyChange();
  },
  async listHomeCare() {
    return [...demo.homeCare].sort((a, b) => a.nextDueOn.localeCompare(b.nextDueOn));
  },
  async addHomeCare(_familyId, input) {
    if (!input.title.trim()) throw new Error('E_BAD_TITLE');
    demo.homeCare.push({ id: `h${Date.now()}`, title: input.title.trim(), icon: input.icon, everyDays: input.everyDays, nextDueOn: input.nextDueOn, lastDoneOn: null });
    notifyChange();
  },
  async doneHomeCare(id) {
    const h = demo.homeCare.find((x) => x.id === id);
    if (!h) throw new Error('E_NOT_FOUND');
    h.lastDoneOn = dayFromNow(0);
    h.nextDueOn = dayFromNow(h.everyDays);
    notifyChange();
  },
  async removeHomeCare(id) {
    demo.homeCare = demo.homeCare.filter((x) => x.id !== id);
    notifyChange();
  },
  async kindness() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const month = demo.kindnessActs.filter((k) => new Date(k.createdAt).getTime() >= monthStart);
    const kinds: KindnessSummary['kinds'] = {};
    for (const k of month) kinds[k.kind] = (kinds[k.kind] ?? 0) + 1;
    return { month: month.length, total: demo.kindnessActs.length, kinds, recent: demo.kindnessActs.slice(0, 12) };
  },
  async logKindness(memberId, kind) {
    demo.kindnessActs.unshift({ id: `k${Date.now()}`, memberId, kind, createdAt: new Date().toISOString() });
    notifyChange();
  },
  async listSkills() {
    return demo.skills;
  },
  async deletionPreview() {
    return { soleFamilies: 1, families: 1 };
  },
  async entitlement() {
    return { active: false, expiresAt: null, willRenew: false, isTrial: false };
  },
  async setSkill(memberId, skillId, status) {
    const prev = demo.skills.find((s) => s.memberId === memberId && s.skillId === skillId);
    demo.skills = demo.skills.filter((s) => !(s.memberId === memberId && s.skillId === skillId));
    if (status) demo.skills.push({ memberId, skillId, status });
    if (status === 'mastered' && prev?.status !== 'mastered') {
      const m = demo.members.find((x) => x.id === memberId);
      demoNotify('skill_mastered', { skill: skillId, name: m?.displayName ?? '' }, null);
    }
    notifyChange();
  },
  async listEvents() {
    const today = localDay(new Date());
    return EVENTS.filter((e) => e.endsOn >= today).slice(0, 2).map((e) => {
      const progress = demo.ledger.filter((l) => {
        const day = localDay(new Date(l.createdAt));
        return l.kind === 'task_reward' && day >= e.startsOn && day <= e.endsOn;
      }).length;
      return { ...e, active: today >= e.startsOn && today <= e.endsOn, progress, earned: progress >= e.target };
    });
  },
  async createInvite() {
    return 'BAL-4821';
  },
  async askViz(_familyId, _messages, lang) {
    await wait(700);
    return translate(lang, 'vizDemoReply');
  },
};

function patch(id: string, p: Partial<Assignment>) {
  demo.assignments = demo.assignments.map((a) => (a.id === id ? { ...a, ...p } : a));
  notifyChange();
}

// ---------- Supabase deposu ----------
type AssignmentRow = {
  id: string;
  task_id: string;
  family_id: string;
  assignee_id: string | null;
  due_at: string;
  status: Assignment['status'];
  parent_note: string | null;
  tasks: {
    title: string;
    description: string | null;
    icon: string;
    bal_value: number;
    penalty_value: number;
    proof_required: boolean;
    created_by: string | null;
    repeat_days: number[] | null;
    active: boolean;
  } | null;
  submissions: {
    photo_path: string | null;
    created_at: string;
    ai_checks: { verdict: AiVerdict['verdict']; confidence: number; explanation: string; created_at: string }[];
  }[];
};

const ASSIGNMENT_SELECT =
  'id, task_id, family_id, assignee_id, due_at, status, parent_note,' +
  ' tasks(title, description, icon, bal_value, penalty_value, proof_required, created_by, repeat_days, active),' +
  ' submissions(photo_path, created_at, ai_checks(verdict, confidence, explanation, created_at))';

const latest = <T extends { created_at: string }>(rows: T[] | undefined) =>
  rows && rows.length ? [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] : null;

function mapAssignment(r: AssignmentRow, photoUrl: string | null = null): Assignment {
  const sub = latest(r.submissions);
  const check = latest(sub?.ai_checks);
  return {
    id: r.id,
    taskId: r.task_id,
    familyId: r.family_id,
    title: r.tasks?.title ?? 'Görev',
    description: r.tasks?.description ?? null,
    icon: r.tasks?.icon ?? 'task',
    assigneeId: r.assignee_id,
    createdById: r.tasks?.created_by ?? null,
    dueAt: r.due_at,
    balValue: r.tasks?.bal_value ?? 0,
    penaltyValue: r.tasks?.penalty_value ?? 0,
    proofRequired: r.tasks?.proof_required ?? false,
    status: r.status,
    parentNote: r.parent_note,
    photoUrl,
    ai: check ? { verdict: check.verdict, confidence: check.confidence, explanation: check.explanation } : null,
    repeatDays: r.tasks?.repeat_days ?? null,
    repeatActive: r.tasks?.active ?? true,
    submittedAt: sub?.created_at ?? null,
  };
}

/** Bitmiş görevlerin sadece son 30 günü yüklenir; uygulama zamanla yavaşlamasın. */
const RECENT_DAYS = 30;
const ACTIVE_STATUSES = '(open,assigned,in_progress,submitted,expired)';

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

function makeSupabaseRepo(): Repo {
  const db = supabase!;
  return {
    async addMember(familyId, input) {
      const id = must(
        await db.rpc('add_member', {
          p_family_id: familyId,
          p_display_name: input.displayName,
          p_role: input.role,
          p_birth_year: input.birthYear,
          p_avatar_color: input.avatarColor,
        }),
      );
      notifyChange();
      return id as string;
    },
    async updateMember(id, patch) {
      const row: Record<string, unknown> = {};
      if (patch.displayName !== undefined) row.display_name = patch.displayName;
      if (patch.birthYear !== undefined) row.birth_year = patch.birthYear;
      if (patch.avatarColor !== undefined) row.avatar_color = patch.avatarColor;
      must(await db.from('family_members').update(row).eq('id', id).select('id'));
      notifyChange();
    },
    async archiveMember(id) {
      must(await db.rpc('archive_member', { p_member_id: id }));
      notifyChange();
    },
    async setPin(memberId, pin) {
      must(await db.rpc('set_member_pin', { p_member_id: memberId, p_pin: pin }));
      notifyChange();
    },
    async verifyPin(memberId, pin) {
      return must(await db.rpc('verify_member_pin', { p_member_id: memberId, p_pin: pin })) as boolean;
    },
    async membersWithPin(familyId) {
      const rows = must(await db.rpc('members_with_pin', { p_family_id: familyId }));
      return (rows as (string | { members_with_pin: string })[]).map((r) => (typeof r === 'string' ? r : r.members_with_pin));
    },
    async createDeviceCode(memberId) {
      return must(await db.rpc('create_device_code', { p_member_id: memberId })) as string;
    },
    async unlinkDevice(memberId) {
      must(await db.rpc('unlink_device', { p_member_id: memberId }));
      notifyChange();
    },
    async listMembers(familyId) {
      const rows = must(
        await db.from('family_members').select('*').eq('family_id', familyId).is('archived_at', null).order('created_at'),
      );
      return (rows as any[]).map((m) => ({
        id: m.id,
        familyId: m.family_id,
        userId: m.user_id,
        displayName: m.display_name,
        role: m.role,
        birthYear: m.birth_year,
        avatarColor: m.avatar_color,
      }));
    },
    async listAssignments(familyId) {
      const since = new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();
      const rows = must(
        await db
          .from('task_assignments')
          .select(ASSIGNMENT_SELECT)
          .eq('family_id', familyId)
          .or(`status.in.${ACTIVE_STATUSES},due_at.gte.${since}`)
          .order('due_at'),
      ) as unknown as AssignmentRow[];
      // Onay bekleyen kanıtların fotoğrafları (onay kuyruğunda kart üzerinde görünsün)
      const paths = rows
        .filter((r) => r.status === 'submitted')
        .map((r) => latest(r.submissions)?.photo_path)
        .filter((p): p is string => !!p && !sandboxPhotoUrl(p));
      const urls = new Map<string, string>();
      if (paths.length) {
        const signed = await db.storage.from(PROOF_BUCKET).createSignedUrls(paths, 60 * 30);
        for (const s of signed.data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
      }
      return rows.map((r) => {
        const p = r.status === 'submitted' ? latest(r.submissions)?.photo_path : null;
        return mapAssignment(r, p ? (sandboxPhotoUrl(p) ?? urls.get(p) ?? null) : null);
      });
    },
    async getAssignment(id) {
      const row = must(await db.from('task_assignments').select(ASSIGNMENT_SELECT).eq('id', id).maybeSingle());
      if (!row) return null;
      const r = row as unknown as AssignmentRow;
      const path = latest(r.submissions)?.photo_path;
      let url: string | null = null;
      if (path) {
        url = sandboxPhotoUrl(path);
        if (!url) {
          const signed = await db.storage.from(PROOF_BUCKET).createSignedUrl(path, 60 * 30);
          url = signed.data?.signedUrl ?? null;
        }
      }
      return mapAssignment(r, url);
    },
    async createTask(familyId, input) {
      const id = must(
        await db.rpc('create_task', {
          p_family_id: familyId,
          p_title: input.title,
          p_description: input.description ?? null,
          p_icon: input.icon,
          p_assignee_id: input.assigneeId,
          p_due_at: input.dueAt,
          p_bal_value: input.balValue,
          p_penalty_value: input.penaltyValue,
          p_proof_required: input.proofRequired,
          p_repeat_days: input.repeatDays?.length ? input.repeatDays : null,
          p_due_time: input.repeatDays?.length ? input.dueTime : null,
        }),
      );
      notifyChange();
      return id as string;
    },
    async listNotifications() {
      const rows = must(await db.from('notifications').select('id, kind, params, assignment_id, read_at, created_at').order('created_at', { ascending: false }).limit(60));
      return (rows as any[]).map((n) => ({
        id: n.id,
        kind: n.kind,
        params: n.params ?? {},
        assignmentId: n.assignment_id,
        readAt: n.read_at,
        createdAt: n.created_at,
      }));
    },
    async markAllNotificationsRead() {
      must(await db.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).select('id'));
      notifyChange();
    },
    async stopRepeat(taskId) {
      must(await db.rpc('stop_repeat', { p_task_id: taskId }));
      notifyChange();
    },
    async registerPushToken(token, platform, locale) {
      must(await db.rpc('register_push_token', { p_token: token, p_platform: platform, p_locale: locale }));
    },
    async setTimezone(familyId, timezone) {
      must(await db.from('families').update({ timezone }).eq('id', familyId).select('id'));
    },
    watch(familyId, userId) {
      // Supabase Realtime: güvenlik kuralları (RLS) burada da geçerli; kişi sadece kendi kovanını duyar
      const channel = db
        .channel(`kovan-${familyId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'task_assignments', filter: `family_id=eq.${familyId}` }, notifyChangeSoon)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ledger_entries', filter: `family_id=eq.${familyId}` }, notifyChangeSoon)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'family_members', filter: `family_id=eq.${familyId}` }, notifyChangeSoon)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_user_id=eq.${userId}` }, notifyChangeSoon)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'redemptions', filter: `family_id=eq.${familyId}` }, notifyChangeSoon)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rewards', filter: `family_id=eq.${familyId}` }, notifyChangeSoon)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'goals', filter: `family_id=eq.${familyId}` }, notifyChangeSoon)
        // Güvenlik kuralları sayesinde yalnızca kendi kovanını ilgilendiren satırlar gelir
        .on('postgres_changes', { event: '*', schema: 'public', table: 'hive_links' }, notifyChangeSoon)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'hive_cheers' }, notifyChangeSoon)
        .subscribe();
      return () => {
        db.removeChannel(channel);
      };
    },
    async startAssignment(id) {
      must(await db.rpc('start_assignment', { p_assignment_id: id }));
      notifyChange();
    },
    async submitProof(assignment, localUri, note, lang) {
      let path: string | null = null;
      if (localUri) {
        path = `${assignment.familyId}/${assignment.id}/${Date.now()}.jpg`;
        const body = await (await fetch(localUri)).arrayBuffer();
        const up = await db.storage.from(PROOF_BUCKET).upload(path, body, { contentType: 'image/jpeg' });
        if (up.error) {
          console.warn('[Homeaner] fotoğraf yüklenemedi:', up.error.message);
          throw new Error('E_BAD_PHOTO_PATH'); // kullanıcıya "Fotoğraf yüklenemedi. Tekrar dene."
        }
      }
      const submissionId = must(
        await db.rpc('submit_proof', { p_assignment_id: assignment.id, p_photo_path: path, p_note: note ?? null }),
      );
      notifyChange();
      if (path && vizEnabled) {
        // Vız ön kontrolü: hata olsa bile görev ebeveyn onayına düşmüş olur.
        await db.functions.invoke('ai-gateway', { body: { kind: 'photo_check', submission_id: submissionId, lang } });
        notifyChange();
      }
    },
    async decide(id, approve, note) {
      must(await db.rpc('decide_assignment', { p_assignment_id: id, p_approve: approve, p_note: note ?? null }));
      notifyChange();
    },
    async forgive(id) {
      must(await db.rpc('forgive_assignment', { p_assignment_id: id }));
      notifyChange();
    },
    async claim(id, memberId) {
      must(await db.rpc('claim_assignment', { p_assignment_id: id, p_member_id: memberId }));
      notifyChange();
    },
    async pass(id, memberId) {
      must(await db.rpc('pass_assignment', { p_assignment_id: id, p_member_id: memberId }));
      notifyChange();
    },
    async listPasses(familyId, memberId) {
      const rows = must(await db.from('task_passes').select('assignment_id').eq('family_id', familyId).eq('member_id', memberId));
      return (rows as { assignment_id: string }[]).map((r) => r.assignment_id);
    },
    async setPenalties(familyId, enabled) {
      must(await db.from('families').update({ penalties_enabled: enabled }).eq('id', familyId).select('id'));
      notifyChange();
    },
    async balances(familyId) {
      const rows = must(await db.from('member_balances').select('member_id, bal').eq('family_id', familyId));
      const out: Record<string, number> = {};
      for (const r of rows as { member_id: string; bal: number }[]) out[r.member_id] = r.bal;
      return out;
    },
    async listLedger(familyId) {
      const rows = must(
        await db.from('ledger_entries').select('*').eq('family_id', familyId).order('created_at', { ascending: false }).limit(50),
      );
      return (rows as any[]).map((e) => ({
        id: e.id,
        memberId: e.member_id,
        kind: e.kind,
        balDelta: e.bal_delta,
        note: e.note,
        createdAt: e.created_at,
      }));
    },
    async listRewards(familyId) {
      const rows = must(
        await db.from('rewards').select('*').eq('family_id', familyId).eq('active', true).order('cost_bal', { ascending: true }),
      );
      return (rows as any[]).map((r) => ({ id: r.id, title: r.title, costBal: r.cost_bal, icon: r.icon }));
    },
    async saveReward(familyId, r) {
      const id = must(
        await db.rpc('save_reward', {
          p_family_id: familyId,
          p_reward_id: r.id ?? null,
          p_title: r.title,
          p_icon: r.icon,
          p_cost: r.costBal,
        }),
      ) as string;
      notifyChange();
      return id;
    },
    async archiveReward(id) {
      must(await db.rpc('archive_reward', { p_reward_id: id }));
      notifyChange();
    },
    async listRedemptions(familyId) {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const rows = must(
        await db
          .from('redemptions')
          .select('id, member_id, reward_id, title, cost_bal, status, created_at, decided_at')
          .eq('family_id', familyId)
          .or(`status.eq.requested,created_at.gte.${since}`)
          .order('created_at', { ascending: false })
          .limit(100),
      );
      return (rows as any[]).map((r) => ({
        id: r.id,
        memberId: r.member_id,
        rewardId: r.reward_id,
        title: r.title,
        costBal: r.cost_bal,
        status: r.status,
        createdAt: r.created_at,
        decidedAt: r.decided_at,
      }));
    },
    async requestReward(rewardId, memberId) {
      must(await db.rpc('request_reward', { p_reward_id: rewardId, p_member_id: memberId }));
      notifyChange();
    },
    async decideRedemption(id, approve) {
      must(await db.rpc('decide_redemption', { p_redemption_id: id, p_approve: approve }));
      notifyChange();
    },
    async cancelRedemption(id) {
      must(await db.rpc('cancel_redemption', { p_redemption_id: id }));
      notifyChange();
    },
    async giveBonus(memberId, bal, note) {
      must(await db.rpc('give_bonus', { p_member_id: memberId, p_bal: bal, p_note: note }));
      notifyChange();
    },
    async listGoals(familyId) {
      const rows = must(
        await db.from('goals').select('id, member_id, title, target_bal, reached_at').eq('family_id', familyId).is('archived_at', null),
      );
      return (rows as any[]).map((g) => ({
        id: g.id,
        memberId: g.member_id,
        title: g.title,
        targetBal: g.target_bal,
        reachedAt: g.reached_at,
      }));
    },
    async setGoal(memberId, title, targetBal) {
      must(await db.rpc('set_goal', { p_member_id: memberId, p_title: title, p_target: targetBal }));
      notifyChange();
    },
    async removeGoal(id) {
      must(await db.rpc('remove_goal', { p_goal_id: id }));
      notifyChange();
    },
    async memberStats(familyId) {
      const rows = must(await db.rpc('member_stats', { p_family_id: familyId }));
      return (rows as any[]).map((r) => ({
        memberId: r.member_id,
        balance: r.balance,
        reserved: r.reserved,
        tasksDone: r.tasks_done,
        tasksWeek: r.tasks_week,
        currentStreak: r.current_streak,
        bestStreak: r.best_streak,
      }));
    },
    async listBadges(familyId) {
      const rows = must(await db.from('member_badges').select('member_id, badge, earned_at').eq('family_id', familyId));
      return (rows as any[]).map((b) => ({ memberId: b.member_id, badge: b.badge as BadgeId, earnedAt: b.earned_at }));
    },
    async familyScore(familyId) {
      return must(await db.rpc('family_score', { p_family_id: familyId })) as FamilyScore;
    },
    async socialOverview(familyId) {
      return must(await db.rpc('social_overview', { p_family_id: familyId })) as SocialOverview;
    },
    async saveSocial(familyId, alias, league, accept) {
      must(await db.rpc('save_social', { p_family_id: familyId, p_alias: alias, p_league: league, p_accept: accept }));
      notifyChange();
    },
    async disableSocial(familyId) {
      must(await db.rpc('disable_social', { p_family_id: familyId }));
      notifyChange();
    },
    async requestFriend(familyId, code) {
      must(await db.rpc('request_friend', { p_family_id: familyId, p_code: code }));
      notifyChange();
    },
    async respondFriend(linkId, accept) {
      must(await db.rpc('respond_friend', { p_link_id: linkId, p_accept: accept }));
      notifyChange();
    },
    async removeFriend(linkId) {
      must(await db.rpc('remove_friend', { p_link_id: linkId }));
      notifyChange();
    },
    async sendCheer(familyId, toFamilyId, kind) {
      must(await db.rpc('send_cheer', { p_family_id: familyId, p_to_family_id: toFamilyId, p_kind: kind }));
      notifyChange();
    },
    async reportAlias(familyId, alias, reason) {
      must(await db.rpc('report_alias', { p_family_id: familyId, p_alias: alias, p_reason: reason }));
    },
    async leagueTable(familyId) {
      return must(await db.rpc('league_table', { p_family_id: familyId })) as League;
    },
    async listChallenges(familyId) {
      return must(await db.rpc('list_challenges', { p_family_id: familyId })) as Challenge[];
    },
    async createChallenge(familyId, input) {
      must(
        await db.rpc('create_challenge', {
          p_family_id: familyId,
          p_theme: input.theme,
          p_target: input.target,
          p_days: input.days,
          p_friend_ids: input.friendIds,
        }),
      );
      notifyChange();
    },
    async respondChallenge(challengeId, familyId, join) {
      must(await db.rpc('respond_challenge', { p_challenge_id: challengeId, p_family_id: familyId, p_join: join }));
      notifyChange();
    },
    async listEvents(familyId) {
      return must(await db.rpc('list_events', { p_family_id: familyId })) as SocialEvent[];
    },
    async fairShare(familyId, weekOffset) {
      return must(await db.rpc('fair_share', { p_family_id: familyId, p_week_offset: weekOffset })) as FairShare;
    },
    async logInvisible(memberId, kind, minutes) {
      must(await db.rpc('log_invisible', { p_member_id: memberId, p_kind: kind, p_minutes: minutes }));
      notifyChange();
    },
    async recentInvisible(familyId, memberId) {
      const since = new Date(Date.now() - 86_400_000).toISOString();
      const rows = must(
        await db
          .from('invisible_work')
          .select('id, member_id, kind, minutes, created_at')
          .eq('family_id', familyId)
          .eq('member_id', memberId)
          .gte('created_at', since)
          .order('created_at', { ascending: false }),
      );
      return (rows as any[]).map((w) => ({ id: w.id, memberId: w.member_id, kind: w.kind, minutes: w.minutes, createdAt: w.created_at }));
    },
    async undoInvisible(id) {
      must(await db.rpc('undo_invisible', { p_id: id }));
      notifyChange();
    },
    async markMeeting(familyId) {
      must(await db.rpc('mark_meeting', { p_family_id: familyId }));
      notifyChange();
    },
    async dream(familyId) {
      return (must(await db.rpc('dream_status', { p_family_id: familyId })) as Dream | null) ?? null;
    },
    async createDream(familyId, title, icon, target) {
      must(await db.rpc('create_dream', { p_family_id: familyId, p_title: title, p_icon: icon, p_target: target }));
      notifyChange();
    },
    async contributeDream(dreamId, memberId, bal) {
      must(await db.rpc('contribute_dream', { p_dream_id: dreamId, p_member_id: memberId, p_bal: bal }));
      notifyChange();
    },
    async archiveDream(dreamId) {
      must(await db.rpc('archive_dream', { p_dream_id: dreamId }));
      notifyChange();
    },
    async listHomeCare(familyId) {
      const rows = must(
        await db
          .from('home_care')
          .select('id, title, icon, every_days, next_due_on, last_done_on')
          .eq('family_id', familyId)
          .is('archived_at', null)
          .order('next_due_on'),
      );
      return (rows as any[]).map((h) => ({
        id: h.id,
        title: h.title,
        icon: h.icon,
        everyDays: h.every_days,
        nextDueOn: h.next_due_on,
        lastDoneOn: h.last_done_on,
      }));
    },
    async addHomeCare(familyId, input) {
      must(
        await db.rpc('add_home_care', {
          p_family_id: familyId,
          p_title: input.title,
          p_icon: input.icon,
          p_every_days: input.everyDays,
          p_next_due_on: input.nextDueOn,
        }),
      );
      notifyChange();
    },
    async doneHomeCare(id) {
      must(await db.rpc('done_home_care', { p_id: id }));
      notifyChange();
    },
    async removeHomeCare(id) {
      must(await db.rpc('remove_home_care', { p_id: id }));
      notifyChange();
    },
    async kindness(familyId) {
      return must(await db.rpc('kindness_summary', { p_family_id: familyId })) as KindnessSummary;
    },
    async logKindness(memberId, kind) {
      must(await db.rpc('log_kindness', { p_member_id: memberId, p_kind: kind }));
      notifyChange();
    },
    async deletionPreview() {
      const r = must(await db.rpc('my_deletion_preview')) as { sole_families: number; families: number };
      return { soleFamilies: r.sole_families, families: r.families };
    },
    async entitlement(familyId) {
      const { data } = await db.from('entitlements').select('status, expires_at, will_renew, is_trial').eq('family_id', familyId).eq('product', 'aile_plus').maybeSingle();
      const live = Boolean(data) && data!.status === 'active' && (!data!.expires_at || new Date(data!.expires_at) > new Date());
      return { active: live, expiresAt: data?.expires_at ?? null, willRenew: data?.will_renew ?? false, isTrial: data?.is_trial ?? false };
    },
    async listSkills(familyId) {
      const rows = must(await db.from('member_skills').select('member_id, skill_id, status').eq('family_id', familyId));
      return (rows as any[]).map((s) => ({ memberId: s.member_id, skillId: s.skill_id, status: s.status }));
    },
    async setSkill(memberId, skillId, status) {
      must(await db.rpc('set_skill', { p_member_id: memberId, p_skill_id: skillId, p_status: status }));
      notifyChange();
    },
    async createInvite(familyId) {
      return must(await db.rpc('create_invite', { p_family_id: familyId, p_role: 'parent' })) as string;
    },
    async askViz(familyId, messages, lang) {
      const res = await db.functions.invoke('ai-gateway', { body: { kind: 'chat', family_id: familyId, messages, lang } });
      if (res.error) {
        // Sunucu E_AI_QUOTA / E_AI_BUSY gibi kodlar döner; ekran bunları çevirir.
        const body = await (res.error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(body?.code ?? res.error.message);
      }
      return (res.data as { reply: string }).reply;
    },
  };
}

export const repo: Repo = supabase ? makeSupabaseRepo() : demoRepo;
export const demoFamilyData = { family: demoFamily, me: demoMembers[0] };
