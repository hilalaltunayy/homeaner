import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Switch } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Avatar, Button, Card, Chip, ErrorText, Field, Row, Screen, T, type IconName } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { taskTemplates } from '@/lib/demo-data';
import { repo } from '@/lib/repo';
import { useSession } from '@/providers/session';

const balOptions = [5, 10, 15, 20, 30];

function dueOptions() {
  const today = new Date();
  const mk = (d: number, h: number) => {
    const x = new Date(today);
    x.setDate(x.getDate() + d);
    x.setHours(h, 0, 0, 0);
    return x;
  };
  const opts = [
    { label: 'Bugün 18:00', date: mk(0, 18) },
    { label: 'Bugün 21:00', date: mk(0, 21) },
    { label: 'Yarın 12:00', date: mk(1, 12) },
    { label: 'Yarın 18:00', date: mk(1, 18) },
  ];
  return opts.filter((o) => o.date.getTime() > Date.now());
}

export default function YeniGorev() {
  const c = useTheme();
  const { family, members, acting } = useSession();
  const assignable = members.filter((m) => m.id !== acting?.id);
  const dues = dueOptions();

  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<string>('checkbox-outline');
  const [assigneeId, setAssigneeId] = useState(assignable[0]?.id ?? '');
  const [bal, setBal] = useState(10);
  const [dueIdx, setDueIdx] = useState(0);
  const [proof, setProof] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await repo.createTask(
        family!.id,
        {
          title: title.trim(),
          icon,
          assigneeId,
          dueAt: dues[dueIdx].date.toISOString(),
          balValue: bal,
          penaltyValue: family!.penaltiesEnabled ? Math.floor(bal / 2) : 0,
          proofRequired: proof,
        },
        acting!.id,
      );
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <Button label="Görevi ata" icon="paper-plane-outline" onPress={save} loading={busy} disabled={!title.trim() || !assigneeId || !dues[dueIdx]} />
      }>
      <TopBar title="Yeni görev" close />

      <Field label="Görev" placeholder="Örn. Çamaşırları makineye at" value={title} onChangeText={setTitle} />

      <T variant="label" color="textMuted">
        Hazır şablonlar
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {taskTemplates.map((t) => (
          <Chip
            key={t.title}
            label={t.title}
            icon={t.icon as IconName}
            selected={title === t.title}
            onPress={() => {
              setTitle(t.title);
              setIcon(t.icon);
              setBal(t.bal);
            }}
          />
        ))}
      </Row>

      <T variant="label" color="textMuted">
        Kime
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {assignable.map((m) => (
          <Card key={m.id} onPress={() => setAssigneeId(m.id)} tone={assigneeId === m.id ? 'honey' : 'surface'} style={{ paddingVertical: 10 }}>
            <Row>
              <Avatar name={m.displayName} color={m.avatarColor} size={28} />
              <T variant="bodyBold" style={assigneeId === m.id ? { color: c.onHoney } : undefined}>
                {m.displayName}
              </T>
            </Row>
          </Card>
        ))}
      </Row>

      <T variant="label" color="textMuted">
        Son saat
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {dues.map((d, i) => (
          <Chip key={d.label} label={d.label} icon="time-outline" selected={dueIdx === i} onPress={() => setDueIdx(i)} />
        ))}
      </Row>

      <T variant="label" color="textMuted">
        Bal değeri
      </T>
      <Row style={{ flexWrap: 'wrap' }}>
        {balOptions.map((b) => (
          <Chip key={b} label={`${b} bal`} icon="water-outline" selected={bal === b} onPress={() => setBal(b)} />
        ))}
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ flex: 1 }}>
            <Ionicons name="camera-outline" size={20} color={c.text} />
            <T variant="bodyBold" style={{ flex: 1 }}>
              Fotoğrafla kanıt iste
            </T>
          </Row>
          <Switch value={proof} onValueChange={setProof} trackColor={{ true: c.honey, false: c.border }} thumbColor="#FFFFFF" />
        </Row>
        <T variant="caption" color="textMuted">
          {proof ? 'Vız fotoğrafa bakıp sana bir not yazar, son kararı sen verirsin.' : 'Görev bitince tek dokunuşla onaylarsın.'}
        </T>
      </Card>

      <ErrorText message={error} />
    </Screen>
  );
}
