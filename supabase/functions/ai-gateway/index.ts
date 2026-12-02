// Vız — tüm yapay zekâ çağrılarının geçtiği tek kapı.
// Görevleri: yetki kontrolü, aylık kota, modeli çağırma, maliyeti kaydetme.
// Model AI_MODEL ortam değişkeniyle değiştirilebilir; varsayılan plandaki gibi Claude Haiku 5.5.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { encodeBase64 } from 'jsr:@std/encoding/base64';

import { adminClient, corsHeaders, json, userClient } from '../_shared/clients.ts';
import { buildVizContext } from '../_shared/viz-context.ts';

const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5';
// Claude Haiku 5.5 fiyatı ($ / 1M token). Model değişirse güncellenmeli.
const PRICE_IN = 0.1;
const PRICE_OUT = 0.5;

// Aylık hak (aile başına). Plan sayfasındaki tabloyla aynı tutulmalı.
const LIMITS = {
  free: { photo: 3, messages: 10 },
  trial: { photo: 20, messages: 50 },
  plus: { photo: 200, messages: 300 },
};
// Ücretsiz ailelerin TOPLAM günlük AI bütçesi ($). Aşılırsa Vız ücretsizlere ertesi güne kadar ara verir.
const FREE_DAILY_BUDGET = Number(Deno.env.get('AI_FREE_DAILY_BUDGET_USD') ?? '0.5');

const LANG_NAME: Record<string, string> = { tr: 'Türkçe', en: 'English', de: 'Deutsch' };
const langOf = (x: unknown) => (typeof x === 'string' && x in LANG_NAME ? x : 'tr');

const anthropic = new Anthropic(); // ANTHROPIC_API_KEY gizli değişkeninden okur

const PHOTO_SYSTEM = `Sen "Homeaner" adlı aile görev uygulamasının asistanı Vız'sın.
Bir çocuk ya da aile üyesi ev görevini yaptığını göstermek için fotoğraf gönderdi. Görevin fotoğrafta yapılmış görünüp görünmediğini değerlendir.
- verdict: "done" (yapılmış), "partial" (kısmen), "not_done" (yapılmamış), "unclear" (fotoğraftan anlaşılmıyor ya da görevle ilgisiz).
- confidence: 0-100 arası tam sayı.
- explanation: ebeveyne yazılmış, en fazla iki cümlelik, nazik ve somut Türkçe açıklama. Eksik bir şey varsa neyin eksik olduğunu söyle.
Son kararı her zaman ebeveyn verir; sen sadece yardımcı bir not yazıyorsun. Fotoğraftaki kişileri tanımlamaya ya da yorumlamaya çalışma.`;

const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['done', 'partial', 'not_done', 'unclear'] },
    confidence: { type: 'integer' },
    explanation: { type: 'string' },
  },
  required: ['verdict', 'confidence', 'explanation'],
  additionalProperties: false,
};

const CHAT_SYSTEM = `Sen "Homeaner" uygulamasının asistanı Vız'sın: sevimli, kısa ve net konuşan bir arı.
Ailelerin ev görevlerini planlamasına, yaşa uygun ve adil dağıtmasına, çocukları cesaretlendirmesine yardım edersin.
Kurallar:
- Türkçe yaz, kısa paragraflar kullan.
- Yaşa uygun olmayan ya da tehlikeli görevler önerme (küçük çocuğa ocak, ütü, kesici alet gibi).
- Ceza yerine teşviki öner; ama ailenin kararına saygı göster.
- Bal veremez, bal alamaz, görevi kendin onaylayamazsın. Bunları ebeveyn yapar.
- Aile bilgileri ve son 45 günün görev geçmişi aşağıda verilir. "Kim ne yaptı", "bu hafta kim kaç görev yaptı" gibi soruları bu kayıtlara bakarak tarih tarih, isim isim cevapla.
- Kayıtta olmayan bir şeyi uydurma; o gün kayıt yoksa bunu açıkça söyle.
- Sayıları kayıtlardan say; tahmin etme.`;

type ChatMessage = { role: 'user' | 'assistant'; content: string };

function monthStart() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

const today = () => new Date().toISOString().slice(0, 10);

type Quota = { ok: boolean; code?: 'E_AI_QUOTA' | 'E_AI_BUSY'; tier: 'free' | 'trial' | 'plus'; usage: any };

async function checkQuota(familyId: string, kind: 'photo' | 'messages'): Promise<Quota> {
  const admin = adminClient();
  const [{ data: ent }, { data: usage }, { data: daily }] = await Promise.all([
    admin
      .from('entitlements')
      .select('status, expires_at, is_trial')
      .eq('family_id', familyId)
      .eq('product', 'aile_plus')
      .maybeSingle(),
    admin.from('ai_usage').select('*').eq('family_id', familyId).eq('month', monthStart()).maybeSingle(),
    admin.from('ai_daily').select('free_cost_usd').eq('day', today()).maybeSingle(),
  ]);
  const active = ent?.status === 'active' && (!ent.expires_at || new Date(ent.expires_at) > new Date());
  const tier = !active ? 'free' : ent!.is_trial ? 'trial' : 'plus';
  const used = kind === 'photo' ? (usage?.photo_checks ?? 0) : (usage?.messages ?? 0);
  if (used >= LIMITS[tier][kind]) return { ok: false, code: 'E_AI_QUOTA', tier, usage };
  // Sabit tavan: ücretsizlerin toplam günlük harcaması bütçeyi geçtiyse bekletilir.
  if (tier === 'free' && Number(daily?.free_cost_usd ?? 0) >= FREE_DAILY_BUDGET) return { ok: false, code: 'E_AI_BUSY', tier, usage };
  return { ok: true, tier, usage };
}

async function recordUsage(familyId: string, kind: 'photo' | 'messages', tokensIn: number, tokensOut: number, quota: Quota) {
  const cost = (tokensIn * PRICE_IN + tokensOut * PRICE_OUT) / 1_000_000;
  const admin = adminClient();
  const prev = quota.usage;
  await admin.from('ai_usage').upsert({
    family_id: familyId,
    month: monthStart(),
    photo_checks: (prev?.photo_checks ?? 0) + (kind === 'photo' ? 1 : 0),
    messages: (prev?.messages ?? 0) + (kind === 'messages' ? 1 : 0),
    cost_usd: Number(prev?.cost_usd ?? 0) + cost,
  });
  if (quota.tier === 'free') {
    const { data } = await admin.from('ai_daily').select('free_cost_usd').eq('day', today()).maybeSingle();
    await admin.from('ai_daily').upsert({ day: today(), free_cost_usd: Number(data?.free_cost_usd ?? 0) + cost });
  }
}

const quotaError = (q: Quota) => json({ error: q.code, code: q.code, upgrade: q.tier !== 'plus' }, q.code === 'E_AI_BUSY' ? 503 : 429);

const textOf = (content: Anthropic.ContentBlock[]) =>
  content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');

async function photoCheck(req: Request, submissionId: string, lang: string) {
  // RLS: kullanıcı bu kovanın üyesi değilse satır gelmez.
  const { data: sub, error } = await userClient(req)
    .from('submissions')
    .select('id, family_id, photo_path, task_assignments(tasks(title, description))')
    .eq('id', submissionId)
    .maybeSingle();
  if (error || !sub) return json({ error: 'Kanıt bulunamadı' }, 404);
  if (!sub.photo_path) return json({ error: 'Bu kanıtta fotoğraf yok' }, 400);

  const quota = await checkQuota(sub.family_id, 'photo');
  if (!quota.ok) return quotaError(quota);

  const file = await adminClient().storage.from('proofs').download(sub.photo_path);
  if (file.error || !file.data) return json({ error: 'Fotoğraf okunamadı' }, 500);
  const data = encodeBase64(new Uint8Array(await file.data.arrayBuffer()));

  // deno-lint-ignore no-explicit-any
  const task = (sub as any).task_assignments?.tasks;
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: `${PHOTO_SYSTEM}\nexplanation alanını ${LANG_NAME[lang]} dilinde yaz.`,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: VERDICT_SCHEMA } },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
          { type: 'text', text: `Görev: ${task?.title ?? 'Bilinmiyor'}${task?.description ? `\nAçıklama: ${task.description}` : ''}` },
        ],
      },
    ],
  });

  let verdict = { verdict: 'unclear', confidence: 0, explanation: 'Vız bu fotoğrafı değerlendiremedi. Lütfen kendin bak.' };
  if (response.stop_reason !== 'refusal') {
    try {
      const parsed = JSON.parse(textOf(response.content));
      verdict = {
        verdict: parsed.verdict,
        confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0))),
        explanation: String(parsed.explanation).slice(0, 500),
      };
    } catch {
      // ayrıştırılamazsa "unclear" kalır; görev yine ebeveyn onayına düşer
    }
  }

  await adminClient().from('ai_checks').insert({
    submission_id: sub.id,
    family_id: sub.family_id,
    model: MODEL,
    ...verdict,
    tokens_in: response.usage.input_tokens,
    tokens_out: response.usage.output_tokens,
  });
  await recordUsage(sub.family_id, 'photo', response.usage.input_tokens, response.usage.output_tokens, quota);
  return json(verdict);
}

async function chat(req: Request, familyId: string, messages: ChatMessage[], lang: string) {
  const db = userClient(req);
  const { data: family } = await db.from('families').select('id, name').eq('id', familyId).maybeSingle();
  if (!family) return json({ error: 'Kovan bulunamadı' }, 404);

  const quota = await checkQuota(familyId, 'messages');
  if (!quota.ok) return quotaError(quota);

  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const [{ data: fam }, { data: members }, { data: balances }, { data: history }] = await Promise.all([
    db.from('families').select('timezone').eq('id', familyId).maybeSingle(),
    db.from('family_members').select('id, display_name, role, birth_year, archived_at').eq('family_id', familyId),
    db.from('member_balances').select('member_id, bal').eq('family_id', familyId),
    db
      .from('task_assignments')
      .select('status, due_at, approved_at, assignee_id, tasks(title, bal_value)')
      .eq('family_id', familyId)
      .or(`due_at.gte.${since},approved_at.gte.${since}`)
      .order('due_at', { ascending: false })
      .limit(500),
  ]);
  const context = buildVizContext({
    familyName: family.name,
    timezone: fam?.timezone ?? 'Europe/Istanbul',
    now: new Date(),
    // deno-lint-ignore no-explicit-any
    members: (members ?? []) as any[],
    balances: Object.fromEntries((balances ?? []).map((b: { member_id: string; bal: number }) => [b.member_id, b.bal])),
    // deno-lint-ignore no-explicit-any
    assignments: ((history ?? []) as any[]).map((a) => ({
      status: a.status,
      due_at: a.due_at,
      approved_at: a.approved_at,
      assignee_id: a.assignee_id,
      title: a.tasks?.title ?? null,
      bal: a.tasks?.bal_value ?? null,
    })),
  });

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 2048,
    output_config: { effort: 'low' },
    system: [
      { type: 'text', text: CHAT_SYSTEM },
      { type: 'text', text: `Kullanıcıya ${LANG_NAME[lang]} dilinde cevap ver.\n\n${context}` },
    ],
    messages,
  });

  const reply =
    response.stop_reason === 'refusal'
      ? 'Bu konuda yardımcı olamıyorum. Görevler, dağıtım ya da kovanın haftası hakkında sorabilirsin.'
      : textOf(response.content);
  await recordUsage(familyId, 'messages', response.usage.input_tokens, response.usage.output_tokens, quota);
  return json({ reply });
}

function validMessages(x: unknown): x is ChatMessage[] {
  return (
    Array.isArray(x) &&
    x.length > 0 &&
    x.length <= 20 &&
    x.every((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.length <= 2000) &&
    x[0].role === 'user' &&
    x[x.length - 1].role === 'user'
  );
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST bekleniyor' }, 405);

  try {
    const body = await req.json();
    const lang = langOf(body.lang);
    if (body.kind === 'photo_check' && typeof body.submission_id === 'string') {
      return await photoCheck(req, body.submission_id, lang);
    }
    if (body.kind === 'chat' && typeof body.family_id === 'string' && validMessages(body.messages)) {
      return await chat(req, body.family_id, body.messages, lang);
    }
    return json({ error: 'Geçersiz istek' }, 400);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'E_AI_BUSY', code: 'E_AI_BUSY' }, 503);
    if (e instanceof Anthropic.APIError) {
      console.error('anthropic', e.status, e.message);
      return json({ error: 'Vız şu an yanıt veremiyor' }, 502);
    }
    console.error(e);
    return json({ error: 'Beklenmeyen bir hata oldu' }, 500);
  }
});
