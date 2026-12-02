/**
 * Kısa ses efektleri (zil, vızıltı). Ayarlardan kapatılabilir; diğer uygulamaların sesini kesmez,
 * iPhone'un sessiz düğmesine uyar. Ses dosyaları scripts/gen-sounds.mjs ile üretilir.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const SOURCES = {
  bell: require('../../assets/sounds/bell.wav'),
  buzz: require('../../assets/sounds/buzz.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;

const players = new Map<SoundName, AudioPlayer>();
let modeSet = false;

export function playSound(name: SoundName, volume = 0.6) {
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    }
    let p = players.get(name);
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      players.set(name, p);
    }
    p.volume = volume;
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Ses çalamamak hiçbir zaman uygulamayı bozmamalı (ör. tarayıcı otomatik oynatmayı engeller)
  }
}

export function tapFeedback() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
