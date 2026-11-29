import { router } from 'expo-router';
import { useState } from 'react';

import { AVATAR_COLORS, MemberFields, parseYear } from '@/components/member-form';
import { TopBar } from '@/components/top-bar';
import { Button, Chip, ErrorText, Row, Screen, T } from '@/components/ui';
import { repo, type NewMemberInput } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

const roles: NewMemberInput['role'][] = ['child', 'teen', 'helper'];

export default function UyeEkle() {
  const { t, tError } = useT();
  const { family, members, reloadFamily } = useSession();
  const [name, setName] = useState('');
  const [year, setYear] = useState('');
  const [role, setRole] = useState<NewMemberInput['role']>('child');
  const [color, setColor] = useState(AVATAR_COLORS[members.length % AVATAR_COLORS.length]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = name.trim().length > 0 && (year === '' || parseYear(year) !== null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await repo.addMember(family!.id, { displayName: name.trim(), role, birthYear: parseYear(year), avatarColor: color });
      await reloadFamily();
      router.back();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={t('saveMember')} icon="person-add-outline" onPress={save} loading={busy} disabled={!ready} />}>
      <TopBar title={t('addMemberTitle')} close />
      <T color="textMuted">{t('addMemberBody')}</T>
      <T variant="label" color="textMuted">
        {t('memberType')}
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {roles.map((r) => (
          <Chip key={r} label={t(`role_${r}`)} selected={role === r} onPress={() => setRole(r)} />
        ))}
      </Row>
      <MemberFields name={name} setName={setName} year={year} setYear={setYear} color={color} setColor={setColor} />
      <ErrorText message={error} />
    </Screen>
  );
}
