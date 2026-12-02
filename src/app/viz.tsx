import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Chip, ErrorText, Row, Screen, T } from '@/components/ui';
import { useVizSpeech, Viz, type VizMood } from '@/components/viz';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { repo } from '@/lib/repo';
import type { ChatMessage } from '@/lib/types';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';
import { isParentRole, type Member } from '@/lib/types';

export default function VizChat() {
  const c = useTheme();
  const { t, tError, lang } = useT();
  const { family, acting, members } = useSession();
  const [history, setHistory] = useState<ChatMessage[]>([]); // modele giden konuşma
  const [speaking, setSpeaking] = useState<string | null>(t('vizHello', { name: acting?.displayName ?? '' }));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [after, setAfter] = useState<VizMood>('idle');
  const speech = useVizSpeech(speaking);

  // Konuşma bitince geçmişe yaz ve kısa bir gülümseme
  useEffect(() => {
    if (speech.speaking || !speaking) return;
    const id = setTimeout(() => setAfter('idle'), 1500);
    return () => clearTimeout(id);
  }, [speech.speaking, speaking]);

  const mood: VizMood = error ? 'worried' : busy ? 'listen' : speech.speaking ? 'talk' : input ? 'listen' : after;

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: ChatMessage[] = [...history, { role: 'user', content }];
    setHistory(next);
    setInput('');
    setBusy(true);
    setError(null);
    try {
      const reply = await repo.askViz(family!.id, next, lang);
      setHistory([...next, { role: 'assistant', content: reply }]);
      setSpeaking(reply);
      setAfter('happy');
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
    }
  }

  // Ekranda: önceki mesajlar + Vız'in şu an söylediği (harf harf)
  const shownHistory = speech.speaking ? history.slice(0, -1) : history;

  return (
    <Screen
      footer={
        <Row style={[styles.composer, { backgroundColor: c.surface, borderColor: c.border }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={t('vizPh')}
            placeholderTextColor={`${c.textMuted}80`}
            style={[styles.input, { color: c.text }]}
            onSubmitEditing={() => send(input)}
            returnKeyType="send"
          />
          <Pressable
            onPress={() => send(input)}
            disabled={busy || !input.trim()}
            accessibilityRole="button"
            accessibilityLabel={t('send')}
            style={[styles.send, { backgroundColor: c.honey, opacity: busy || !input.trim() ? 0.5 : 1 }]}>
            <Ionicons name="arrow-up" size={20} color={c.onHoney} />
          </Pressable>
        </Row>
      }>
      <TopBar title="Vız" close />
      <View style={styles.stage}>
        <Viz size={170} mood={mood} mouth={speech.mouth} />
      </View>

      {shownHistory.map((m, i) => (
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

      {speech.speaking || (speaking && history.length === 0) ? (
        <View style={[styles.bubble, { alignSelf: 'flex-start', backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 }]}>
          <T>{speech.speaking ? speech.shown : speaking}</T>
        </View>
      ) : null}

      {busy ? (
        <T variant="caption" color="textMuted">
          {t('vizThinking')}
        </T>
      ) : null}
      <ErrorText message={error} />
      {history.length === 0 && !speech.speaking ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {[t('vizSuggest1'), suggestForKid(members, t), t('vizSuggest3')].map((label) => (
            <Chip key={label} label={label} onPress={() => send(label)} />
          ))}
        </Row>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', paddingVertical: 4 },
  bubble: { maxWidth: '85%', borderRadius: Radius.lg, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  composer: { borderWidth: 1, borderRadius: Radius.pill, paddingLeft: Spacing.lg, paddingRight: 6, paddingVertical: 6 },
  input: { flex: 1, fontFamily: Fonts.body, fontSize: 16, minHeight: 40 },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});

/** Kovandaki ilk çocuğun adı ve yaşıyla öneri; yaşı bilinmiyorsa genel cümle. */
function suggestForKid(members: Member[], t: ReturnType<typeof useT>['t']) {
  const kid = members.find((m) => !isParentRole(m.role) && m.birthYear);
  return kid ? t('vizSuggest2', { name: kid.displayName, age: new Date().getFullYear() - kid.birthYear! }) : t('vizSuggest2Any');
}
