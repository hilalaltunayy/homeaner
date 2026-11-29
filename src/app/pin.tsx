/**
 * Ebeveyn PIN'i: belirleme (mode=set, iki kez girilir) ve çocuk modundan çıkış (mode=exit).
 * set modunda `then` verilirse PIN kaydedildikten sonra o çocuk için çocuk moduna geçilir.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { PinPad } from '@/components/pin-pad';
import { TopBar } from '@/components/top-bar';
import { Screen } from '@/components/ui';
import { Viz } from '@/components/viz';
import { repo } from '@/lib/repo';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function PinScreen() {
  const { t, tError } = useT();
  const { mode, then } = useLocalSearchParams<{ mode?: 'set' | 'exit'; then?: string }>();
  const { me, acting, enterChildMode, exitChildMode } = useSession();
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (mode === 'exit') {
    return (
      <Screen>
        <TopBar title={t('parentPin')} close />
        <Viz size={96} mood={error ? 'worried' : 'listen'} style={{ alignSelf: 'center' }} />
        <PinPad
          title={t('exitChildMode')}
          body={t('enterPinBody')}
          error={error}
          busy={busy}
          onComplete={async (pin) => {
            setBusy(true);
            setError(null);
            try {
              await exitChildMode(pin);
              router.dismissTo('/');
            } catch (e) {
              setError(tError(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      </Screen>
    );
  }

  // mode === 'set'
  return (
    <Screen>
      <TopBar title={t('parentPin')} close />
      <Viz size={96} mood={error ? 'surprised' : 'happy'} style={{ alignSelf: 'center' }} />
      <PinPad
        key={first ? 'repeat' : 'first'}
        title={first ? t('pinRepeat') : t('setPinTitle')}
        body={first ? undefined : t('setPinBody')}
        error={error}
        busy={busy}
        onComplete={async (pin) => {
          if (!first) {
            setError(null);
            setFirst(pin);
            return;
          }
          if (pin !== first) {
            setFirst(null);
            setError(t('pinMismatch'));
            return;
          }
          setBusy(true);
          try {
            await repo.setPin(me!.id, pin);
            if (then && acting?.id === me?.id) {
              await enterChildMode(then);
              router.dismissTo('/');
            } else done();
          } catch (e) {
            setFirst(null);
            setError(tError(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </Screen>
  );
}
