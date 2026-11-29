import type { Palette } from '@/constants/theme';
import type { AiVerdict, AssignmentStatus, MemberRole } from './types';

export const roleLabel: Record<MemberRole, string> = {
  owner: 'Kovan sahibi',
  parent: 'Ebeveyn',
  teen: 'Genç',
  child: 'Çocuk',
  helper: 'Yardımcı',
};

export function statusMeta(s: AssignmentStatus, c: Palette) {
  switch (s) {
    case 'assigned':
      return { label: 'Atandı', fg: c.text, bg: c.surfaceAlt };
    case 'in_progress':
      return { label: 'Yapılıyor', fg: c.honeyDeep, bg: c.honeySoft };
    case 'submitted':
      return { label: 'Onay bekliyor', fg: c.honeyDeep, bg: c.honeySoft };
    case 'approved':
      return { label: 'Tamamlandı', fg: c.mint, bg: c.mintSoft };
    case 'expired':
      return { label: 'Süresi doldu', fg: c.coral, bg: c.coralSoft };
    case 'penalized':
      return { label: 'Bal düştü', fg: c.coral, bg: c.coralSoft };
    case 'forgiven':
      return { label: 'Affedildi', fg: c.textMuted, bg: c.surfaceAlt };
  }
}

export const verdictLabel: Record<AiVerdict['verdict'], string> = {
  done: 'Yapılmış görünüyor',
  partial: 'Kısmen yapılmış',
  not_done: 'Yapılmamış görünüyor',
  unclear: 'Fotoğraftan anlaşılmıyor',
};

export const isOpen = (s: AssignmentStatus) => s === 'assigned' || s === 'in_progress';
export const isDone = (s: AssignmentStatus) => s === 'approved' || s === 'penalized' || s === 'forgiven';

export function dueLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const dayDiff = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86_400_000,
  );
  if (dayDiff === 0) return `Bugün ${time}`;
  if (dayDiff === 1) return `Yarın ${time}`;
  if (dayDiff === -1) return `Dün ${time}`;
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) + ` ${time}`;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'İyi geceler';
  if (h < 12) return 'Günaydın';
  if (h < 18) return 'İyi günler';
  return 'İyi akşamlar';
}
