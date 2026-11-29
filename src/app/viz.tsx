import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Chip, ErrorText, Row, Screen, T } from '@/components/ui';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repo } from '@/lib/repo';
import type { ChatMessage } from '@/lib/types';
import { useSession } from '@/providers/session';

const suggestions = ['Bu haftanın görevlerini adil dağıt', 'Ece 8 yaşında, ona uygun görevler öner', 'Bu hafta kim ne yaptı?'];

export default function Viz() {
  const c = useTheme();
  const { family, acting } = useSession();
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: `Merhaba ${acting?.displayName ?? ''}! Ben Vız. Görev oluşturmak, dağıtmak ya da kovanın haftasını özetlemek için bana yazabilirsin.` },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setInput('');
    setBusy(true);
    setError(null);
    try {
      // İlk karşılama mesajı modelin geçmişine gitmez; konuşma kullanıcıyla başlamalı.
      const reply = await repo.askViz(family!.id, next.slice(1));
      setMessages([...next, { role: 'assistant', content: reply }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <Row style={[styles.composer, { backgroundColor: c.surface, borderColor: c.border }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Vız'e yaz…"
            placeholderTextColor={c.textMuted}
            style={[styles.input, { color: c.text }]}
            onSubmitEditing={() => send(input)}
            returnKeyType="send"
          />
          <Pressable
            onPress={() => send(input)}
            disabled={busy || !input.trim()}
            accessibilityRole="button"
            accessibilityLabel="Gönder"
            style={[styles.send, { backgroundColor: c.honey, opacity: busy || !input.trim() ? 0.5 : 1 }]}>
            <Ionicons name="arrow-up" size={20} color={c.onHoney} />
          </Pressable>
        </Row>
      }>
      <TopBar title="Vız" close />
      {messages.map((m, i) => (
        <View
          key={i}
          style={[
            styles.bubble,
            m.role === 'user'
              ? { alignSelf: 'flex-end', backgroundColor: c.honey }
              : { alignSelf: 'flex-start', backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
          ]}>
          <T style={m.role === 'user' ? { color: c.onHoney } : undefined}>{m.content}</T>
        </View>
      ))}
      {busy ? (
        <T variant="caption" color="textMuted">
          Vız düşünüyor…
        </T>
      ) : null}
      <ErrorText message={error} />
      {messages.length === 1 ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {suggestions.map((s) => (
            <Chip key={s} label={s} onPress={() => send(s)} />
          ))}
        </Row>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '85%', borderRadius: Radius.lg, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  composer: { borderWidth: 1, borderRadius: Radius.pill, paddingLeft: Spacing.lg, paddingRight: 6, paddingVertical: 6 },
  input: { flex: 1, fontFamily: Fonts.body, fontSize: 16, minHeight: 40 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
