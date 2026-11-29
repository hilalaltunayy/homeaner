import { router } from 'expo-router';
import { useState } from 'react';

import { TaskRow } from '@/components/task-row';
import { Button, Chip, Empty, ErrorText, Row, Screen, T } from '@/components/ui';
import { isDone, isOpen } from '@/lib/format';
import { repo, useQuery } from '@/lib/repo';
import type { Assignment } from '@/lib/types';
import { useSession } from '@/providers/session';

const filters: { key: string; label: string; test: (a: Assignment) => boolean }[] = [
  { key: 'open', label: 'Açık', test: (a) => isOpen(a.status) },
  { key: 'review', label: 'Onay bekleyen', test: (a) => a.status === 'submitted' },
  { key: 'late', label: 'Süresi dolan', test: (a) => a.status === 'expired' },
  { key: 'done', label: 'Biten', test: (a) => isDone(a.status) },
];

export default function Gorevler() {
  const { family, members, isParent, acting } = useSession();
  const fid = family!.id;
  const [filter, setFilter] = useState('open');
  const { data, error } = useQuery(() => repo.listAssignments(fid), [fid]);
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const f = filters.find((x) => x.key === filter)!;
  const visible = (data ?? []).filter(f.test).filter((a) => isParent || a.assigneeId === acting?.id);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title">Görevler</T>
        {isParent ? <Button label="Yeni" icon="add" onPress={() => router.push('/gorev/yeni')} /> : null}
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {filters.map((x) => (
          <Chip key={x.key} label={x.label} selected={filter === x.key} onPress={() => setFilter(x.key)} />
        ))}
      </Row>
      <ErrorText message={error} />
      {visible.length ? (
        visible.map((a) => <TaskRow key={a.id} a={a} assignee={byId[a.assigneeId]} />)
      ) : (
        <Empty icon="checkbox-outline" title="Burada görev yok" body="Bu filtreye uyan bir görev bulunmuyor." />
      )}
    </Screen>
  );
}
