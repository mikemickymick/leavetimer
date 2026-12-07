// Voice packs. Each pack is one spoken clip per alert interval, bundled at build time
// (iOS and Android can only play notification sounds that ship inside the app).
// The lines here are both the notification text and the script fed to TTS by scripts/generate-voices.py.

export type VoiceId = 'british' | 'prospector' | 'airport' | 'sergeant';

export type Voice = {
  id: VoiceId;
  name: string;
  /** Kokoro TTS settings used to render the clips. */
  tts: { voice: string; lang: 'en-gb' | 'en-us'; speed: number };
  /** True once the clips are human recordings; scripts/generate-voices.py then leaves them alone. */
  recorded?: boolean;
  /** Keyed by minutes left. 0 is the leave time itself. */
  lines: Record<60 | 30 | 15 | 10 | 5 | 0, string>;
};

export const VOICES: Voice[] = [
  {
    id: 'british',
    name: 'British',
    tts: { voice: 'bf_emma', lang: 'en-gb', speed: 1.05 },
    lines: {
      60: "You have one hour before it's time to go!",
      30: "You have 30 minutes before it's time to go!",
      15: "You have 15 minutes before it's time to go!",
      10: "You have 10 minutes before it's time to go!",
      5: "You have 5 minutes before it's time to go!",
      0: "It's time to go!",
    },
  },
  {
    id: 'prospector',
    name: 'Ole Prospector',
    tts: { voice: 'am_santa', lang: 'en-us', speed: 0.95 },
    lines: {
      60: "Well I'll be! One whole hour 'til ya gotta skedaddle, partner.",
      30: 'Thirty minutes, partner. Best start packin\' up yer mule.',
      15: 'Fifteen minutes! Hitch up them britches, we\'re movin\' out soon!',
      10: "Ten minutes! Dagnabbit, where'd ya leave yer boots?",
      5: 'Five minutes! Yeehaw! Git a move on, ya ornery varmint!',
      0: "Thar she blows! It's time to go, partner! Git!",
    },
  },
  {
    id: 'airport',
    name: 'Airport Announcement',
    tts: { voice: 'bf_isabella', lang: 'en-gb', speed: 0.92 },
    lines: {
      60: 'Ladies and gentlemen, your departure is scheduled in sixty minutes. Please begin gathering your belongings.',
      30: 'This is a pre-boarding announcement. Departure is in thirty minutes. Please make your way to the departure gate.',
      15: 'Your departure is now boarding. Fifteen minutes remain.',
      10: 'This is a final boarding call. Ten minutes to departure.',
      5: "Five minutes to departure time. That's five minutes to departure time.",
      0: "It's time to go. Thank you for flying with us today. We hope you reach your destination on time.",
    },
  },
  {
    id: 'sergeant',
    name: 'Drill Sergeant',
    tts: { voice: 'am_fenrir', lang: 'en-us', speed: 1.15 },
    lines: {
      60: 'Listen up, maggot! Sixty minutes to deployment! Move it!',
      30: 'Thirty minutes, recruit! I want you dressed and ready! Hup!',
      15: 'Fifteen minutes! Did I say you could sit down? On your feet!',
      10: 'Ten minutes, soldier! Boots on! Now! Now! Now!',
      5: 'Five minutes! Grab your gear! Go! Go! Go!',
      0: "It's time to go, soldier! Move out! Move out!",
    },
  },
];

export const DEFAULT_VOICE: VoiceId = 'british';

export const getVoice = (id: string | null | undefined): Voice =>
  VOICES.find((v) => v.id === id) ?? VOICES.find((v) => v.id === DEFAULT_VOICE)!;

/** Bundled clip file name. Lower case, digits and underscores only, as Android raw resources require. */
export const soundFile = (voice: VoiceId, minutesLeft: number) => `${voice}_${minutesLeft}.wav`;
