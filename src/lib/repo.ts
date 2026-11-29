import { useCallback, useEffect, useState } from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Lang } from '@/i18n/strings';
import { translate } from '@/providers/prefs';

import { demoAssignments, demoFamily, demoLedger, demoMembers, demoRewards } from './demo-data';
import { PROOF_BUCKET, supabase } from './supabase';
import type {
  AiVerdict,
  Assignment,
  ChatMessage,
  LedgerEntry,
  Member,
  NewTaskInput,
  Reward,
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
}

export type NewMemberInput = {
  displayName: string;
  role: 'child' | 'teen' | 'helper';
  birthYear: number | null;
  avatarColor: string;
};

export { DEVICE_CODE_MINUTES, DEVICE_CODE_RE, PIN_RE } from './device-code';
import { DEVICE_CODE_ALPHABET, DEVICE_CODE_MINUTES, PIN_RE } from './device-code';

// ---------- Değişiklik yayını: bir şey yazılınca açık ekranlar yenilenir ----------
const listeners = new Set<() => void>();
export const notifyChange = () => listeners.forEach((l) => l());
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
};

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
    });
    notifyChange();
    return id;
  },
  async startAssignment(id) {
    patch(id, { status: 'in_progress' });
  },
  async submitProof(assignment, localUri, _note, lang) {
    patch(assignment.id, { status: 'submitted', photoUrl: localUri, parentNote: null });
    if (localUri) {
      await wait(1200); // Vız'in fotoğrafa bakma süresini taklit eder
      patch(assignment.id, { ai: { verdict: 'done', confidence: 88, explanation: translate(lang, 'vizDemoPhoto') } });
    }
  },
  async claim(id, memberId) {
    const a = demo.assignments.find((x) => x.id === id);
    if (!a || a.status !== 'open') throw new Error('E_ALREADY_CLAIMED');
    patch(id, { assigneeId: memberId, status: 'assigned' });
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
      demo.ledger.unshift({ id: `l${Date.now()}`, memberId: a.assigneeId, kind: 'task_reward', balDelta: a.balValue, note: a.title, createdAt: new Date().toISOString() });
      patch(id, { status: 'approved', parentNote: note ?? null });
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
    return demoRewards;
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
  } | null;
  submissions: {
    photo_path: string | null;
    created_at: string;
    ai_checks: { verdict: AiVerdict['verdict']; confidence: number; explanation: string; created_at: string }[];
  }[];
};

const ASSIGNMENT_SELECT =
  'id, task_id, family_id, assignee_id, due_at, status, parent_note,' +
  ' tasks(title, description, icon, bal_value, penalty_value, proof_required, created_by),' +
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
  };
}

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
      const rows = must(
        await db.from('task_assignments').select(ASSIGNMENT_SELECT).eq('family_id', familyId).order('due_at'),
      );
      return (rows as unknown as AssignmentRow[]).map((r) => mapAssignment(r));
    },
    async getAssignment(id) {
      const row = must(await db.from('task_assignments').select(ASSIGNMENT_SELECT).eq('id', id).maybeSingle());
      if (!row) return null;
      const r = row as unknown as AssignmentRow;
      const path = latest(r.submissions)?.photo_path;
      let url: string | null = null;
      if (path) {
        const signed = await db.storage.from(PROOF_BUCKET).createSignedUrl(path, 60 * 30);
        url = signed.data?.signedUrl ?? null;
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
        }),
      );
      notifyChange();
      return id as string;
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
        if (up.error) throw new Error(up.error.message);
      }
      const submissionId = must(
        await db.rpc('submit_proof', { p_assignment_id: assignment.id, p_photo_path: path, p_note: note ?? null }),
      );
      notifyChange();
      if (path) {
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
      const rows = must(await db.from('rewards').select('*').eq('family_id', familyId).eq('active', true));
      return (rows as any[]).map((r) => ({ id: r.id, title: r.title, costBal: r.cost_bal, icon: r.icon }));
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
