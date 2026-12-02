/**
 * Çocuğun kendi cihazı: ebeveynin ürettiği 6 haneli kodla (QR okutarak ya da yazarak) kovana bağlanır.
 * E-posta ya da şifre istenmez.
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { TopBar } from '@/components/top-bar';
import { Button, Card, ErrorText, Screen, T } from '@/components/ui';
import { Viz } from '@/components/viz';
import { Fonts, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { cleanDeviceCode, codeFromQr, DEVICE_CODE_RE } from '@/lib/device-code';
import { useT } from '@/providers/prefs';
import { useSession } from '@/providers/session';

export default function CocukCihazi() {
  const c = useTheme();
  const { t, tError } = useT();
  const { linkChildDevice } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const handled = useRef(false);

  const clean = cleanDeviceCode(code);
  const valid = DEVICE_CODE_RE.test(clean);

  async function link(value: string) {
    setBusy(true);
    setError(null);
    try {
      await linkChildDevice(value);
    } catch (e) {
      setError(tError(e));
      handled.current = false;
    } finally {
      setBusy(false);
    }
  }

  async function startScan() {
    setError(null);
    const p = permission?.granted ? permission : await requestPermission();
    if (!p.granted) {
      setError(t('cameraNeeded'));
      return;
    }
    handled.current = false;
    setScanning(true);
  }

  return (
    <Screen>
      <TopBar title={t('childDeviceEntry')} />
      <Viz size={110} mood={error ? 'worried' : busy ? 'listen' : 'happy'} style={{ alignSelf: 'center' }} />
      <T variant="title">{t('childDeviceTitle')}</T>
      <T color="textMuted">{t('childDeviceBody')}</T>

      {scanning ? (
        <View style={[styles.camera, { borderColor: c.honey }]}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={(r) => {
              if (handled.current) return;
              const found = codeFromQr(r.data);
              if (!found) return;
              handled.current = true;
              setScanning(false);
              setCode(found);
              link(found);
            }}
          />
        </View>
      ) : null}

      <Card>
        <T variant="label" color="textMuted">
          {t('deviceCodeLabel')}
        </T>
        <TextInput
          value={clean}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
          placeholder="ABC234"
          placeholderTextColor={`${c.textMuted}66`}
          testID="device-code-input"
          style={[styles.codeInput, { color: c.text, borderColor: c.border, backgroundColor: c.surface }]}
        />
        <ErrorText message={error} />
        <Button label={t('linkDevice')} icon="link-outline" onPress={() => link(clean)} loading={busy} disabled={!valid} />
        {Platform.OS !== 'web' ? (
          <Button
            variant="secondary"
            label={scanning ? t('stopScan') : t('scanQr')}
            icon="qr-code-outline"
            onPress={() => (scanning ? setScanning(false) : startScan())}
          />
        ) : null}
      </Card>
      <T variant="caption" color="textMuted">
        {t('childDeviceNote')}
      </T>
    </Screen>
  );
}

const styles = StyleSheet.create({
  camera: { width: '100%', aspectRatio: 1, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 3 },
  codeInput: {
    fontFamily: Fonts.displayHeavy,
    fontSize: 32,
    letterSpacing: 8,
    textAlign: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: 10,
  },
});
