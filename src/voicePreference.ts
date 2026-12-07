import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

import { DEFAULT_VOICE, VOICES, VoiceId } from './voices';

const KEY = 'voice';

export async function loadVoice(): Promise<VoiceId> {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  return VOICES.some((v) => v.id === saved) ? (saved as VoiceId) : DEFAULT_VOICE;
}

export const saveVoice = (id: VoiceId) => AsyncStorage.setItem(KEY, id).catch(() => undefined);

/** Sample clip per voice (the 60-minute line). Static requires so Metro bundles them; works in Expo Go too. */
const SAMPLES: Record<VoiceId, number> = {
  british: require('../assets/sounds/british_60.wav'),
  prospector: require('../assets/sounds/prospector_60.wav'),
  airport: require('../assets/sounds/airport_60.wav'),
};

const player = createAudioPlayer(null);
let modeSet = false;

export async function playSample(id: VoiceId): Promise<void> {
  if (!modeSet) {
    await setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    modeSet = true;
  }
  player.replace(SAMPLES[id]);
  await player.seekTo(0);
  player.play();
}

/** Stops any sample that is playing (e.g. when the Settings screen closes). */
export function stopSample(): void {
  player.pause();
}
