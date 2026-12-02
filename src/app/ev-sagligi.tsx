/**
 * Evin Sağlığı: bakım takvimi. Yapıldı denince sonraki tarih kendiliğinden hesaplanır; 3 gün kala hatırlatılır.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { FeatureInfo } from '@/components/feature-info';
import { ChoreTile } from '@/components/task-row';
import { TopBar } from '@/components/top-bar';
import { Button, Card, Chip, ErrorText, Pill, Row, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { localDay } from '@/lib/badges';
import { careStatus, HOME_CARE_PRESETS } from '@/lib/family-life';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function EvSagligi() {
  const c = useTheme();
  const { t, tError, locale } = useT();
  const { family, isParent, acting } = useSession();
  const fid = family!.id;
  const { data: items } = useQuery(() => repo.listHomeCare(fid), [fid]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const adult = !!acting && acting.role !== 'child';
  const titles = new Set((items ?? []).map((i) => i.title));

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  const date = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  return (
    <Screen>
      <TopBar title={t('feat_care_name')} />
      <FeatureInfo feature="care" />
      <ErrorText message={error} />

      {(items ?? []).length === 0 ? <T color="textMuted">{t('careEmpty')}</T> : null}
      {(items ?? []).map((h) => {
        const s = careStatus(h.nextDueOn);
        const tone =
          s.state === 'overdue' ? { fg: c.coral, bg: c.coralSoft } : s.state === 'ok' ? { fg: c.textMuted, bg: c.surfaceAlt } : { fg: c.honeyDeep, bg: c.honeySoft };
        const label = s.state === 'overdue' ? t('careOverdue', { n: -s.days }) : s.state === 'today' ? t('careToday') : t('careInDays', { n: s.days });
        return (
          <Card key={h.id} style={{ gap: Spacing.sm }}>
            <View testID={`care-${h.id}`} style={{ gap: Spacing.sm }}>
              <Row>
                <ChoreTile icon={h.icon} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyBold">{h.title}</T>
                  <T variant="caption" color="textMuted">
                    {t('careEvery', { n: h.everyDays })}
                    {h.lastDoneOn ? ` · ${t('careLastDone', { date: date(h.lastDoneOn) })}` : ''}
                  </T>
                </View>
                <Pill label={label} fg={tone.fg} bg={tone.bg} />
              </Row>
              <Row>
                {adult ? (
                  <Button
                    variant={s.state === 'ok' ? 'secondary' : 'success'}
                    icon="checkmark"
                    label={t('careDone')}
                    loading={busy === `d${h.id}`}
                    onPress={() => run(`d${h.id}`, () => repo.doneHomeCare(h.id))}
                    style={{ flex: 1 }}
                  />
                ) : null}
                {isParent ? (
                  <Pressable
                    onPress={() => run(`r${h.id}`, () => repo.removeHomeCare(h.id))}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('careRemove')}: ${h.title}`}
                    hitSlop={10}>
                    <Ionicons name="trash-outline" size={20} color={c.textMuted} />
                  </Pressable>
                ) : null}
              </Row>
            </View>
          </Card>
        );
      })}

      {isParent ? (
        <>
          <T variant="heading">{t('carePresets')}</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {HOME_CARE_PRESETS.map((p) => {
              const title = t(`carePreset_${p.id}` as 'carePreset_boiler');
              const added = titles.has(title);
              return (
                <Chip
                  key={p.id}
                  icon={added ? 'checkmark' : 'add'}
                  label={title}
                  selected={added}
                  onPress={() => {
                    if (added) return;
                    const d = new Date();
                    d.setDate(d.getDate() + 7);
                    run(`p${p.id}`, () => repo.addHomeCare(fid, { title, icon: p.icon, everyDays: p.every, nextDueOn: localDay(d) }));
                  }}
                />
              );
            })}
          </Row>
        </>
      ) : null}
    </Screen>
  );
}
