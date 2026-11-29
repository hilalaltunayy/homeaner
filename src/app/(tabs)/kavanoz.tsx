import { ChoreTile } from '@/components/task-row';
import { Avatar, BalBadge, Card, Row, Screen, T } from '@/components/ui';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Kavanoz() {
  const { t, locale } = useT();
  const { family, members } = useSession();
  const fid = family!.id;
  const { data: balances } = useQuery(() => repo.balances(fid), [fid]);
  const { data: ledger } = useQuery(() => repo.listLedger(fid), [fid]);
  const { data: rewards } = useQuery(() => repo.listRewards(fid), [fid]);
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const money = (bal: number) => (bal * family!.balRate).toLocaleString(locale, { style: 'currency', currency: family!.currency });

  return (
    <Screen>
      <T variant="title">{t('jarsTitle')}</T>
      <T color="textMuted">{t('jarsBody')}</T>

      {members
        .filter((m) => m.role !== 'owner' && m.role !== 'parent')
        .map((m) => {
          const bal = balances?.[m.id] ?? 0;
          return (
            <Card key={m.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row>
                  <Avatar name={m.displayName} color={m.avatarColor} />
                  <T variant="heading">{m.displayName}</T>
                </Row>
                <BalBadge value={bal} signed={false} />
              </Row>
              <T variant="caption" color="textMuted">
                {t('worth', { money: money(bal), rate: money(1) })}
              </T>
            </Card>
          );
        })}

      <T variant="heading">{t('rewardShop')}</T>
      {(rewards ?? []).map((r) => (
        <Card key={r.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ flex: 1 }}>
              <ChoreTile icon={r.icon} size={38} />
              <T variant="bodyBold" style={{ flex: 1 }}>
                {r.title}
              </T>
            </Row>
            <BalBadge value={r.costBal} signed={false} />
          </Row>
        </Card>
      ))}

      <T variant="heading">{t('recent')}</T>
      <Card>
        {(ledger ?? []).slice(0, 15).map((e) => (
          <Row key={e.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
            <T variant="caption" style={{ flex: 1 }} numberOfLines={1}>
              {byId[e.memberId]?.displayName ?? '—'} · {e.note ?? e.kind}
            </T>
            <T variant="caption" color={e.balDelta >= 0 ? 'mint' : 'coral'}>
              {e.balDelta > 0 ? t('balPlus', { n: e.balDelta }) : t('bal', { n: e.balDelta })}
            </T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
