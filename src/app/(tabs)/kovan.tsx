import { useState } from 'react';

import { Avatar, Button, Card, ErrorText, Pill, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { repo } from '@/lib/repo';
import { isParentRole } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function Kovan() {
  const c = useTheme();
  const { t, tError } = useT();
  const { family, members, me, acting, actAs } = useSession();
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canManage = me ? isParentRole(me.role) : false;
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
      <T variant="title">{family!.name}</T>
      <T color="textMuted">{t('membersCount', { n: members.length })}</T>

      {members.map((m) => (
        <Card key={m.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ flex: 1 }}>
              <Avatar name={m.displayName} color={m.avatarColor} />
              <Row gap={6} style={{ flex: 1, flexWrap: 'wrap' }}>
                <T variant="bodyBold">{m.displayName}</T>
                {m.birthYear ? (
                  <T variant="caption" color="textMuted">
                    {t('yearsOld', { n: year - m.birthYear })}
                  </T>
                ) : null}
              </Row>
            </Row>
            <Pill label={t(`role_${m.role}` as StringKey)} fg={c.text} bg={c.surfaceAlt} />
          </Row>
          {canManage && !m.userId ? (
            <Button
              variant={acting?.id === m.id ? 'primary' : 'secondary'}
              label={acting?.id === m.id ? t('usingAs', { name: m.displayName }) : t('useAs', { name: m.displayName })}
              icon="phone-portrait-outline"
              onPress={() => actAs(acting?.id === m.id ? null : m.id)}
            />
          ) : null}
        </Card>
      ))}

      {canManage ? (
        <Card tone="soft">
          <T variant="heading">{t('inviteTitle')}</T>
          <T color="textMuted">{t('inviteBody')}</T>
          {code ? (
            <T variant="display" selectable style={{ textAlign: 'center' }}>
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
