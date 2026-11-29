import { useCallback, useEffect, useState } from 'react';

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
}

// ---------- Değişiklik yayını: bir şey yazılınca açık ekranlar yenilenir ----------
const listeners = new Set<() => void>();
export const notifyChange = () => listeners.forEach((l) => l());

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
};

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

const demoRepo: Repo = {
  async listMembers() {
    return demo.members;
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
    async listMembers(familyId) {
      const rows = must(await db.from('family_members').select('*').eq('family_id', familyId).order('created_at'));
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
