import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Switch, View } from 'react-native';

import { LegalLinks } from '@/components/legal-links';
import { TopBar } from '@/components/top-bar';
import { Avatar, Button, Card, Chip, Pill, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { repo, useQuery } from '@/lib/repo';
import { isParentRole } from '@/lib/types';
import { usePrefs, useT, type LangPref, type ThemePref } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const themes: { v: ThemePref; k: StringKey }[] = [
  { v: 'light', k: 'themeLight' },
  { v: 'dark', k: 'themeDark' },
  { v: 'system', k: 'themeSystem' },
];
const langs: { v: LangPref; label: string }[] = [
  { v: 'tr', label: 'Türkçe' },
  { v: 'en', label: 'English' },
  { v: 'de', label: 'Deutsch' },
];

export default function Profil() {
  const c = useTheme();
  const { t } = useT();
  const prefs = usePrefs();
  const { me, acting, family, isDemo, inChildMode, isChildDevice, signOut, setPenalties } = useSession();
  const fid = family?.id ?? '';
  const { data: plus } = useQuery(() => (fid ? repo.entitlement(fid) : Promise.resolve(null)), [fid]);
  const { data: pinned } = useQuery(() => (fid ? repo.membersWithPin(fid) : Promise.resolve([])), [fid]);
  if (!me || !acting) return null;
  const parentView = isParentRole(me.role) && !inChildMode;
  const hasPin = (pinned ?? []).includes(me.id);

  return (
    <Screen>
      <TopBar title={t('profile')} />
      <Row gap={14}>
        <Avatar name={acting.displayName} color={acting.avatarColor} size={64} />
        <View style={{ flex: 1 }}>
          <T variant="title">{acting.displayName}</T>
          <T color="textMuted">{t(`role_${acting.role}` as StringKey)}</T>
        </View>
      </Row>

      {inChildMode ? (
        <Card tone="soft">
          <T>{t('childModeBanner', { name: acting.displayName })}</T>
          <Button label={t('exitChildMode')} icon="lock-closed" onPress={() => router.push({ pathname: '/pin', params: { mode: 'exit' } })} />
        </Card>
      ) : null}

      {isChildDevice ? (
        <Card tone="soft">
          <T>{t('childDeviceSignedIn', { name: me.displayName })}</T>
        </Card>
      ) : null}

      {parentView ? (
        <Card tone="honey">
          <Row>
            <Ionicons name="star" size={20} color={c.onHoney} />
            <T variant="heading" style={{ color: c.onHoney }}>
              {plus?.active ? t('paywallPlusOn') : t('plusTitle')}
            </T>
          </Row>
          {plus?.active ? (
            <>
              <T style={{ color: c.onHoney }} testID="plus-on">
                {t('paywallPlusOnBody')}
              </T>
              <Button variant="secondary" label={t('paywallDetails')} icon="arrow-forward" onPress={() => router.push('/aile-plus')} />
            </>
          ) : (
            <>
              <T style={{ color: c.onHoney }}>{t('plusBody')}</T>
              <Button variant="secondary" label={t('plusCta')} icon="arrow-forward" onPress={() => router.push('/aile-plus')} />
            </>
          )}
        </Card>
      ) : null}

      <T variant="heading">{t('settings')}</T>
      <Card>
        <T variant="label" color="textMuted">
          {t('appearance')}
        </T>
        <Row style={{ flexWrap: 'wrap' }}>
          {themes.map((x) => (
            <Chip key={x.v} label={t(x.k)} selected={prefs.theme === x.v} onPress={() => prefs.set({ theme: x.v })} />
          ))}
        </Row>
        <T variant="label" color="textMuted" style={{ marginTop: 8 }}>
          {t('language')}
        </T>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label={t('langAuto')} selected={prefs.lang === 'auto'} onPress={() => prefs.set({ lang: 'auto' })} />
          {langs.map((x) => (
            <Chip key={x.v} label={x.label} selected={prefs.lang === x.v} onPress={() => prefs.set({ lang: x.v })} />
          ))}
        </Row>
      </Card>

      {parentView ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="bodyBold">{t('parentPin')}</T>
            <Pill label={hasPin ? t('pinIsSet') : t('pinNotSet')} fg={hasPin ? c.mint : c.textMuted} bg={hasPin ? c.mintSoft : c.surfaceAlt} />
          </Row>
          <T variant="caption" color="textMuted">
            {t('setPinBody')}
          </T>
          <Button
            variant="secondary"
            label={hasPin ? t('changePin') : t('setPin')}
            icon="keypad-outline"
            onPress={() => router.push({ pathname: '/pin', params: { mode: 'set' } })}
          />
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="bodyBold" style={{ flex: 1 }}>
            {t('effects')}
          </T>
          <Switch
            value={prefs.effects}
            onValueChange={(v) => prefs.set({ effects: v })}
            trackColor={{ true: c.honey, false: c.border }}
            thumbColor="#FFFFFF"
            accessibilityLabel={t('effects')}
          />
        </Row>
        <T variant="caption" color="textMuted">
          {t('effectsHint')}
        </T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="bodyBold" style={{ flex: 1 }}>
            {t('sounds')}
          </T>
          <Switch
            value={prefs.sounds}
            onValueChange={(v) => prefs.set({ sounds: v })}
            trackColor={{ true: c.honey, false: c.border }}
            thumbColor="#FFFFFF"
            accessibilityLabel={t('sounds')}
          />
        </Row>
      </Card>

      {parentView && family ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="bodyBold">{t('penalties')}</T>
            <Switch
              value={family.penaltiesEnabled}
              onValueChange={(v) => setPenalties(v)}
              trackColor={{ true: c.coral, false: c.border }}
              thumbColor="#FFFFFF"
              accessibilityLabel={t('penalties')}
            />
          </Row>
          <T variant="caption" color="textMuted">
            {family.penaltiesEnabled ? t('penaltiesOn') : t('penaltiesOff')}
          </T>
        </Card>
      ) : null}

      {isDemo ? (
        <T variant="caption" color="textMuted">
          {t('demoNote')}
        </T>
      ) : null}
      {parentView ? (
        <Button variant="secondary" label={isDemo ? t('exitDemo') : t('signOut')} icon="log-out-outline" onPress={signOut} />
      ) : null}
      {parentView && !isChildDevice ? <Button variant="danger" label={t('deleteAccount')} icon="trash-outline" onPress={() => router.push('/hesap-sil')} /> : null}
      <T variant="label" color="textMuted">
        {t('legalHeading')}
      </T>
      <LegalLinks />
    </Screen>
  );
}
