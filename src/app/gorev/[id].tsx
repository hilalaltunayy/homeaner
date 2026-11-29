import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { ChoreTile } from '@/components/task-row';
import { TopBar } from '@/components/top-bar';
import { Avatar, BalBadge, Button, Card, ErrorText, Field, Pill, Row, Screen, T } from '@/components/ui';
import { Viz, type VizMood } from '@/components/viz';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dueLabel, isOpen, repeatSummary, statusMeta } from '@/lib/format';
import { repo, useQuery } from '@/lib/repo';
import { vizEnabled } from '@/lib/supabase';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

/** Fotoğrafı Vız'e göndermeden önce 768 px'e küçültür: maliyeti ve yükleme süresini düşürür. */
async function pickPhoto(fromCamera: boolean) {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  if (fromCamera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('cameraDenied');
  }
  const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]) return null;
  const small = await manipulateAsync(res.assets[0].uri, [{ resize: { width: 768 } }], { compress: 0.7, format: SaveFormat.JPEG });
  return small.uri;
}

const verdictMood: Record<string, VizMood> = { done: 'happy', partial: 'worried', not_done: 'cry', unclear: 'surprised' };

export default function GorevDetay() {
  const c = useTheme();
  const { t, tError, lang, locale } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { members, acting, isParent } = useSession();
  const { data: a, loading, error: loadError } = useQuery(() => repo.getAssignment(id), [id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState('');

  // "Vız bakıyor" en fazla 90 saniye görünür: süre dolunca ekran kendiliğinden güncellensin
  const submittedAt = a?.submittedAt;
  useEffect(() => {
    if (!submittedAt) return;
    const left = new Date(submittedAt).getTime() + 90_000 - Date.now();
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, left) + 50);
    return () => clearTimeout(timer);
  }, [submittedAt]);

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(null);
    }
  }

  if (loading && !a) {
    return (
      <Screen>
        <TopBar title={t('taskTitle')} />
        <ActivityIndicator />
      </Screen>
    );
  }
  if (!a) {
    return (
      <Screen>
        <TopBar title={t('taskTitle')} />
        <ErrorText message={loadError ?? t('notFound')} />
      </Screen>
    );
  }

  const assignee = members.find((m) => m.id === a.assigneeId);
  const meta = statusMeta(a.status, c, t);
  const isMine = a.assigneeId === acting?.id;
  const canWork = isMine && isOpen(a.status);
  // Vız açıksa ve kanıt son 90 saniyede geldiyse "bakıyor" göster; yoksa boşuna bekletme
  const recent = a.submittedAt ? now - new Date(a.submittedAt).getTime() < 90_000 : false;
  const checking = vizEnabled && a.status === 'submitted' && !!a.photoUrl && !a.ai && recent;
  const waitingParent = a.status === 'submitted' && !checking && !a.ai && !isParent;

  const submit = (fromCamera: boolean) =>
    run(fromCamera ? 'camera' : 'library', async () => {
      const uri = await pickPhoto(fromCamera);
      if (uri) await repo.submitProof(a, uri, undefined, lang);
    });

  return (
    <Screen>
      <TopBar title={t('taskTitle')} />

      <Card>
        <Row gap={12}>
          <ChoreTile icon={a.icon} size={56} />
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="heading">{a.title}</T>
            <Pill label={meta.label} fg={meta.fg} bg={meta.bg} />
          </View>
        </Row>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Row>
            {assignee ? <Avatar name={assignee.displayName} color={assignee.avatarColor} size={28} /> : null}
            <T variant="caption" color="textMuted">
              {assignee ? `${assignee.displayName} · ` : ''}
              {dueLabel(a.dueAt, t, locale)}
            </T>
          </Row>
          <BalBadge value={a.balValue} />
        </Row>
        {a.parentNote ? (
          <Card tone="soft" style={{ padding: 12 }}>
            <T variant="caption">{t('noteLabel', { text: a.parentNote })}</T>
          </Card>
        ) : null}
      </Card>

      {a.photoUrl ? <Image source={{ uri: a.photoUrl }} style={styles.photo} contentFit="cover" accessibilityLabel={t('taskTitle')} /> : null}

      {checking || a.ai ? (
        <Card tone="soft">
          <Row gap={12} style={{ alignItems: 'flex-start' }}>
            <Viz size={64} mood={checking ? 'listen' : verdictMood[a.ai!.verdict]} />
            <View style={{ flex: 1, gap: 4 }}>
              {checking ? (
                <T variant="bodyBold">{t('vizLooking')}</T>
              ) : (
                <>
                  <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <T variant="bodyBold">{t('vizSays', { verdict: t(`verdict_${a.ai!.verdict}`) })}</T>
                    <T variant="caption" color="textMuted">
                      {t('sure', { n: a.ai!.confidence })}
                    </T>
                  </Row>
                  <T>{a.ai!.explanation}</T>
                  <T variant="caption" color="textMuted">
                    {t('vizOnlySuggests')}
                  </T>
                </>
              )}
            </View>
          </Row>
        </Card>
      ) : null}

      {waitingParent ? (
        <Card tone="soft">
          <Row gap={12}>
            <Viz size={56} mood="happy" />
            <T style={{ flex: 1 }}>{t('proofSentToParent')}</T>
          </Row>
        </Card>
      ) : null}

      {a.repeatDays && a.repeatActive ? (
        <Card>
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Row>
              <Ionicons name="repeat" size={18} color={c.honeyDeep} />
              <T variant="bodyBold">{t('repeatsLabel')}</T>
            </Row>
            <T variant="caption" color="textMuted">
              {repeatSummary(a.repeatDays, t)}
            </T>
          </Row>
          {isParent ? (
            <Button variant="ghost" label={t('stopRepeat')} icon="stop-circle-outline" loading={busy === 'stop'} onPress={() => run('stop', () => repo.stopRepeat(a.taskId))} />
          ) : null}
        </Card>
      ) : a.repeatDays && !a.repeatActive ? (
        <T variant="caption" color="textMuted">
          {t('repeatStopped')}
        </T>
      ) : null}

      {a.status === 'open' && acting ? (
        <Button label={t('claim')} icon="hand-right-outline" loading={busy === 'claim'} onPress={() => run('claim', () => repo.claim(a.id, acting.id))} />
      ) : null}

      {canWork && a.status === 'assigned' ? (
        <Button variant="secondary" label={t('started')} icon="play-outline" loading={busy === 'start'} onPress={() => run('start', () => repo.startAssignment(a.id))} />
      ) : null}

      {canWork && a.proofRequired ? (
        <>
          {Platform.OS !== 'web' ? <Button label={t('takePhoto')} icon="camera-outline" loading={busy === 'camera'} onPress={() => submit(true)} /> : null}
          <Button
            variant={Platform.OS === 'web' ? 'primary' : 'secondary'}
            label={t('pickPhoto')}
            icon="images-outline"
            loading={busy === 'library'}
            onPress={() => submit(false)}
          />
        </>
      ) : null}

      {canWork && !a.proofRequired ? (
        <Button label={t('finished')} icon="checkmark-done-outline" loading={busy === 'done'} onPress={() => run('done', () => repo.submitProof(a, null, undefined, lang))} />
      ) : null}

      {isParent && a.status === 'submitted' ? (
        <Card>
          <T variant="heading">{t('yourDecision')}</T>
          <Field label={t('noteOpt')} placeholder={t('notePh')} value={note} onChangeText={setNote} />
          <Button variant="success" label={t('approve', { n: a.balValue })} icon="checkmark-circle-outline" loading={busy === 'ok'} onPress={() => run('ok', () => repo.decide(a.id, true, note || undefined))} />
          <Button variant="secondary" label={t('redo')} icon="refresh-outline" loading={busy === 'redo'} onPress={() => run('redo', () => repo.decide(a.id, false, note || t('defaultRedo')))} />
        </Card>
      ) : null}

      {isParent && a.status === 'expired' && a.assigneeId ? (
        <Button variant="secondary" label={t('forgive')} icon="heart-outline" loading={busy === 'forgive'} onPress={() => run('forgive', () => repo.forgive(a.id))} />
      ) : null}

      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: Radius.lg },
});
