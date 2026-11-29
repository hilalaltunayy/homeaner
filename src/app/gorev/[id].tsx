import Ionicons from '@expo/vector-icons/Ionicons';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Avatar, BalBadge, Button, Card, ErrorText, Field, Pill, Row, Screen, T, type IconName } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dueLabel, isOpen, statusMeta, verdictLabel } from '@/lib/format';
import { repo, useQuery } from '@/lib/repo';
import { useSession } from '@/providers/session';

/** Fotoğrafı yapay zekâya göndermeden önce 768 px'e küçültür: maliyeti ve yükleme süresini düşürür. */
async function pickPhoto(fromCamera: boolean) {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  if (fromCamera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Kamera izni verilmedi. Ayarlardan izin verebilirsin.');
  }
  const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]) return null;
  const small = await manipulateAsync(res.assets[0].uri, [{ resize: { width: 768 } }], {
    compress: 0.7,
    format: SaveFormat.JPEG,
  });
  return small.uri;
}

export default function GorevDetay() {
  const c = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { members, acting, isParent } = useSession();
  const { data: a, loading, error: loadError } = useQuery(() => repo.getAssignment(id), [id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  if (loading && !a) {
    return (
      <Screen>
        <TopBar title="Görev" />
        <ActivityIndicator />
      </Screen>
    );
  }
  if (!a) {
    return (
      <Screen>
        <TopBar title="Görev" />
        <ErrorText message={loadError ?? 'Görev bulunamadı.'} />
      </Screen>
    );
  }

  const assignee = members.find((m) => m.id === a.assigneeId);
  const meta = statusMeta(a.status, c);
  const isMine = a.assigneeId === acting?.id;
  const canWork = isMine && isOpen(a.status);

  const submit = (fromCamera: boolean) =>
    run(fromCamera ? 'camera' : 'library', async () => {
      const uri = await pickPhoto(fromCamera);
      if (uri) await repo.submitProof(a, uri);
    });

  return (
    <Screen>
      <TopBar title="Görev" />

      <Card>
        <Row gap={12}>
          <View style={[styles.icon, { backgroundColor: c.honeySoft }]}>
            <Ionicons name={a.icon as IconName} size={28} color={c.honeyDeep} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="heading">{a.title}</T>
            <Pill label={meta.label} fg={meta.fg} bg={meta.bg} />
          </View>
        </Row>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Row>
            {assignee ? <Avatar name={assignee.displayName} color={assignee.avatarColor} size={28} /> : null}
            <T variant="caption" color="textMuted">
              {assignee?.displayName} · {dueLabel(a.dueAt)}
            </T>
          </Row>
          <BalBadge value={a.balValue} />
        </Row>
        {a.parentNote ? (
          <Card tone="soft" style={{ padding: 12 }}>
            <T variant="caption">Not: {a.parentNote}</T>
          </Card>
        ) : null}
      </Card>

      {a.photoUrl ? <Image source={{ uri: a.photoUrl }} style={styles.photo} contentFit="cover" accessibilityLabel="Kanıt fotoğrafı" /> : null}

      {a.status === 'submitted' && a.proofRequired && !a.ai ? (
        <Card tone="soft">
          <Row>
            <ActivityIndicator color={c.honeyDeep} />
            <T>Vız fotoğrafa bakıyor…</T>
          </Row>
        </Card>
      ) : null}

      {a.ai ? (
        <Card tone="soft">
          <Row style={{ justifyContent: 'space-between' }}>
            <Row>
              <Ionicons name="sparkles" size={18} color={c.honeyDeep} />
              <T variant="bodyBold">Vız: {verdictLabel[a.ai.verdict]}</T>
            </Row>
            <T variant="caption" color="textMuted">
              %{a.ai.confidence} emin
            </T>
          </Row>
          <T>{a.ai.explanation}</T>
          <T variant="caption" color="textMuted">
            Vız sadece öneri yapar. Son kararı ebeveyn verir.
          </T>
        </Card>
      ) : null}

      {canWork && a.status === 'assigned' ? (
        <Button variant="secondary" label="Başladım" icon="play-outline" loading={busy === 'start'} onPress={() => run('start', () => repo.startAssignment(a.id))} />
      ) : null}

      {canWork && a.proofRequired ? (
        <>
          {Platform.OS !== 'web' ? (
            <Button label="Fotoğraf çek ve gönder" icon="camera-outline" loading={busy === 'camera'} onPress={() => submit(true)} />
          ) : null}
          <Button
            variant={Platform.OS === 'web' ? 'primary' : 'secondary'}
            label="Galeriden fotoğraf seç"
            icon="images-outline"
            loading={busy === 'library'}
            onPress={() => submit(false)}
          />
        </>
      ) : null}

      {canWork && !a.proofRequired ? (
        <Button label="Bitirdim" icon="checkmark-done-outline" loading={busy === 'done'} onPress={() => run('done', () => repo.submitProof(a, null))} />
      ) : null}

      {isParent && a.status === 'submitted' ? (
        <Card>
          <T variant="heading">Kararın</T>
          <Field label="Not (isteğe bağlı)" placeholder="Örn. Sandalyedeki kıyafetleri de kaldır" value={note} onChangeText={setNote} />
          <Button variant="success" label={`Onayla, ${a.balValue} bal ver`} icon="checkmark-circle-outline" loading={busy === 'ok'} onPress={() => run('ok', () => repo.decide(a.id, true, note || undefined))} />
          <Button variant="secondary" label="Tekrar denesin" icon="refresh-outline" loading={busy === 'redo'} onPress={() => run('redo', () => repo.decide(a.id, false, note || undefined))} />
        </Card>
      ) : null}

      {isParent && a.status === 'expired' ? (
        <Button variant="secondary" label="Affet, bal düşmesin" icon="heart-outline" loading={busy === 'forgive'} onPress={() => run('forgive', () => repo.forgive(a.id))} />
      ) : null}

      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  icon: { width: 56, height: 56, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: Radius.lg },
});
