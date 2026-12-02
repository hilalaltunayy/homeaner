import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { LEGAL_DOCS } from '@/lib/legal';
import { useT } from '@/providers/prefs';

import { Row, T } from './ui';

/** Giriş ve profil ekranlarında yasal belgelere bağlantılar. */
export function LegalLinks({ center }: { center?: boolean }) {
  const c = useTheme();
  const { t } = useT();
  return (
    <Row style={{ flexWrap: 'wrap', gap: 12, justifyContent: center ? 'center' : 'flex-start' }}>
      {LEGAL_DOCS.map((d) => (
        <Pressable
          key={d}
          onPress={() => router.push({ pathname: '/yasal/[doc]', params: { doc: d } })}
          accessibilityRole="link"
          accessibilityLabel={t(`legal_${d}`)}
          testID={`legal-link-${d}`}
          hitSlop={8}>
          <T variant="caption" style={{ color: c.honeyDeep, textDecorationLine: 'underline' }}>
            {t(`legal_${d}`)}
          </T>
        </Pressable>
      ))}
    </Row>
  );
}
