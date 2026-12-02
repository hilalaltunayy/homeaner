import { router } from 'expo-router';
import { useState } from 'react';

import { TaskRow } from '@/components/task-row';
import { Button, Chip, Empty, ErrorText, Row, Screen, T } from '@/components/ui';
import type { StringKey } from '@/i18n/strings';
import { isDone, isOpen } from '@/lib/format';
import { repo, useQuery } from '@/lib/repo';
import type { Assignment } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const filters: { key: string; label: StringKey; test: (a: Assignment) => boolean }[] = [
  { key: 'open', label: 'f_open', test: (a) => isOpen(a.status) },
  { key: 'pool', label: 'f_pool', test: (a) => a.status === 'open' },
  { key: 'review', label: 'f_review', test: (a) => a.status === 'submitted' },
  { key: 'late', label: 'f_late', test: (a) => a.status === 'expired' },
  { key: 'done', label: 'f_done', test: (a) => isDone(a.status) },
];

export default function Gorevler() {
  const { t } = useT();
  const { family, members, isParent, acting } = useSession();
  const fid = family!.id;
  const [filter, setFilter] = useState('open');
  // Varsayılan: en yeni (bugün) üstte
  const [order, setOrder] = useState<'newest' | 'oldest'>('newest');
  const { data, error } = useQuery(() => repo.listAssignments(fid), [fid]);
  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const f = filters.find((x) => x.key === filter)!;
  const visible = (data ?? [])
    .filter(f.test)
    .filter((a) => isParent || a.assigneeId === acting?.id || a.status === 'open')
    .sort((x, y) => (order === 'newest' ? -1 : 1) * (new Date(x.dueAt).getTime() - new Date(y.dueAt).getTime()));

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title">{t('tasksTitle')}</T>
        {isParent ? <Button label={t('newShort')} icon="add" onPress={() => router.push('/gorev/yeni')} /> : null}
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {filters.map((x) => (
          <Chip key={x.key} label={t(x.label)} selected={filter === x.key} onPress={() => setFilter(x.key)} />
        ))}
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        <Chip icon="arrow-down" label={t('sortNewest')} selected={order === 'newest'} onPress={() => setOrder('newest')} />
        <Chip icon="arrow-up" label={t('sortOldest')} selected={order === 'oldest'} onPress={() => setOrder('oldest')} />
      </Row>
      {filter === 'pool' && visible.length ? <Button variant="secondary" label={t('openPool')} icon="albums-outline" onPress={() => router.push('/ortada')} /> : null}
      <ErrorText message={error} />
      {visible.length ? (
        visible.map((a) => <TaskRow key={a.id} a={a} assignee={a.assigneeId ? byId[a.assigneeId] : undefined} />)
      ) : (
        <Empty icon="checkbox-outline" title={t('noTasks')} body={t('noTasksBody')} />
      )}
    </Screen>
  );
}
