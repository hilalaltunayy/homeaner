import { useState } from 'react';

import { Avatar, Button, Card, ErrorText, Pill, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { roleLabel } from '@/lib/format';
import { repo } from '@/lib/repo';
import { isParentRole } from '@/lib/types';
import { useSession } from '@/providers/session';

export default function Kovan() {
  const c = useTheme();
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
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Screen>
      <T variant="title">{family!.name}</T>
      <T color="textMuted">{members.length} kişilik kovan</T>

      {members.map((m) => (
        <Card key={m.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ flex: 1 }}>
              <Avatar name={m.displayName} color={m.avatarColor} />
              <Row gap={6} style={{ flex: 1, flexWrap: 'wrap' }}>
                <T variant="bodyBold">{m.displayName}</T>
                {m.birthYear ? (
                  <T variant="caption" color="textMuted">
                    {year - m.birthYear} yaş
                  </T>
                ) : null}
              </Row>
            </Row>
            <Pill label={roleLabel[m.role]} fg={c.text} bg={c.surfaceAlt} />
          </Row>
          {canManage && !m.userId ? (
            <Button
              variant={acting?.id === m.id ? 'primary' : 'secondary'}
              label={acting?.id === m.id ? `Şu an ${m.displayName} olarak kullanılıyor` : `Bu cihazı ${m.displayName} olarak kullan`}
              icon="phone-portrait-outline"
              onPress={() => actAs(acting?.id === m.id ? null : m.id)}
            />
          ) : null}
        </Card>
      ))}

      {canManage ? (
        <Card tone="soft">
          <T variant="heading">Kovana birini davet et</T>
          <T color="textMuted">Diğer ebeveyn veya kendi telefonu olan genç bu kodla katılır. Kod 7 gün geçerlidir.</T>
          {code ? (
            <T variant="display" selectable style={{ textAlign: 'center' }}>
              {code}
            </T>
          ) : null}
          <ErrorText message={error} />
          <Button label={code ? 'Yeni kod üret' : 'Davet kodu üret'} icon="key-outline" onPress={invite} />
        </Card>
      ) : null}
    </Screen>
  );
}
