import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Button, Card, Empty, Row, Screen, T, type IconName } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { notificationTarget, notificationText, timeAgo } from '@/lib/notification-text';
import { repo, useQuery } from '@/lib/repo';
import type { NotificationKind } from '@/lib/types';
import { useT } from '@/providers/prefs';

const ICONS: Record<NotificationKind, IconName> = {
  task_assigned: 'checkbox-outline',
  task_open: 'albums-outline',
  task_claimed: 'hand-right-outline',
  proof_submitted: 'camera-outline',
  task_approved: 'checkmark-circle-outline',
  task_redo: 'refresh-outline',
  due_soon: 'time-outline',
  task_penalized: 'alert-circle-outline',
  member_joined: 'person-add-outline',
  reward_requested: 'gift-outline',
  reward_approved: 'gift-outline',
  reward_rejected: 'close-circle-outline',
  bonus_received: 'sparkles-outline',
  badge_earned: 'ribbon-outline',
  goal_reached: 'flag-outline',
  friend_request: 'people-outline',
  friend_accepted: 'people-outline',
  hive_cheer: 'heart-outline',
  challenge_invite: 'trophy-outline',
  event_completed: 'sparkles-outline',
  dream_reached: 'heart-outline',
  home_care_due: 'construct-outline',
  skill_mastered: 'school-outline',
};

export default function Bildirimler() {
  const c = useTheme();
  const { t } = useT();
  const { data, reload } = useQuery(() => repo.listNotifications(), []);
  const list = data ?? [];
  const unread = list.filter((n) => !n.readAt).length;

  // Sayfadan çıkarken hepsi okunmuş sayılsın
  useEffect(() => {
    return () => {
      repo.markAllNotificationsRead().catch(() => {});
    };
  }, []);

  return (
    <Screen>
      <TopBar
        title={t('notifications')}
        right={unread ? <Button variant="ghost" label={t('markAllRead')} onPress={() => repo.markAllNotificationsRead().then(reload)} /> : null}
      />
      {list.length === 0 ? (
        <Empty icon="notifications-outline" title={t('noNotifications')} body={t('noNotificationsBody')} />
      ) : (
        list.map((n) => {
          const text = notificationText(n.kind, n.params, t);
          const fresh = !n.readAt;
          return (
            <Card
              key={n.id}
              tone={fresh ? 'soft' : 'surface'}
              onPress={
                notificationTarget(n.kind, n.assignmentId) === '/bildirimler'
                  ? undefined
                  : () => router.push(notificationTarget(n.kind, n.assignmentId) as Href)
              }>
              <Row gap={12} style={{ alignItems: 'flex-start' }}>
                <View style={[styles.icon, { backgroundColor: fresh ? c.honey : c.surfaceAlt }]}>
                  <Ionicons name={ICONS[n.kind]} size={20} color={c.onHoney} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyBold">{text.title}</T>
                  {text.body ? <T color="textMuted">{text.body}</T> : null}
                  <T variant="caption" color="textMuted">
                    {timeAgo(n.createdAt, t)}
                  </T>
                </View>
                {fresh ? <View style={[styles.dot, { backgroundColor: c.coral }]} /> : null}
              </Row>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  icon: { width: 38, height: 38, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
});
