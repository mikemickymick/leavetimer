import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { ALERT_OPTIONS, APP_TITLE, alertMessage, planAlerts, soundFile } from './plan';

export { ALERT_OPTIONS, APP_TITLE, DEFAULT_ALERTS, alertLabel, nextOccurrence } from './plan';

const TAG = 'leave-timer';
const LEGACY_CHANNEL_ID = 'leave-alerts';

/** Android fixes a channel's sound when it is created, so each voice clip needs its own channel. */
const channelId = (minutesLeft: number) => `time-to-go-${minutesLeft}`;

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

async function setUpAndroidChannels(): Promise<void> {
  await Notifications.deleteNotificationChannelAsync(LEGACY_CHANNEL_ID).catch(() => undefined);
  for (const m of ALERT_OPTIONS) {
    await Notifications.setNotificationChannelAsync(channelId(m), {
      name: m === 0 ? 'Time to go' : `${m} minutes left`,
      importance: Notifications.AndroidImportance.MAX,
      sound: soundFile(m),
      vibrationPattern: [0, 400, 200, 400],
    });
  }
}

/** Asks for notification (and, on Android 12+, exact alarm) permission. Returns false if notifications are denied. */
export async function ensurePermissions(): Promise<boolean> {
  if (Platform.OS === 'android') await setUpAndroidChannels();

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
export async function scheduleLeaveAlerts(leaveAt: Date, minutesBefore: number[]): Promise<number> {
  await cancelLeaveAlerts();
  const plan = planAlerts(leaveAt, minutesBefore);
  for (const { minutesLeft, fireAt } of plan) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: APP_TITLE,
        body: alertMessage(minutesLeft),
        sound: soundFile(minutesLeft), // iOS; Android takes the sound from the channel
        data: { tag: TAG, leaveAt: leaveAt.getTime(), minutesLeft, fireAt: fireAt.getTime() },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireAt,
        channelId: channelId(minutesLeft),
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
export async function getActivePlan(): Promise<{ leaveAt: Date; upcoming: UpcomingAlert[] } | null> {
  const now = Date.now();
  const upcoming = (await ownScheduled())
    .map((n) => ({
      id: n.identifier,
      leaveAt: Number(n.content.data?.leaveAt),
      minutesLeft: Number(n.content.data?.minutesLeft),
      fireAt: Number(n.content.data?.fireAt),
    }))
    .filter((a) => Number.isFinite(a.leaveAt) && Number.isFinite(a.fireAt) && a.fireAt > now);
  if (upcoming.length === 0) return null;

  const leaveAt = Math.max(...upcoming.map((a) => a.leaveAt));
  return {
    leaveAt: new Date(leaveAt),
    upcoming: upcoming
      .filter((a) => a.leaveAt === leaveAt)
      .sort((a, b) => a.fireAt - b.fireAt)
      .map(({ id, minutesLeft, fireAt }) => ({ id, minutesLeft, fireAt: new Date(fireAt) })),
  };
}
