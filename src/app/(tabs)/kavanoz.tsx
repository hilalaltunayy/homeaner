import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, BalBadge, Card, Row, Screen, T, type IconName } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { repo, useQuery } from '@/lib/repo';
import { useSession } from '@/providers/session';

export default function Kavanoz() {
  const c = useTheme();
  const { family, members } = useSession();
  const fid = family!.id;
  const { data: balances } = useQuery(() => repo.balances(fid), [fid]);
  const { data: ledger } = useQuery(() => repo.listLedger(fid), [fid]);
  const { data: rewards } = useQuery(() => repo.listRewards(fid), [fid]);
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const money = (bal: number) =>
    (bal * family!.balRate).toLocaleString('tr-TR', { style: 'currency', currency: family!.currency });

  return (
    <Screen>
      <T variant="title">Bal kavanozları</T>
      <T color="textMuted">
        Kavanoz bir takip defteridir. Uygulama gerçek para tutmaz; ebeveyn verdiği ya da ayırdığı parayı buraya yazar.
      </T>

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
                <BalBadge value={bal} />
              </Row>
              <T variant="caption" color="textMuted">
                Karşılığı {money(bal)} (1 bal = {money(1)})
              </T>
            </Card>
          );
        })}

      <T variant="heading">Ödül mağazası</T>
      {(rewards ?? []).map((r) => (
        <Card key={r.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ flex: 1 }}>
              <Ionicons name={r.icon as IconName} size={22} color={c.honeyDeep} />
              <T variant="bodyBold" style={{ flex: 1 }}>
                {r.title}
              </T>
            </Row>
            <T variant="caption" color="honeyDeep">
              {r.costBal} bal
            </T>
          </Row>
        </Card>
      ))}

      <T variant="heading">Son hareketler</T>
      <Card>
        {(ledger ?? []).slice(0, 15).map((e) => (
          <Row key={e.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
            <T variant="caption" style={{ flex: 1 }} numberOfLines={1}>
              {byId[e.memberId]?.displayName ?? '—'} · {e.note ?? e.kind}
            </T>
            <T variant="caption" color={e.balDelta >= 0 ? 'mint' : 'coral'}>
              {e.balDelta > 0 ? '+' : ''}
              {e.balDelta} bal
            </T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
