import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { ALERT_OPTIONS, APP_TITLE, alertMessage, planAlerts } from './plan';
import { Voice, VoiceId, getVoice, soundFile } from './voices';

export { ALERT_OPTIONS, APP_TITLE, DEFAULT_ALERTS, alertLabel, countdownBar, nextOccurrence } from './plan';
export { DEFAULT_VOICE, VOICES } from './voices';
export type { VoiceId } from './voices';

const TAG = 'leave-timer';
const VOICE_IDS: VoiceId[] = ['british', 'prospector', 'airport'];

/**
 * Android fixes a channel's sound and audio settings when it is created, and keeps them (including any change the
 * user or the OS made) for as long as that id exists, so each clip has its own channel and the id carries a version.
 * Bump CHANNEL_VERSION whenever channel settings change, so phones get fresh channels.
 */
const CHANNEL_VERSION = 2;
const channelId = (voice: VoiceId, minutesLeft: number) => `${voice}-${minutesLeft}-v${CHANNEL_VERSION}`;

const LEGACY_CHANNEL_IDS = [
  'leave-alerts',
  ...ALERT_OPTIONS.map((m) => `time-to-go-${m}`),
  ...VOICE_IDS.flatMap((v) => ALERT_OPTIONS.map((m) => `${v}-${m}`)), // v1 voice channels
];

export type UpcomingAlert = { id: string; minutesLeft: number; fireAt: Date };

export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Creates the chosen voice's channels only, so system settings don't fill up with unused ones. */
async function setUpAndroidChannels(voice: Voice): Promise<void> {
  for (const id of LEGACY_CHANNEL_IDS) {
    await Notifications.deleteNotificationChannelAsync(id).catch(() => undefined);
  }
  for (const m of ALERT_OPTIONS) {
    await Notifications.setNotificationChannelAsync(channelId(voice.id, m), {
      name: `${voice.name}: ${m === 0 ? 'time to go' : `${m} minutes left`}`,
      importance: Notifications.AndroidImportance.MAX,
      sound: soundFile(voice.id, m),
      // Play on the alarm stream: it follows the alarm volume, not the (often low or muted) notification volume.
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
      vibrationPattern: [0, 400, 200, 400],
      enableVibrate: true,
    });
  }
}

/** Asks for notification (and, on Android 12+, exact alarm) permission. Returns false if notifications are denied. */
export async function ensurePermissions(voiceId: VoiceId): Promise<boolean> {
  if (Platform.OS === 'android') await setUpAndroidChannels(getVoice(voiceId));

  let { granted } = await Notifications.getPermissionsAsync();
  if (!granted) ({ granted } = await Notifications.requestPermissionsAsync());
  if (!granted) return false;

  if (Platform.OS === 'android') {
    const exact = await Notifications.getExactAlarmPermissionsAsync();
    // Without this, Android may deliver alerts minutes late. Not fatal, so ignore a refusal.
    if (!exact.granted && exact.canAskAgain) {
      await Notifications.requestExactAlarmPermissionsAsync().catch(() => undefined);
    }
  }
  return true;
}

async function ownScheduled() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.filter((n) => n.content.data?.tag === TAG);
}

export async function cancelLeaveAlerts(): Promise<void> {
  const own = await ownScheduled();
  await Promise.all(own.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Replaces any existing plan with alerts for the given leave time. Returns the number scheduled. */
export async function scheduleLeaveAlerts(leaveAt: Date, minutesBefore: number[], voiceId: VoiceId): Promise<number> {
  await cancelLeaveAlerts();
  const voice = getVoice(voiceId);
  const plan = planAlerts(leaveAt, minutesBefore);
  const setAt = Date.now();
  const alerts = plan.map((a) => a.minutesLeft);
  for (const { minutesLeft, fireAt } of plan) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: APP_TITLE,
        body: alertMessage(voice, minutesLeft),
        sound: soundFile(voice.id, minutesLeft), // iOS; Android takes the sound from the channel
        data: { tag: TAG, leaveAt: leaveAt.getTime(), minutesLeft, fireAt: fireAt.getTime(), setAt, alerts, voice: voice.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireAt,
        channelId: channelId(voice.id, minutesLeft),
        delivery: 'alarmClock',
      },
    });
  }
  return plan.length;
}

/**
 * Reads the active plan back from the OS schedule, so the app needs no storage of its own.
 * Delivered alerts drop out of the schedule, so `upcoming` only lists alerts still to fire.
 */
export type ActivePlan = {
  leaveAt: Date;
  /** When the timer was started; the progress bar runs from here. */
  setAt: number;
  /** Every alert in the plan, including ones already delivered (for the bar's ticks). */
  alerts: number[];
  upcoming: UpcomingAlert[];
};

export async function getActivePlan(): Promise<ActivePlan | null> {
  const now = Date.now();
  const upcoming = (await ownScheduled())
    .map((n) => ({
      id: n.identifier,
      leaveAt: Number(n.content.data?.leaveAt),
      minutesLeft: Number(n.content.data?.minutesLeft),
      fireAt: Number(n.content.data?.fireAt),
      setAt: Number(n.content.data?.setAt),
      alerts: n.content.data?.alerts,
    }))
    .filter((a) => Number.isFinite(a.leaveAt) && Number.isFinite(a.fireAt) && a.fireAt > now);
  if (upcoming.length === 0) return null;

  const leaveAt = Math.max(...upcoming.map((a) => a.leaveAt));
  const mine = upcoming.filter((a) => a.leaveAt === leaveAt);
  const first = mine[0];
  // Plans scheduled before the bar existed carry no setAt/alerts: fall back to an hour before leaving.
  const setAt = Number.isFinite(first.setAt) ? first.setAt : leaveAt - 60 * 60_000;
  const alerts = Array.isArray(first.alerts) ? first.alerts.map(Number) : mine.map((a) => a.minutesLeft);
  return {
    leaveAt: new Date(leaveAt),
    setAt,
    alerts,
    upcoming: mine
      .sort((a, b) => a.fireAt - b.fireAt)
      .map(({ id, minutesLeft, fireAt }) => ({ id, minutesLeft, fireAt: new Date(fireAt) })),
  };
}

/**
 * Fires one alert in the chosen voice a few seconds from now, so you can check sound end to end.
 * Uses its own tag, so it never shows up as (or cancels) a real departure.
 */
export async function sendTestAlert(voiceId: VoiceId, seconds = 5): Promise<boolean> {
  if (!(await ensurePermissions(voiceId))) return false;
  const voice = getVoice(voiceId);
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${APP_TITLE} (test)`,
      body: alertMessage(voice, 5),
      sound: soundFile(voice.id, 5),
      data: { tag: `${TAG}-test` },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + seconds * 1000),
      channelId: channelId(voice.id, 5),
    },
  });
  return true;
}

/** What Android actually stored for the chosen voice's 5-minute channel, for the Settings sound check. */
export async function describeAlertChannel(voiceId: VoiceId): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  const ch = await Notifications.getNotificationChannelAsync(channelId(voiceId, 5)).catch(() => null);
  if (!ch) return 'Alert channel not created yet. Press Start or send a test alert.';
  const importance = Notifications.AndroidImportance[ch.importance] ?? String(ch.importance);
  const usage = ch.audioAttributes ? Notifications.AndroidAudioUsage[ch.audioAttributes.usage] : 'none';
  return `Channel ${ch.id}: sound ${ch.sound ?? 'off'}, importance ${importance}, plays as ${usage}`;
}

