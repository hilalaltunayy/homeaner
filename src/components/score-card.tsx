/**
 * Kovan Puanı kartı: ailenin ortak puanı, üç parçası ve (başkalarına görünen) doğrulanmış puan.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MIN_RANKED_TASKS, VERIFY_REASONS } from '@/lib/social';
import type { FamilyScore } from '@/lib/types';
import { useT } from '@/providers/prefs';

import { Button, Card, ProgressBar, Row, T } from './ui';

export function ScoreCard({ score, onShare }: { score: FamilyScore; onShare: () => void }) {
  const c = useTheme();
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const diff = score.score - score.previous;
  // Haftanın kaçıncı günündeyiz (Pazartesi = 1): puandaki düzenlilik payı da buna göre hesaplanır
  const [elapsed] = useState(() => ((new Date().getDay() + 6) % 7) + 1);
  const need = MIN_RANKED_TASKS - score.done;
  const parts = [
    { label: t('scoreCompletion'), value: score.completion },
    { label: t('scoreParticipation'), value: score.participation },
    { label: t('scoreDays', { n: score.activeDays }), value: Math.min(100, Math.round((score.activeDays / elapsed) * 100)) },
  ];

  return (
    <Card style={{ gap: Spacing.sm }}>
      <View testID="score-card" style={{ gap: Spacing.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading">{t('hiveScore')}</T>
          <T variant="caption" color="textMuted">
            {t('thisWeek')}
          </T>
        </Row>
        <Row style={{ alignItems: 'flex-end' }} gap={Spacing.md}>
          <View testID="score-value">
            <T variant="display">{score.score}</T>
          </View>
          {/* Baskı olmasın diye yalnızca yükseliş işaretlenir; hafta ortasında "düştün" denmez */}
          <T variant="caption" color={diff > 0 ? 'mint' : 'textMuted'} style={{ paddingBottom: 8 }}>
            {diff > 0 ? `▲ ${diff} · ` : ''}
            {t('lastWeek', { n: score.previous })}
          </T>
        </Row>
        {parts.map((p) => (
          <View key={p.label} style={{ gap: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="caption">{p.label}</T>
              <T variant="caption" color="textMuted">
                %{p.value}
              </T>
            </Row>
            <ProgressBar ratio={p.value / 100} label={p.label} />
          </View>
        ))}
        {need > 0 ? (
          <T variant="caption" color="honeyDeep">
            {t('scoreNeed', { n: need })}
          </T>
        ) : null}
        <T variant="caption" color="textMuted">
          {t('teamOnly')} {t('scoreNoBal')}
        </T>

        <Pressable
          onPress={() => setOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={{ backgroundColor: c.surfaceAlt, borderRadius: 14, padding: Spacing.sm }}>
          <Row>
            <Ionicons name="shield-checkmark-outline" size={18} color={c.mint} />
            <T variant="bodyBold" style={{ flex: 1 }}>
              {t('verifiedScore', { n: score.verifiedScore })}
            </T>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.textMuted} />
          </Row>
        </Pressable>
        {open ? (
          <View style={{ gap: 4 }}>
            <T variant="caption" color="textMuted">
              {t('verifiedHint')}
            </T>
            {VERIFY_REASONS.filter((r) => score.unverified[r]).map((r) => (
              <T key={r} variant="caption" color="coral">
                • {t(`unverified_${r}`, { n: score.unverified[r]! })}
              </T>
            ))}
          </View>
        ) : null}
        <Button variant="secondary" icon="share-social-outline" label={t('share')} onPress={onShare} />
      </View>
    </Card>
  );
}
