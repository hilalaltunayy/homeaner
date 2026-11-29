/**
 * Ödül ekleme / düzenleme (sadece ebeveyn). Parametresiz açılırsa yeni ödül.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ChoreIcon, choreIconNames, type ChoreIconName } from '@/components/icons';
import { TopBar } from '@/components/top-bar';
import { Button, Card, Chip, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { repo, useQuery } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const IDEAS: { key: StringKey; icon: ChoreIconName; cost: number }[] = [
  { key: 'rewardIdea_icecream', icon: 'cook', cost: 15 },
  { key: 'rewardIdea_screen', icon: 'homework', cost: 20 },
  { key: 'rewardIdea_late', icon: 'moon', cost: 30 },
  { key: 'rewardIdea_pizza', icon: 'cook', cost: 40 },
  { key: 'rewardIdea_playdate', icon: 'heart', cost: 60 },
  { key: 'rewardIdea_movie', icon: 'music', cost: 120 },
];

export default function Odul() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, isParent } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: rewards } = useQuery(() => repo.listRewards(family!.id), [family!.id]);
  const existing = id ? rewards?.find((r) => r.id === id) : undefined;
  const [title, setTitle] = useState<string | null>(null);
  const [cost, setCost] = useState<string | null>(null);
  const [icon, setIcon] = useState<ChoreIconName | null>(null);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Düzenlemede alanlar yüklenen ödülle dolar; kullanıcı değiştirene kadar onu gösterir
  const vTitle = title ?? existing?.title ?? '';
  const vCost = cost ?? (existing ? String(existing.costBal) : '');
  const vIcon = icon ?? ((existing?.icon as ChoreIconName | undefined) ?? 'heart');
  const costNum = Number.parseInt(vCost, 10);
  const valid = vTitle.trim().length > 0 && Number.isInteger(costNum) && costNum > 0;

  async function run(kind: 'save' | 'remove') {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'save') await repo.saveReward(family!.id, { id: existing?.id, title: vTitle, icon: vIcon, costBal: costNum });
      else if (existing) await repo.archiveReward(existing.id);
      router.back();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  if (!isParent) {
    return (
      <Screen>
        <TopBar title={t('rewardShop')} close />
        <ErrorText message={t('E_NOT_PARENT')} />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <Button label={t('save')} disabled={!valid} loading={busy === 'save'} onPress={() => run('save')} />
      }>
      <TopBar title={existing ? t('editReward') : t('addReward')} close />

      {!existing ? (
        <>
          <T variant="label" color="textMuted">
            {t('rewardIdeas')}
          </T>
          <Row style={{ flexWrap: 'wrap' }}>
            {IDEAS.map((idea) => (
              <Chip
                key={idea.key}
                label={`${t(idea.key)} · ${idea.cost}`}
                selected={vTitle === t(idea.key)}
                onPress={() => {
                  setTitle(t(idea.key));
                  setCost(String(idea.cost));
                  setIcon(idea.icon);
                }}
              />
            ))}
          </Row>
        </>
      ) : null}

      <Field label={t('rewardName')} placeholder={t('rewardNamePlaceholder')} value={vTitle} onChangeText={setTitle} maxLength={60} />
      <Field
        label={t('rewardCost')}
        value={vCost}
        onChangeText={(v) => setCost(v.replace(/\D/g, ''))}
        keyboardType="number-pad"
        maxLength={6}
      />

      <T variant="label" color="textMuted">
        {t('icon')}
      </T>
      <Card>
        <View style={styles.iconGrid}>
          {choreIconNames.map((n) => (
            <Pressable
              key={n}
              onPress={() => setIcon(n)}
              accessibilityRole="button"
              accessibilityLabel={n}
              accessibilityState={{ selected: vIcon === n }}
              style={[styles.iconCell, { backgroundColor: vIcon === n ? c.honey : c.honeySoft }]}>
              <ChoreIcon name={n} size={24} duo={vIcon === n ? c.surface : c.honey} />
            </Pressable>
          ))}
        </View>
      </Card>

      <ErrorText message={error} />
      {existing ? (
        <Button variant="danger" icon="trash-outline" label={t('removeReward')} loading={busy === 'remove'} onPress={() => run('remove')} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconCell: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
});
