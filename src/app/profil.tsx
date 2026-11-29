import Ionicons from '@expo/vector-icons/Ionicons';
import { Switch, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Avatar, Button, Card, Chip, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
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
  const { me, acting, family, isDemo, signOut, actAs, setPenalties } = useSession();
  if (!me) return null;
  const parent = isParentRole(me.role);

  return (
    <Screen>
      <TopBar title={t('profile')} />
      <Row gap={14}>
        <Avatar name={me.displayName} color={me.avatarColor} size={64} />
        <View style={{ flex: 1 }}>
          <T variant="title">{me.displayName}</T>
          <T color="textMuted">{t(`role_${me.role}` as StringKey)}</T>
        </View>
      </Row>

      {acting && acting.id !== me.id ? (
        <Card tone="soft">
          <T>{t('actingAs', { name: acting.displayName })}</T>
          <Button label={t('backToMe')} onPress={() => actAs(null)} />
        </Card>
      ) : null}

      <Card tone="honey">
        <Row>
          <Ionicons name="star" size={20} color={c.onHoney} />
          <T variant="heading" style={{ color: c.onHoney }}>
            {t('plusTitle')}
          </T>
        </Row>
        <T style={{ color: c.onHoney }}>{t('plusBody')}</T>
        <T variant="caption" style={{ color: c.onHoney }}>
          {t('plusLater')}
        </T>
      </Card>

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

      {parent && family ? (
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
      <Button variant="secondary" label={isDemo ? t('exitDemo') : t('signOut')} icon="log-out-outline" onPress={signOut} />
    </Screen>
  );
}
