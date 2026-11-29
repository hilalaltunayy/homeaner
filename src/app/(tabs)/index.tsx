import { router } from 'expo-router';

import { TaskRow } from '@/components/task-row';
import { BalBadge, Button, Card, Empty, Row, Screen, T } from '@/components/ui';
import { greeting, isOpen } from '@/lib/format';
import { repo, useQuery } from '@/lib/repo';
import { useSession } from '@/providers/session';

export default function Bugun() {
  const { family, acting, members, isParent } = useSession();
  const fid = family!.id;
  const { data: assignments } = useQuery(() => repo.listAssignments(fid), [fid]);
  const { data: balances } = useQuery(() => repo.balances(fid), [fid]);

  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const all = assignments ?? [];
  const mine = all.filter((a) => a.assigneeId === acting?.id && (isOpen(a.status) || a.status === 'submitted'));
  const waiting = all.filter((a) => a.status === 'submitted');
  const openForOthers = all.filter((a) => a.assigneeId !== acting?.id && isOpen(a.status));

  return (
    <Screen>
      <T variant="caption" color="textMuted">
        {family!.name}
      </T>
      <T variant="title">
        {greeting()}, {acting?.displayName}
      </T>

      <Card tone="soft">
        <T variant="label" color="textMuted">
          Bal kavanozun
        </T>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <BalBadge value={balances?.[acting?.id ?? ''] ?? 0} size="lg" />
          <T variant="caption" color="textMuted">
            {mine.length ? `Bugün ${mine.length} görevin var` : 'Bugün sana görev yok'}
          </T>
        </Row>
      </Card>

      {isParent && waiting.length > 0 ? (
        <>
          <T variant="heading">Onayını bekleyenler</T>
          {waiting.map((a) => (
            <TaskRow key={a.id} a={a} assignee={byId[a.assigneeId]} />
          ))}
        </>
      ) : null}

      <T variant="heading">Senin görevlerin</T>
      {mine.length ? (
        mine.map((a) => <TaskRow key={a.id} a={a} />)
      ) : (
        <Empty icon="sunny-outline" title="Gökyüzü açık" body="Şu an sana atanmış açık bir görev yok." />
      )}

      {isParent ? (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">Kovanda açık görevler</T>
          </Row>
          {openForOthers.map((a) => (
            <TaskRow key={a.id} a={a} assignee={byId[a.assigneeId]} />
          ))}
          <Button label="Görev ata" icon="add" onPress={() => router.push('/gorev/yeni')} />
        </>
      ) : null}
    </Screen>
  );
}
