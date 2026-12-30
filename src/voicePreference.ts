import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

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

let current: AudioPlayer | null = null;
/** Bumped on every play/stop so a play still waiting on setup can tell it was cancelled. */
let generation = 0;
let modeSet = false;

function release(): void {
  const p = current;
  current = null;
  if (!p) return;
  try {
    p.pause();
    p.remove(); // frees the native player, so nothing can keep playing
  } catch {
    // already released
  }
}

export async function playSample(id: VoiceId): Promise<void> {
  const mine = ++generation;
  release();
  if (!modeSet) {
    await setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    modeSet = true;
  }
  if (mine !== generation) return; // stopped (or another sample started) while setting up
  const p = createAudioPlayer(SAMPLES[id]);
  current = p;
  p.addListener('playbackStatusUpdate', (status) => {
    if (status.didJustFinish && current === p) release();
  });
  p.play();
}

/** Stops any sample that is playing or about to play (e.g. when the Settings screen closes). */
export function stopSample(): void {
  generation++;
  release();
}
