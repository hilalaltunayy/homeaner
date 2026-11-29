import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dueLabel, statusMeta } from '@/lib/format';
import type { Assignment, Member } from '@/lib/types';

import { Avatar, BalBadge, Card, Pill, Row, T, type IconName } from './ui';

export function TaskRow({ a, assignee }: { a: Assignment; assignee?: Member }) {
  const c = useTheme();
  const meta = statusMeta(a.status, c);
  return (
    <Card onPress={() => router.push({ pathname: '/gorev/[id]', params: { id: a.id } })}>
      <Row gap={Spacing.md}>
        <View style={[styles.icon, { backgroundColor: c.honeySoft }]}>
          <Ionicons name={a.icon as IconName} size={22} color={c.honeyDeep} />
        </View>
        <View style={styles.body}>
          <T variant="bodyBold" numberOfLines={2}>
            {a.title}
          </T>
          <Row gap={6} style={styles.meta}>
            <Pill label={meta.label} fg={meta.fg} bg={meta.bg} />
            <T variant="caption" color="textMuted">
              {dueLabel(a.dueAt)}
            </T>
          </Row>
        </View>
        <View style={styles.right}>
          {assignee ? <Avatar name={assignee.displayName} color={assignee.avatarColor} size={30} /> : null}
          <BalBadge value={a.balValue} />
        </View>
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 4 },
  meta: { flexWrap: 'wrap' },
  right: { alignItems: 'flex-end', gap: 6 },
});
