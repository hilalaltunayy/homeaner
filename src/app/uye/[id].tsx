/**
 * Üye ayrıntısı: bilgileri düzenleme, çocuk modu, çocuğun kendi cihazını bağlama ve kovandan çıkarma.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { MemberFields, parseYear } from '@/components/member-form';
import { TopBar } from '@/components/top-bar';
import { Button, Card, ErrorText, Pill, Row, Screen, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import type { StringKey } from '@/i18n/strings';
import { DEVICE_CODE_MINUTES, repo } from '@/lib/repo';
import { isParentRole } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function UyeDetay() {
  const c = useTheme();
  const { t, tError } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { members, me, isParent, enterChildMode, reloadFamily } = useSession();
  const m = members.find((x) => x.id === id);

  const [name, setName] = useState(m?.displayName ?? '');
  const [year, setYear] = useState(m?.birthYear ? String(m.birthYear) : '');
  const [color, setColor] = useState(m?.avatarColor ?? '#FFC531');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [code, setCode] = useState<{ value: string; expires: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [confirm, setConfirm] = useState<'remove' | 'unlink' | null>(null);

  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [code]);

  if (!m) {
    return (
      <Screen>
        <TopBar title={t('memberDetails')} />
        <ErrorText message={t('E_NOT_IN_HIVE')} />
      </Screen>
    );
  }

  const isKid = m.role === 'child' || m.role === 'teen';
  const isMe = m.id === me?.id;
  const canEdit = isParent;
  const dirty = name.trim() !== m.displayName || year !== (m.birthYear ? String(m.birthYear) : '') || color !== m.avatarColor;
  const leftMin = code ? Math.max(0, Math.ceil((code.expires - now) / 60_000)) : 0;
  const expired = code ? code.expires <= now : false;

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <TopBar title={m.displayName} right={<Pill label={t(`role_${m.role}` as StringKey)} fg={c.text} bg={c.surfaceAlt} />} />

      {canEdit ? (
        <Card>
          <T variant="heading">{t('memberDetails')}</T>
          <MemberFields name={name} setName={setName} year={year} setYear={setYear} color={color} setColor={setColor} />
          {info ? (
            <T variant="caption" color="mint">
              {info}
            </T>
          ) : null}
          <Button
            variant="secondary"
            label={t('save')}
            icon="checkmark"
            disabled={!dirty || !name.trim() || (year !== '' && parseYear(year) === null)}
            loading={busy === 'save'}
            onPress={() =>
              run('save', async () => {
                await repo.updateMember(m.id, { displayName: name.trim(), birthYear: parseYear(year), avatarColor: color });
                await reloadFamily();
                setInfo(t('saved'));
              })
            }
          />
        </Card>
      ) : null}

      {canEdit && isKid ? (
        <Card tone="soft">
          <T variant="heading">{t('childMode')}</T>
          <T color="textMuted">{t('childModeBody', { name: m.displayName })}</T>
          <Button
            label={t('startChildMode', { name: m.displayName })}
            icon="phone-portrait-outline"
            loading={busy === 'child'}
            onPress={() =>
              run('child', async () => {
                try {
                  await enterChildMode(m.id);
                  router.dismissTo('/');
                } catch (e) {
                  // PIN yoksa önce belirlet, sonra otomatik çocuk moduna geç
                  if (e instanceof Error && e.message === 'E_PIN_NOT_SET') {
                    router.push({ pathname: '/pin', params: { mode: 'set', then: m.id } });
                    return;
                  }
                  throw e;
                }
              })
            }
          />
        </Card>
      ) : null}

      {canEdit && isKid ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading">{t('ownDevice')}</T>
            {m.userId ? <Pill label={t('deviceLinked')} fg={c.mint} bg={c.mintSoft} /> : null}
          </Row>
          {m.userId ? (
            confirm === 'unlink' ? (
              <>
                <T>{t('unlinkConfirm', { name: m.displayName })}</T>
                <Row style={{ flexWrap: 'wrap' }}>
                  <Button variant="danger" label={t('unlinkDevice')} loading={busy === 'unlink'} onPress={() => run('unlink', async () => {
                    await repo.unlinkDevice(m.id);
                    await reloadFamily();
                    setConfirm(null);
                  })} />
                  <Button variant="ghost" label={t('cancel')} onPress={() => setConfirm(null)} />
                </Row>
              </>
            ) : (
              <Button variant="secondary" label={t('unlinkDevice')} icon="unlink-outline" onPress={() => setConfirm('unlink')} />
            )
          ) : (
            <>
              <T color="textMuted">{t('ownDeviceBody', { name: m.displayName })}</T>
              {code && !expired ? (
                <View style={styles.codeBox}>
                  <View style={[styles.qr, { backgroundColor: '#FFFFFF' }]}>
                    <QRCode value={`homeaner://cihaz?kod=${code.value}`} size={168} color="#2A2430" backgroundColor="#FFFFFF" />
                  </View>
                  <T variant="display" selectable testID="device-code" style={styles.code}>
                    {code.value}
                  </T>
                  <T variant="caption" color="textMuted">
                    {t('codeValid', { min: leftMin })}
                  </T>
                </View>
              ) : code && expired ? (
                <T variant="caption" color="coral">
                  {t('codeExpired')}
                </T>
              ) : null}
              <Button
                label={t('makeDeviceCode')}
                icon="qr-code-outline"
                loading={busy === 'code'}
                onPress={() =>
                  run('code', async () => {
                    const value = await repo.createDeviceCode(m.id);
                    setCode({ value, expires: Date.now() + DEVICE_CODE_MINUTES * 60_000 });
                  })
                }
              />
            </>
          )}
        </Card>
      ) : null}

      {canEdit && !isMe && m.role !== 'owner' && !isParentRole(m.role) ? (
        confirm === 'remove' ? (
          <Card style={{ borderColor: c.coral }}>
            <T>{t('removeConfirm', { name: m.displayName })}</T>
            <Row style={{ flexWrap: 'wrap' }}>
              <Button
                variant="danger"
                label={t('confirmRemove')}
                loading={busy === 'remove'}
                onPress={() =>
                  run('remove', async () => {
                    await repo.archiveMember(m.id);
                    await reloadFamily();
                    router.back();
                  })
                }
              />
              <Button variant="ghost" label={t('cancel')} onPress={() => setConfirm(null)} />
            </Row>
          </Card>
        ) : (
          <Button variant="ghost" label={t('removeMember')} icon="person-remove-outline" onPress={() => setConfirm('remove')} />
        )
      ) : null}

      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  codeBox: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  qr: { padding: 12, borderRadius: 16 },
  code: { letterSpacing: 6, textAlign: 'center' },
});
