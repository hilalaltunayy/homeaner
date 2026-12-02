import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { UiIcon } from '@/components/icons';
import { Garland } from '@/components/season';
import { TaskRow } from '@/components/task-row';
import { Avatar, BalBadge, Button, Card, Empty, Row, Screen, T } from '@/components/ui';
import { Viz } from '@/components/viz';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { greetingKey, isOpen } from '@/lib/format';
import { repo, useQuery } from '@/lib/repo';
import { usePrefs, useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Bugun() {
  const c = useTheme();
  const { t } = useT();
  const prefs = usePrefs();
  const { family, acting, members, isParent } = useSession();
  const fid = family!.id;
  const meId = acting?.id ?? '';
  const { data: assignments } = useQuery(() => repo.listAssignments(fid), [fid]);
  const { data: balances } = useQuery(() => repo.balances(fid), [fid]);
  const { data: passes } = useQuery(() => repo.listPasses(fid, meId), [fid, meId]);
  const { data: notes } = useQuery(() => repo.listNotifications(), [fid]);
  const unread = (notes ?? []).filter((n) => !n.readAt).length;

  const byId = Object.fromEntries(members.map((m) => [m.id, m]));
  const all = assignments ?? [];
  const mine = all.filter((a) => a.assigneeId === meId && (isOpen(a.status) || a.status === 'submitted'));
  const waiting = all.filter((a) => a.status === 'submitted');
  const pool = all.filter((a) => a.status === 'open' && !(passes ?? []).includes(a.id));
  const openForOthers = all.filter((a) => a.assigneeId && a.assigneeId !== meId && isOpen(a.status));

  const vizLine = pool.length ? t('openPoolBody', { n: pool.length }) : mine.length ? t('tasksToday', { n: mine.length }) : t('vizCheer');

  return (
    <Screen>
      <Garland />
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T variant="label" color="textMuted">
            {family!.name}
          </T>
          <T variant="title">
            {t(greetingKey())}, {acting?.displayName}
          </T>
        </View>
        <Pressable
          onPress={() => router.push('/bildirimler')}
          accessibilityRole="button"
          accessibilityLabel={unread ? `${t('notifications')} (${unread})` : t('notifications')}
          testID="bell"
          hitSlop={8}
          style={[styles.bell, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Ionicons name="notifications-outline" size={22} color={c.text} />
          {unread ? (
            <View style={[styles.badge, { backgroundColor: c.coral }]}>
              <T variant="caption" style={{ color: '#FFFFFF', fontSize: 11, lineHeight: 14 }}>
                {unread > 9 ? '9+' : unread}
              </T>
            </View>
          ) : null}
        </Pressable>
        <Pressable onPress={() => router.push('/profil')} accessibilityRole="button" accessibilityLabel={t('profile')} hitSlop={8}>
          {acting ? <Avatar name={acting.displayName} color={acting.avatarColor} size={44} /> : null}
        </Pressable>
      </Row>

      {/* Vız + kavanoz */}
      <Card tone="soft" style={styles.hero}>
        <Viz size={92} mood={pool.length || mine.length ? 'idle' : 'happy'} />
        <View style={{ flex: 1, gap: 8 }}>
          <View style={[styles.bubble, { backgroundColor: c.surface }]}>
            <T variant="bodyBold">{vizLine}</T>
          </View>
          <Row style={{ flexWrap: 'wrap' }}>
            <T variant="caption" color="textMuted">
              {t('yourJar')}
            </T>
            <BalBadge value={balances?.[meId] ?? 0} signed={false} />
          </Row>
        </View>
      </Card>

      {isParent && family!.penaltiesEnabled && !prefs.penaltyNoticeSeen ? (
        <Card style={{ borderColor: c.coral }}>
          <Row>
            <Ionicons name="information-circle" size={22} color={c.coral} />
            <T variant="heading">{t('penaltyNoticeTitle')}</T>
          </Row>
          <T color="textMuted">{t('penaltyNoticeBody')}</T>
          <Button variant="secondary" label={t('gotIt')} onPress={() => prefs.set({ penaltyNoticeSeen: true })} />
        </Card>
      ) : null}

      {isParent && waiting.length > 0 ? (
        <ActionCard icon="inbox" title={t('reviewQueue')} body={t('reviewQueueBody', { n: waiting.length })} count={waiting.length} onPress={() => router.push('/onay')} />
      ) : null}
      {pool.length > 0 ? (
        <ActionCard icon="cards" title={t('openPool')} body={t('openPoolBody', { n: pool.length })} count={pool.length} onPress={() => router.push('/ortada')} highlight />
      ) : null}

      <T variant="heading">{t('yourTasks')}</T>
      {mine.length ? mine.map((a) => <TaskRow key={a.id} a={a} />) : <Empty icon="sunny-outline" title={t('clearSky')} body={t('clearSkyBody')} />}

      {isParent ? (
        <>
          <T variant="heading">{t('openInHive')}</T>
          {openForOthers.map((a) => (
            <TaskRow key={a.id} a={a} assignee={a.assigneeId ? byId[a.assigneeId] : undefined} />
          ))}
          <Button label={t('addTask')} icon="add" onPress={() => router.push('/gorev/yeni')} />
        </>
      ) : null}
    </Screen>
  );
}

function ActionCard({
  icon,
  title,
  body,
  count,
  onPress,
  highlight,
}: {
  icon: 'inbox' | 'cards';
  title: string;
  body: string;
  count: number;
  onPress: () => void;
  highlight?: boolean;
}) {
  const c = useTheme();
  return (
    <Card onPress={onPress} tone={highlight ? 'honey' : 'surface'}>
      <Row gap={12}>
        <View style={[styles.actionIcon, { backgroundColor: highlight ? c.surface : c.honeySoft }]}>
          <UiIcon name={icon} size={26} color={c.onHoney} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="heading" style={highlight ? { color: c.onHoney } : undefined}>
            {title}
          </T>
          <T variant="caption" style={{ color: highlight ? c.onHoney : c.textMuted }}>
            {body}
          </T>
        </View>
        <View style={[styles.count, { backgroundColor: highlight ? c.onHoney : c.honey }]}>
          <T variant="bodyBold" style={{ color: highlight ? c.honey : c.onHoney }}>
            {count}
          </T>
        </View>
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  bell: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bubble: { borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  actionIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
