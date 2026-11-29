import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar, Button, Card, ErrorText, Pill, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { repo } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Kovan() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, members, isParent } = useSession();
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const year = new Date().getFullYear();

  async function invite() {
    setError(null);
    try {
      setCode(await repo.createInvite(family!.id));
    } catch (e) {
      setError(tError(e));
    }
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T variant="title">{family!.name}</T>
          <T color="textMuted">{t('membersCount', { n: members.length })}</T>
        </View>
        {isParent ? <Button label={t('addChild')} icon="person-add-outline" onPress={() => router.push('/uye/yeni')} /> : null}
      </Row>

      {members.map((m) => {
        const kid = m.role === 'child' || m.role === 'teen';
        return (
          <Card key={m.id} onPress={isParent ? () => router.push({ pathname: '/uye/[id]', params: { id: m.id } }) : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row style={{ flex: 1 }}>
                <Avatar name={m.displayName} color={m.avatarColor} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyBold">{m.displayName}</T>
                  <Row gap={6} style={{ flexWrap: 'wrap' }}>
                    {m.birthYear ? (
                      <T variant="caption" color="textMuted">
                        {t('yearsOld', { n: year - m.birthYear })}
                      </T>
                    ) : null}
                    {kid && m.userId ? <Pill label={t('deviceLinked')} fg={c.mint} bg={c.mintSoft} icon="tablet-portrait-outline" /> : null}
                  </Row>
                </View>
              </Row>
              <Row gap={6}>
                <Pill label={t(`role_${m.role}` as StringKey)} fg={c.text} bg={c.surfaceAlt} />
                {isParent ? <Ionicons name="chevron-forward" size={18} color={c.textMuted} /> : null}
              </Row>
            </Row>
          </Card>
        );
      })}

      {isParent ? (
        <Card tone="soft">
          <T variant="heading">{t('inviteAdult')}</T>
          <T color="textMuted">{t('inviteBody')}</T>
          {code ? (
            <T variant="display" selectable style={{ textAlign: 'center' }} testID="invite-code">
              {code}
            </T>
          ) : null}
          <ErrorText message={error} />
          <Button label={code ? t('newCode') : t('makeCode')} icon="key-outline" onPress={invite} />
        </Card>
      ) : null}
    </Screen>
  );
}
