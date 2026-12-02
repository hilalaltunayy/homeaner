/**
 * Yasal belge sayfası. Oturum açmadan da görülebilir (giriş ekranından), kayıt öncesi okunabilmesi için.
 */
import { useLocalSearchParams } from 'expo-router';

import { TopBar } from '@/components/top-bar';
import { Card, Screen, T } from '@/components/ui';
import { isLegalDoc, LEGAL_VERSION, legalDoc } from '@/lib/legal';
import { useT } from '@/providers/prefs';

export default function Yasal() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const { t, lang } = useT();
  if (!isLegalDoc(doc)) return null;
  const d = legalDoc(doc, lang);
  return (
    <Screen>
      <TopBar title={d.title} />
      <T variant="caption" color="textMuted" testID="legal-version">
        {t('legalVersion', { v: LEGAL_VERSION })}
      </T>
      {d.sections.map((s) => (
        <Card key={s.h} style={{ gap: 6 }}>
          <T variant="bodyBold">{s.h}</T>
          {s.p.map((x, i) => (
            <T key={i} color="textMuted">
              {x}
            </T>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
