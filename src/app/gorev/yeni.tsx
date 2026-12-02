import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { ChoreIcon, choreIconNames, UiIcon, type ChoreIconName } from '@/components/icons';
import { TopBar } from '@/components/top-bar';
import { Avatar, Button, Card, Chip, ErrorText, Field, Pill, Row, Screen, T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { taskTemplates } from '@/lib/demo-data';
import { dueLabel } from '@/lib/format';
import { customDue, EVERY_DAY, formatTimeInput, nextOccurrence, normalizeTime, WEEKDAYS } from '@/lib/repeat';
import { repo } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const balOptions = [5, 10, 15, 20, 30];
const REPEAT_TIMES = ['08:00', '12:00', '17:00', '18:00', '19:00', '20:00', '21:00'];
const POOL = '__pool__';
/** "Kendin seç" ile seçilebilecek gün sayısı (bugün dahil). */
const CUSTOM_DAYS_AHEAD = 7;

function dueOptions(locale: string, todayLabel: string, tomorrowLabel: string) {
  const now = new Date();
  const mk = (d: number, h: number) => {
    const x = new Date(now);
    x.setDate(x.getDate() + d);
    x.setHours(h, 0, 0, 0);
    return x;
  };
  const time = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return [mk(0, 18), mk(0, 21), mk(1, 12), mk(1, 18)]
    .filter((d) => d.getTime() > Date.now())
    .map((date) => ({ date, label: `${date.getDate() === now.getDate() ? todayLabel : tomorrowLabel} ${time(date)}` }));
}

export default function YeniGorev() {
  const c = useTheme();
  const { t, tError, locale } = useT();
  const { family, members, acting } = useSession();
  const assignable = members.filter((m) => m.id !== acting?.id);
  const dues = dueOptions(locale, t('today'), t('tomorrow'));

  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<ChoreIconName | 'task'>('task');
  const [showIcons, setShowIcons] = useState(false);
  const [assignee, setAssignee] = useState<string>(POOL);
  const [bal, setBal] = useState(10);
  const [dueIdx, setDueIdx] = useState(0);
  const [proof, setProof] = useState(true);
  const [repeat, setRepeat] = useState<'once' | 'daily' | 'weekdays' | 'custom'>('once');
  const [customDays, setCustomDays] = useState<number[]>([]);
  const [time, setTime] = useState('18:00');
  const [customTime, setCustomTime] = useState(false);
  const [typed, setTyped] = useState('');
  const [dayOffset, setDayOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const repeatDays: number[] | null =
    repeat === 'once' ? null : repeat === 'daily' ? [...EVERY_DAY] : repeat === 'weekdays' ? [...WEEKDAYS] : customDays.length ? [...customDays].sort() : null;
  // Kendin seç açıkken saat elle yazılandır; yarım ya da geçersizse görev kaydedilemez
  const repeatTime = customTime ? (normalizeTime(typed) ?? '') : time;
  const firstDue = repeatDays
    ? nextOccurrence(repeatDays, repeatTime)
    : customTime
      ? customDue(dayOffset, typed)
      : (dues[dueIdx]?.date ?? null);
  const timeError =
    !customTime || !typed ? null : !normalizeTime(typed) ? t('timeInvalid') : repeat === 'once' && !firstDue ? t('timePast') : null;
  const dayLabel = (offset: number) => {
    if (offset === 0) return t('today');
    if (offset === 1) return t('tomorrow');
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  };
  const ready = !!title.trim() && !!firstDue && (repeat !== 'custom' || customDays.length > 0);

  async function save() {
    if (!firstDue) return;
    setBusy(true);
    setError(null);
    try {
      await repo.createTask(
        family!.id,
        {
          title: title.trim(),
          icon,
          assigneeId: assignee === POOL ? null : assignee,
          dueAt: firstDue.toISOString(),
          balValue: bal,
          penaltyValue: family!.penaltiesEnabled ? Math.floor(bal / 2) : 0,
          proofRequired: proof,
          repeatDays,
          dueTime: repeatDays ? repeatTime : null,
        },
        acting!.id,
      );
      router.back();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={t('saveTask')} icon="paper-plane-outline" onPress={save} loading={busy} disabled={!ready} />}>
      <TopBar title={t('newTask')} close />

      <Row gap={10} style={{ alignItems: 'flex-end' }}>
        <Pressable
          onPress={() => setShowIcons((s) => !s)}
          accessibilityRole="button"
          accessibilityLabel={t('icon')}
          style={[styles.iconPick, { backgroundColor: c.honeySoft, borderColor: showIcons ? c.honey : 'transparent' }]}>
          <ChoreIcon name={icon} size={30} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Field label={t('task')} placeholder={t('taskPh')} value={title} onChangeText={setTitle} />
        </View>
      </Row>

      {showIcons ? (
        <Card>
          <View style={styles.iconGrid}>
            {choreIconNames.map((n) => (
              <Pressable
                key={n}
                onPress={() => {
                  setIcon(n);
                  setShowIcons(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={n}
                style={[styles.iconCell, { backgroundColor: icon === n ? c.honey : c.honeySoft }]}>
                <ChoreIcon name={n} size={24} duo={icon === n ? c.surface : c.honey} />
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      <T variant="label" color="textMuted">
        {t('templates')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {taskTemplates.map((tpl) => (
          <Pressable
            key={tpl.key}
            onPress={() => {
              setTitle(t(tpl.key));
              setIcon(tpl.icon);
              setBal(tpl.bal);
            }}
            accessibilityRole="button"
            style={[styles.tpl, { backgroundColor: title === t(tpl.key) ? c.honey : c.surface, borderColor: title === t(tpl.key) ? c.honey : c.border }]}>
            <ChoreIcon name={tpl.icon} size={18} duo={title === t(tpl.key) ? c.surface : c.honey} />
            <T variant="caption">{t(tpl.key)}</T>
          </Pressable>
        ))}
      </Row>

      <T variant="label" color="textMuted">
        {t('who')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        <Card onPress={() => setAssignee(POOL)} tone={assignee === POOL ? 'honey' : 'surface'} style={styles.who}>
          <Row>
            <UiIcon name="hive" size={26} color={assignee === POOL ? c.onHoney : c.text} duo={assignee === POOL ? c.surface : c.honey} />
            <T variant="bodyBold" style={assignee === POOL ? { color: c.onHoney } : undefined}>
              {t('toPool')}
            </T>
          </Row>
        </Card>
        {assignable.map((m) => (
          <Card key={m.id} onPress={() => setAssignee(m.id)} tone={assignee === m.id ? 'honey' : 'surface'} style={styles.who}>
            <Row>
              <Avatar name={m.displayName} color={m.avatarColor} size={28} />
              <T variant="bodyBold" style={assignee === m.id ? { color: c.onHoney } : undefined}>
                {m.displayName}
              </T>
            </Row>
          </Card>
        ))}
      </Row>
      {assignee === POOL ? (
        <T variant="caption" color="textMuted">
          {t('toPoolHint')}
        </T>
      ) : null}

      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label" color="textMuted">
          {t('repeat')}
        </T>
        <Pill label={t('repeatPlus')} fg={c.honeyDeep} bg={c.honeySoft} icon="star" />
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        {(['once', 'daily', 'weekdays', 'custom'] as const).map((r) => (
          <Chip
            key={r}
            label={t(r === 'once' ? 'repeatOnce' : r === 'daily' ? 'repeatDaily' : r === 'weekdays' ? 'repeatWeekdays' : 'repeatCustom')}
            icon={r === 'once' ? 'radio-button-off' : 'repeat'}
            selected={repeat === r}
            onPress={() => setRepeat(r)}
          />
        ))}
      </Row>
      {repeat === 'custom' ? (
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <Chip
              key={d}
              label={t(`day_${d}` as StringKey)}
              selected={customDays.includes(d)}
              onPress={() => setCustomDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))}
            />
          ))}
        </Row>
      ) : null}

      <T variant="label" color="textMuted">
        {repeat === 'once' ? t('due') : t('dueTime')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {repeat === 'once'
          ? dues.map((d, i) => (
              <Chip
                key={d.label}
                label={d.label}
                icon="time-outline"
                selected={!customTime && dueIdx === i}
                onPress={() => {
                  setCustomTime(false);
                  setDueIdx(i);
                }}
              />
            ))
          : REPEAT_TIMES.map((tm) => (
              <Chip
                key={tm}
                label={tm}
                icon="time-outline"
                selected={!customTime && time === tm}
                onPress={() => {
                  setCustomTime(false);
                  setTime(tm);
                }}
              />
            ))}
        <Chip label={t('timeCustom')} icon="create-outline" selected={customTime} onPress={() => setCustomTime(true)} />
      </Row>
      {customTime ? (
        <Card>
          {repeat === 'once' ? (
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {Array.from({ length: CUSTOM_DAYS_AHEAD }, (_, i) => (
                <Chip key={i} label={dayLabel(i)} selected={dayOffset === i} onPress={() => setDayOffset(i)} />
              ))}
            </Row>
          ) : null}
          <Field
            label={t('timeField')}
            placeholder="18:30"
            value={typed}
            onChangeText={(v) => setTyped(formatTimeInput(v))}
            keyboardType="number-pad"
            maxLength={5}
          />
          <ErrorText message={timeError} />
        </Card>
      ) : null}
      {firstDue && (repeat !== 'once' || customTime) ? (
        <T variant="caption" color="textMuted">
          {repeat === 'once'
            ? t('dueAtPreview', { when: dueLabel(firstDue.toISOString(), t, locale) })
            : `${t('firstDue', { when: dueLabel(firstDue.toISOString(), t, locale) })} · ${t('repeatHint', { time: repeatTime })}`}
        </T>
      ) : null}

      <T variant="label" color="textMuted">
        {t('balValue')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {balOptions.map((b) => (
          <Chip key={b} label={t('bal', { n: b })} selected={bal === b} onPress={() => setBal(b)} />
        ))}
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ flex: 1 }}>
            <Ionicons name="camera-outline" size={20} color={c.text} />
            <T variant="bodyBold" style={{ flex: 1 }}>
              {t('askProof')}
            </T>
          </Row>
          <Switch value={proof} onValueChange={setProof} trackColor={{ true: c.honey, false: c.border }} thumbColor="#FFFFFF" accessibilityLabel={t('askProof')} />
        </Row>
        <T variant="caption" color="textMuted">
          {proof ? t('proofOn') : t('proofOff')}
        </T>
      </Card>

      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconPick: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconCell: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tpl: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  who: { paddingVertical: 10 },
});
