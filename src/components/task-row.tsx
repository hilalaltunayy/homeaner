import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dueLabel, statusMeta } from '@/lib/format';
import type { Assignment, Member } from '@/lib/types';
import { useT } from '@/providers/prefs';

import { ChoreIcon, UiIcon } from './icons';
import { Avatar, BalBadge, Card, Pill, Row, T } from './ui';

export function ChoreTile({ icon, size = 44 }: { icon: string; size?: number }) {
  const c = useTheme();
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: c.honeySoft }]}>
      <ChoreIcon name={icon} size={size * 0.58} />
    </View>
  );
}

export function TaskRow({ a, assignee }: { a: Assignment; assignee?: Member }) {
  const c = useTheme();
  const { t, locale } = useT();
  const meta = statusMeta(a.status, c, t);
  return (
    <Card onPress={() => router.push({ pathname: '/gorev/[id]', params: { id: a.id } })}>
      <Row gap={Spacing.md}>
        <ChoreTile icon={a.icon} />
        <View testID="task-row" style={styles.body}>
          <T variant="bodyBold" numberOfLines={2}>
            {a.title}
          </T>
          <Row gap={6} style={styles.meta}>
            <Pill label={meta.label} fg={meta.fg} bg={meta.bg} />
            <T variant="caption" color="textMuted">
              {dueLabel(a.dueAt, t, locale)}
            </T>
            {a.repeatDays && a.repeatActive ? (
              <View accessible accessibilityRole="image" accessibilityLabel={t('repeatsLabel')}>
                <Ionicons name="repeat" size={14} color={c.textMuted} />
              </View>
            ) : null}
          </Row>
        </View>
        <View style={styles.right}>
          {assignee ? (
            <Avatar name={assignee.displayName} color={assignee.avatarColor} size={30} />
          ) : !a.assigneeId ? (
            <View style={[styles.pool, { backgroundColor: c.honeySoft }]}>
              <UiIcon name="hive" size={18} />
            </View>
          ) : null}
          <BalBadge value={a.balValue} />
        </View>
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 4 },
  meta: { flexWrap: 'wrap' },
  right: { alignItems: 'flex-end', gap: 6 },
  pool: { width: 30, height: 30, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
