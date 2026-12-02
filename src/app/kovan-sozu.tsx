/**
 * Kovan Sözü: sosyal alanın amacı, kuralları ve ebeveyn onayı. Aynı sayfa ayarlar için de kullanılır.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Button, Card, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repo, useQuery } from '@/lib/repo';
import { aliasProblem } from '@/lib/social';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const PLEDGES = ['pledge_1', 'pledge_2', 'pledge_3', 'pledge_4', 'pledge_5'] as const;

export default function KovanSozu() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, isParent } = useSession();
  const fid = family!.id;
  const { data: social } = useQuery(() => repo.socialOverview(fid), [fid]);
  const [accepted, setAccepted] = useState(false);
  const [alias, setAlias] = useState<string | null>(null);
  const [league, setLeague] = useState<boolean | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [busy, setBusy] = useState<'save' | 'off' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enabled = !!social?.enabled;
  const vAlias = alias ?? social?.alias ?? '';
  const vLeague = league ?? social?.league ?? false;
  const ready = !aliasProblem(vAlias) && (enabled || accepted);

  async function run(kind: 'save' | 'off') {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'save') await repo.saveSocial(fid, vAlias, vLeague, enabled || accepted);
      else await repo.disableSocial(fid);
      router.back();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen
      footer={
        isParent ? (
          <Button label={enabled ? t('save') : t('turnOn')} disabled={!social || !ready} loading={busy === 'save'} onPress={() => run('save')} />
        ) : null
      }>
      <TopBar title={t('pledgeTitle')} close />

      <Card tone="soft" style={{ gap: Spacing.sm }}>
        {PLEDGES.map((k) => (
          <Row key={k} style={{ alignItems: 'flex-start' }}>
            <Ionicons name="heart" size={16} color={c.honeyDeep} style={{ marginTop: 4 }} />
            <T style={{ flex: 1 }}>{t(k)}</T>
          </Row>
        ))}
      </Card>
      <Card style={{ backgroundColor: c.coralSoft, borderColor: 'transparent' }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <Ionicons name="warning-outline" size={20} color={c.coral} />
          <T variant="bodyBold" style={{ flex: 1 }}>
            {t('pledgeWarning')}
          </T>
        </Row>
      </Card>

      {isParent ? (
        <>
          {!enabled ? (
            <Pressable onPress={() => setAccepted((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} aria-checked={accepted}>
              <Row>
                <Ionicons name={accepted ? 'checkbox' : 'square-outline'} size={24} color={accepted ? c.mint : c.textMuted} />
                <T variant="bodyBold" style={{ flex: 1 }}>
                  {t('pledgeAccept')}
                </T>
              </Row>
            </Pressable>
          ) : null}
          <Field label={t('hiveAlias')} placeholder={t('hiveAliasPlaceholder')} value={vAlias} onChangeText={setAlias} maxLength={24} />
          <T variant="caption" color="textMuted">
            {t('hiveAliasHint')}
          </T>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="bodyBold" style={{ flex: 1 }}>
                {t('joinLeague')}
              </T>
              <Switch value={vLeague} onValueChange={setLeague} trackColor={{ true: c.honey, false: c.border }} thumbColor="#FFFFFF" accessibilityLabel={t('joinLeague')} />
            </Row>
            <T variant="caption" color="textMuted">
              {t('joinLeagueHint')}
            </T>
          </Card>
          <ErrorText message={error} />
          {enabled ? (
            confirmOff ? (
              <View style={{ gap: Spacing.sm }}>
                <T color="coral">{t('turnOffConfirm')}</T>
                <Row>
                  <Button variant="secondary" label={t('cancel')} onPress={() => setConfirmOff(false)} style={{ flex: 1 }} />
                  <Button variant="danger" label={t('turnOff')} loading={busy === 'off'} onPress={() => run('off')} style={{ flex: 1 }} />
                </Row>
              </View>
            ) : (
              <Button variant="danger" icon="power-outline" label={t('turnOff')} onPress={() => setConfirmOff(true)} />
            )
          ) : null}
        </>
      ) : (
        <T color="textMuted">{t('socialOffChild')}</T>
      )}
    </Screen>
  );
}
